import { FormDataCollectionType, FormFieldType } from "@/types";
import { allFields } from "@/utils/fieldUtils";
import { fail } from "./limits";
import { hasOwn, isPlain } from "./values";

// A stored function comes from outside of the app, and what it gives back can
// be shown or sent. So it never gets the value of a password field, apart from
// the field's own `custom` rule, whose result is only yes or no.

type Values = Record<string, unknown>;

/** The ids of the password fields, as keys of the values. */
export const passwordIds = (schema?: FormDataCollectionType): string[] =>
  allFields(schema?.fields)
    .filter((field) => field?.type === "password")
    .map((field) => String(field.fieldId));

/**
 * The values without those of the passwords. Reading one by its name is an
 * error rather than `undefined`, with which a rule could wrongly pass.
 */
export const hidePasswords = (values: unknown, ids: string[]): unknown => {
  if (!ids.length || !isPlain(values)) return values;
  const check = (key: string | symbol) =>
    ids.includes(key as string)
      ? fail(`it can't read the password "${String(key)}"`)
      : key;
  const read = (key: string | symbol) =>
    (values as Values)[check(key) as string];
  // Not a proxy of the values themselves: theirs might be frozen, and a proxy
  // can't leave out a key of such an object. It asks them for everything, so
  // that the form still notices what the function depends on.
  return new Proxy({} as Values, {
    get: (_, key) => read(key),
    has: (_, key) => check(key) in values,
    ownKeys: () =>
      Reflect.ownKeys(values).filter((key) => !ids.includes(key as string)),
    getOwnPropertyDescriptor: (_, key) =>
      hasOwn(values, check(key))
        ? {
            value: read(key),
            enumerable: true,
            configurable: true,
            writable: true,
          }
        : undefined,
  });
};

/** A field or form without the default values of the password fields in it. */
export const hideDefaults = <T extends { fields?: FormFieldType[] }>(
  node: T
): T => {
  if (!isPlain(node)) return node;
  let copy: any = node;
  if (Array.isArray(node.fields)) {
    const fields = node.fields.map(hideDefaults);
    if (fields.some((field, i) => field !== node.fields![i]))
      copy = { ...node, fields };
  }
  if ((node as Partial<FormFieldType>).type === "password") {
    const { _defaultValue, value, defaultValue, ...rest } = copy;
    copy = rest;
  }
  return copy;
};
