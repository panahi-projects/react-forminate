import {
  FieldPropContext,
  FieldValidationRule,
  FormDataCollectionType,
} from "@/types";
import { shallowEqual, warnOnce } from "@/utils/globalUtils";
import { formOf, schemaOf, shownOf } from "@/utils/links";
import { AnyFunction, Binding, failingRules, withArgs } from "./bindMarkers";
import { createCompiler, Terms } from "./compile";
import {
  afterTask,
  Budget,
  createBudget,
  fail,
  Hidden,
  Kind,
  Problem,
} from "./limits";
import { passwordIds, shownPasswords } from "./passwords";
import { valuesAt } from "./places";
import { hasOwn, isPlain } from "./values";

/** What a computed `validation` gave back, if it can be used as rules. */
const asRules = (result: unknown): FieldValidationRule[] => {
  if (!Array.isArray(result))
    return fail("it has to give back a list of rules, [] for none");
  // [condition && rule]
  const rules = result.filter(Boolean);
  for (const rule of rules) {
    if (!isPlain(rule)) fail("each rule has to be an object");
    // Ignored otherwise, so that every value would pass.
    if (hasOwn(rule, "custom") && typeof rule.custom !== "function")
      fail('"custom" has to be a function');
  }
  return rules;
};

/**
 * Rules that can't be computed must not let everything through, as no rules
 * would do.
 */
export const guardRules = (compute: AnyFunction, path: string): AnyFunction => {
  const failing = failingRules();
  return (context: FieldPropContext) => {
    try {
      return asRules(compute(context));
    } catch (error) {
      // Counts as reading every value, so that the next change tries again.
      Object.keys(context.values);
      warnOnce(`${path} fails, so the field is invalid.`, error);
      return failing;
    }
  };
};

// What the functions of a form gave back last stays in memory as long as the
// form does, about so many bytes of it.
const MAX_HELD = 50_000_000;

// How often the results that lacked steps are computed again with the same
// values. More would keep the browser busy for longer than a form is worth.
const MAX_REFRESHES = 3;

/** What an image in a style loads could tell another site what is in it. */
const withoutStyles = (options: unknown) =>
  Array.isArray(options)
    ? options.map((option) => {
        if (!isPlain(option) || !("style" in option)) return option;
        const { style: _, ...rest } = option;
        return rest;
      })
    : options;

/** The ids of the passwords in the values that come with a schema. */
const idsFor = (schema?: FormDataCollectionType) => [
  passwordIds(schema),
  shownPasswords(schema && shownOf.get(schema)),
];

/** For what may take its time: it waits until there are steps again. */
const patient = (attempt: (args: any[]) => unknown): AnyFunction => {
  const run = (...args: unknown[]): unknown => {
    try {
      return attempt(args);
    } catch (error) {
      if (!(error instanceof Problem && error.isShortage)) throw error;
      return new Promise<void>(afterTask).then(() => run(...args));
    }
  };
  return run;
};

/** Binds the functions of one schema, which share what they may use up. */
export const createBinder = (
  schema: FormDataCollectionType
): Binding["bindFunction"] => {
  const budgets: Record<Kind, Budget> = {
    open: createBudget("open"),
    secret: createBudget("secret"),
  };
  // Of the schema as it came, for an app that shows a password by changing the
  // type of its field.
  const ids = passwordIds(schema);
  const compile = createCompiler(ids);
  let held = 0;

  // The schemas of the forms that lack a result.
  const stopped = new Set<FormDataCollectionType>();
  const refreshed = new WeakMap<
    object,
    { values: Record<string, unknown>; count: number }
  >();
  budgets.open.refresh = () => {
    const stores = new Set([...stopped].map((s) => formOf.get(s)?.store));
    stopped.clear();
    for (const store of stores) {
      if (!store) continue;
      const state = store.getState();
      const last = refreshed.get(store);
      const count =
        last && shallowEqual(last.values, state.values) ? last.count + 1 : 1;
      if (count > MAX_REFRESHES) continue;
      refreshed.set(store, { values: state.values, count });
      // New values that are the same. Not a reset, so it must not count as one.
      store.resets!--;
      store.reset({ ...state, values: { ...state.values } });
    }
  };

  return (text, marker, place) => {
    const { gets, isRules, key, path, field } = place;
    const compiled = compile(text, valuesAt(place, marker));

    /** Names the function in what it throws, which ends up in the console. */
    const call = (args: unknown[], terms: Terms, at = path) => {
      try {
        return compiled(args, terms);
      } catch (error) {
        const isKnown = error instanceof Problem;
        throw new Problem(
          `${at}: ${
            isKnown
              ? error.message
              : // Its message can quote a value, which might be a password.
                `it fails with a ${error instanceof Error ? error.name : "problem"}`
          }`,
          isKnown && error.isShortage
        );
      }
    };

    /** A function in a rule. `run` gets what to hide in the values. */
    const forRule = (
      kind: string,
      at: string,
      run: (args: unknown[], budget: Budget, hidden: Hidden) => unknown
    ): AnyFunction => {
      const isCustom = kind === "custom";
      const budget =
        budgets[
          // By its id: a field of another type can share the value.
          isCustom && ids.has(String(field?.fieldId)) ? "secret" : "open"
        ];
      const attempt = (args: unknown[]) => {
        const values: any = args[isCustom ? 1 : 0];
        const hidden: Hidden = new Map([
          // The app may have added a password since.
          [values, [ids, ...idsFor(schemaOf.get(values))]],
        ]);
        const result = run(args, budget, hidden);
        // Every value would pass it.
        if (kind === "equalTo" && result === undefined)
          throw new Problem(`${at}: it gives back nothing to compare with`);
        return result;
      };
      if (!isCustom) return (...args) => attempt(args);
      return patient(attempt);
    };

    if (gets === "action")
      return patient(([{ signal: _, ...context }]) =>
        withArgs(
          (...all) =>
            call(all, {
              budget: budgets.open,
              // The passwords of the current schema are not even in there.
              hidden: new Map([[context.values, [ids]]]),
            }).data,
          marker
        )(context)
      );
    if (gets === "response")
      return Object.assign(
        withArgs(
          (...args) =>
            withoutStyles(
              call(args, { budget: budgets.open, hidden: new Map() }).data
            ),
          marker
        ),
        // For a grid, which shows images.
        { isStored: true }
      );
    if (gets !== "context")
      return forRule(key, path, (args, budget, hidden) =>
        withArgs(
          (...all) => call(all, { budget, hidden }).data,
          marker
        )(...args)
      );

    let size = 0;
    const isOptions = /\.options(\.fn)?$/.test(path);
    const compute = withArgs((context: FieldPropContext, ...rest) => {
      const args = [context, ...rest];
      const { values, formSchema } = context;
      const hide = () => [ids, ...idsFor(formSchema)];
      // Computed rules can hold functions, which use what surrounds them. So
      // each call of one computes the rules again, with the same values.
      const keep = (at: string) => {
        const [, index, name] =
          /^\[(\d+)\]\.(custom|equalTo|notEqualTo)$/.exec(at) ?? [];
        return (
          name &&
          forRule(
            name,
            path + at,
            (inner, budget, hidden) =>
              call(
                args,
                {
                  budget,
                  hidden: hidden.set(values, hide()),
                  inner: { index: +index, key: name, args: inner },
                },
                path + at
              ).data
          )
        );
      };
      try {
        const result = call(args, {
          budget: budgets.open,
          hidden: new Map([[values, hide()]]),
          keep: isRules ? keep : undefined,
        });
        held += result.size - size;
        size = result.size;
        if (held > MAX_HELD) {
          held -= size;
          size = 0;
          fail(`${path}: the functions of the form give back too much`);
        }
        return isOptions ? withoutStyles(result.data) : result.data;
      } catch (error) {
        if (error instanceof Problem && error.isShortage && formSchema)
          stopped.add(formSchema);
        throw error;
      }
    }, marker);
    return isRules ? guardRules(compute, path) : compute;
  };
};
