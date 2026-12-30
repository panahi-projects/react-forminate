import { bindMarkers } from "./storedFunctions/bindMarkers";
import { copyData } from "./storedFunctions/places";
import { hasOwn } from "./storedFunctions/values";
import { FormDataCollectionType, ParseSchemaOptions } from "./types";
import { warnOnce } from "./utils";

/**
 * Turns a stored schema, as JSON or already parsed, into one for `DynamicForm`:
 * `{ "$fn": "(value) => value > 3" }` becomes a function, which this package
 * computes itself without running any code, and `{ "$host": "name" }` becomes
 * what `host` has under that name. Throws only for a text that is no JSON; what
 * can't be used is reported in the console and by `validateSchema`.
 *
 * In a component, wrap it in `useMemo`.
 */
export const parseSchema = (
  schema: string | object,
  { host = {} }: ParseSchemaOptions = {}
): FormDataCollectionType => {
  const copy = copyData(
    typeof schema === "string" ? JSON.parse(schema) : schema
  );
  bindMarkers(
    copy,
    (name) => (hasOwn(host, name) ? { value: host[name] } : undefined),
    (path, problem) => warnOnce(`${path}: ${problem}`)
  );
  return copy;
};
