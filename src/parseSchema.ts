import { createBinder, guardRules } from "./storedFunctions/bindFunction";
import { bindMarkers } from "./storedFunctions/bindMarkers";
import { copyData, strayMarkers } from "./storedFunctions/places";
import { hasOwn } from "./storedFunctions/values";
import { FormDataCollectionType, ParseSchemaOptions } from "./types";
import { warnOnce } from "./utils";

/**
 * Turns a stored schema, as JSON or already parsed, into one for `DynamicForm`:
 * `{ "$fn": "(value) => value > 3" }` becomes a function, which this package
 * computes itself without running any code, and `{ "$host": "name" }` becomes
 * what `host` has under that name. Throws only for a text that is no JSON; what
 * can't be used is reported in the console, or to `onProblem`.
 *
 * In a component, wrap it in `useMemo`.
 */
export const parseSchema = (
  schema: string | object,
  {
    host = {},
    onProblem = (path, problem) => warnOnce(`${path}: ${problem}`),
  }: ParseSchemaOptions = {}
): FormDataCollectionType => {
  const copy = copyData(
    typeof schema === "string" ? JSON.parse(schema) : schema
  );
  bindMarkers(copy, {
    bindFunction: createBinder(copy),
    guardRules,
    findHost: (name) => (hasOwn(host, name) ? host[name] : undefined),
    report: onProblem,
  });
  // Left where they mean nothing, e.g. in the pattern of a rule.
  for (const path of strayMarkers(copy))
    onProblem(path, "{ $fn } and { $host } mean nothing here.");
  return copy;
};
