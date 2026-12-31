import { FormDataCollectionType } from "@/types";
import { afterTask } from "./limits";
import { isPlain } from "./values";

// A stored function comes from outside of the app, and what it gives back can
// be shown or sent. So it never gets the value of a password field, apart from
// the field's own `custom` rule, whose result is only yes or no.

let known: WeakMap<object, Set<string>> | undefined;

let shownIds: WeakMap<object, { size: number; ids: Set<string> }> | undefined;

/**
 * The ids of the password fields that any form with the same state has shown:
 * several can share one provider, whose schema then lacks some of them.
 */
export const shownPasswords = (shown?: Set<string>): Set<string> => {
  if (!shown) return new Set();
  const last = (shownIds ??= new WeakMap()).get(shown);
  // Nothing is ever taken out of it.
  if (last?.size === shown.size) return last.ids;
  const ids = new Set(
    [...shown]
      .filter((key) => key.startsWith("password/"))
      .map((key) => key.slice("password/".length))
  );
  shownIds.set(shown, { size: shown.size, ids });
  return ids;
};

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
