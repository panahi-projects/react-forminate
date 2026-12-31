import { FormDataCollectionType } from "@/types";
import { afterTask } from "./limits";
import { isPlain } from "./values";

// A stored function comes from outside of the app, and what it gives back can
// be shown or sent. So it never gets the value of a password field, apart from
// the field's own `custom` rule, whose result is only yes or no.

let known: WeakMap<object, Set<string>> | undefined;

/** The ids of the password fields, as keys of the values. */
export const passwordIds = (
  schema: FormDataCollectionType | undefined
): Set<string> => {
  // A stored schema can be anything.
  if (!isPlain(schema)) return new Set();
  // Looked up once per task, not once per function. Not kept for longer: an app
  // can change a schema in place.
  if (!known) {
    known = new WeakMap();
    afterTask(() => (known = undefined));
  }
  let ids = known.get(schema);
  if (!ids) {
    ids = new Set();
    // Grows meanwhile: a recursion could be too deep, or never end.
    const lists = new Set<unknown>([schema.fields]);
    for (const list of lists)
      for (const field of Array.isArray(list) ? list : []) {
        if (field?.type === "password") ids.add(String(field.fieldId));
        if (field?.fields) lists.add(field.fields);
      }
    known.set(schema, ids);
  }
  return ids;
};
