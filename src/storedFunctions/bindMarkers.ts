import { FieldPropContext, FormDataCollectionType } from "@/types";
import { isMarker, warnOnce } from "@/utils/globalUtils";
import { compile, Compiled } from "./compile";
import { hideDefaults, hidePasswords, passwordIds } from "./passwords";
import { forEachPlace, Marker, Place } from "./places";

type AnyFunction = (...args: any[]) => unknown;

// What each function was made of, to store it again.
let markers: WeakMap<object, Marker> | undefined;
const remember = <T extends object>(made: T, marker: Marker): T => {
  (markers ??= new WeakMap()).set(made, marker);
  return made;
};
export const markerOf = (value: unknown): Marker | undefined =>
  typeof value === "function" ? markers?.get(value) : undefined;

/** A rule that nothing passes. */
const failingRules = () => [{ custom: () => false }];

/**
 * Rules that can't be computed must not let everything through, as no rules
 * would do.
 */
const withFailingRules = (compute: AnyFunction, path: string): AnyFunction => {
  const failing = failingRules();
  return (context: FieldPropContext) => {
    try {
      return compute(context);
    } catch (error) {
      // Counts as reading every value, so that the next change tries again.
      Object.keys(context.values);
      warnOnce(`${path} fails, so the field is invalid.`, error);
      return failing;
    }
  };
};

/** Puts what the marker stands for after the first argument. */
const withArgs = (func: AnyFunction, { args }: Marker): AnyFunction =>
  args === undefined ? func : (first, ...rest) => func(first, args, ...rest);

const bindFunction = (
  compiled: Compiled,
  marker: Marker,
  { gets, isRules, path }: Place,
  schema: FormDataCollectionType
): AnyFunction => {
  const ids = (() => {
    let known: string[] | undefined;
    return () => (known ??= passwordIds(schema));
  })();

  /** Names the function in what it throws, which ends up in the console. */
  const named =
    (call: Compiled): Compiled =>
    (args, keep) => {
      try {
        return call(args, keep);
      } catch (error) {
        throw new Error(`${path}: ${(error as Error).message}`);
      }
    };
  const run = named(compiled);

  const forRule =
    (gets: Place["gets"], call: AnyFunction): AnyFunction =>
    (...args) =>
      call(
        ...args.map((arg, i) =>
          gets === "values" || (gets === "value" && i > 0)
            ? hidePasswords(arg, ids())
            : arg
        )
      );

  if (gets !== "context")
    return forRule(
      gets,
      withArgs((...args) => run(args), marker)
    );

  // Computed rules can hold functions, which use what surrounds them.
  const keep = (at: string, func: Compiled) => {
    const rule = /^\[\]\.(custom|equalTo|notEqualTo)$/.exec(at)?.[1];
    return rule && isRules
      ? forRule(rule === "custom" ? "value" : "values", (...args) =>
          named(func)(args)
        )
      : undefined;
  };
  const compute = withArgs((...args) => run(args, keep), marker);
  const bound = (context: FieldPropContext) => {
    const { values, formSchema, fieldSchema } = context;
    // The app may have changed the schema since.
    const all = [...ids(), ...passwordIds(formSchema)];
    return compute({
      ...context,
      values: hidePasswords(values, all),
      ...(formSchema && { formSchema: hideDefaults(formSchema) }),
      ...(fieldSchema && { fieldSchema: hideDefaults(fieldSchema) }),
    });
  };
  return isRules ? withFailingRules(bound, path) : bound;
};

/**
 * Replaces the markers at the places for them. What can't be bound is reported
 * and fails when it is used.
 */
export const bindMarkers = (
  schema: FormDataCollectionType,
  findHost: (name: string) => { value: unknown } | undefined,
  report: (path: string, problem: string) => void
) =>
  forEachPlace(schema, (place) => {
    const { holder, key, path, gets, isRules } = place;
    const marker = holder[key] as Marker;
    if (!isMarker(marker)) return;
    const { $fn, $host, args } = marker;

    const refuse = (at: string, problem: string) => {
      report(at, problem);
      if (!gets) return undefined;
      return remember(
        isRules
          ? failingRules
          : () => {
              throw new Error(`${at}: ${problem}`);
            },
        marker
      );
    };

    const bind = (): unknown => {
      if ("$fn" in marker && "$host" in marker)
        return refuse(path, 'It can\'t have both "$fn" and "$host".');
      if ("$host" in marker) {
        const found = typeof $host === "string" ? findHost($host) : undefined;
        if (!found)
          return refuse(
            `${path}.$host`,
            `The app hands in nothing under the name ${JSON.stringify($host)}.`
          );
        const { value } = found;
        if (typeof value !== "function")
          return gets && gets !== "context"
            ? refuse(`${path}.$host`, `"${$host}" is no function.`)
            : value;
        if (args === undefined) return value;
        if (!gets) {
          report(`${path}.args`, "It has no effect here.");
          return value;
        }
        return remember(withArgs(value as AnyFunction, marker), marker);
      }
      if (!gets)
        return refuse(
          path,
          "Only { $host } works here, the name of something that the app hands in."
        );
      if (typeof $fn !== "string")
        return refuse(`${path}.$fn`, "It has to be the text of a function.");
      try {
        return remember(
          bindFunction(compile($fn), marker, place, schema),
          marker
        );
      } catch (error) {
        return refuse(
          `${path}.$fn`,
          `The function can't be used: ${(error as Error).message}.`
        );
      }
    };
    holder[key] = bind();
  });
