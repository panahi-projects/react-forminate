import { FieldPropContext, FormDataCollectionType } from "@/types";
import { warnOnce } from "@/utils/globalUtils";
import { AnyFunction, failingRules, withArgs } from "./bindMarkers";
import { compile, Compiled } from "./compile";
import { hideDefaults, hidePasswords, passwordIds } from "./passwords";
import { Marker, Place } from "./places";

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

/** Makes a function of a stored one. Throws if its text can't be used. */
export const bindFunction = (
  text: string,
  marker: Marker,
  { gets, isRules, path }: Place,
  schema: FormDataCollectionType
): AnyFunction => {
  const compiled = compile(text);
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

  if (gets === "action") {
    const act = withArgs((...args) => run(args), marker);
    return ({ signal, ...context }) =>
      act({ ...context, values: hidePasswords(context.values, ids()) });
  }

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
