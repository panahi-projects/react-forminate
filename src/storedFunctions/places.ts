import { COMPUTED_PROPS } from "@/helpers/propertyProcessor";
import { HostReference, StoredFunction } from "@/types";
import { isMarker } from "@/utils/globalUtils";
import { isPlain } from "./values";

export type Marker = Partial<StoredFunction & HostReference>;

/** A place in a schema that can hold a function or something of the app. */
export type Place = {
  holder: Record<string, any>;
  key: string;
  path: string;
  /**
   * What a function gets there. Without it the place takes only what the app
   * hands in, because a stored function could do nothing useful with an event.
   */
  gets?: "context" | "value" | "values" | "response" | "action";
  /** The rules of a field, which must not be missing after an error. */
  isRules?: boolean;
  /** A whole rule, which can't be either of the two. */
  isRule?: boolean;
  /** For a function in a rule: the field that it belongs to. */
  field?: Record<string, any>;
};

/** Which parameter of a function in a rule holds the values of the form. */
export const valuesAt = ({ gets }: Place, { args }: Marker) =>
  gets === "values"
    ? 0
    : gets === "value"
      ? args === undefined
        ? 1
        : 2
      : undefined;

const HOST_PROPS = [
  "as",
  "icon",
  "children",
  "header",
  "footer",
  "offsetStartChildren",
  "offsetEndChildren",
  "descriptionComponent",
  "errorComponent",
];

/** Where an action of a field event holds further ones. */
const NEXT_ACTIONS = ["onSuccess", "onError", "then", "else"];

/** Values of the author or the user: nothing in them is ever resolved. */
export const DATA_PROPS = ["_defaultValue", "meta", "params", "extraProps"];

const listOf = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** Calls `visit` for every place that holds something. */
export const forEachPlace = (schema: any, visit: (place: Place) => void) => {
  const look = (
    holder: any,
    key: string,
    path: string,
    rest?: Pick<Place, "gets" | "isRules" | "field">
  ) => {
    if (isPlain(holder) && holder[key] != null)
      visit({ holder, key, path: path ? `${path}.${key}` : key, ...rest });
  };
  /** A function, or `{ fn, dependsOn }`. */
  const lookComputed = (
    holder: any,
    key: string,
    path: string,
    isRules?: boolean
  ) => {
    const rest = {
      gets: "context" as const,
      isRules,
      field: isRules ? holder : undefined,
    };
    look(holder, key, path, rest);
    look(holder?.[key], "fn", `${path}.${key}`, rest);
  };
  const lookAll = (holder: any, path: string) => {
    if (isPlain(holder))
      Object.keys(holder).forEach((key) => look(holder, key, path));
  };

  const lookInActions = (events: unknown, path: string) => {
    if (!isPlain(events)) return;
    // Grows meanwhile, like the lists of fields below.
    const found = new Map<unknown, string>();
    const add = (value: unknown, at: string) => {
      if (value && !found.has(value)) found.set(value, at);
    };
    for (const name of Object.keys(events))
      add(events[name], `${path}.${name}`);
    found.forEach((at, actions) => {
      listOf(actions).forEach((action, i) => add(action, `${at}[${i}]`));
      if (!isPlain(actions)) return;
      look(actions, "run", at, { gets: "action" });
      for (const name of NEXT_ACTIONS) add(actions[name], `${at}.${name}`);
    });
  };

  const lookInFields = (fields: unknown, path: string) =>
    listOf(fields).forEach((field, i) => {
      if (!isPlain(field)) return;
      const at = `${path}[${i}]`;
      for (const key of COMPUTED_PROPS)
        lookComputed(field, key, at, key === "validation");
      listOf(field.validation).forEach((rule, j) => {
        const rulePath = `${at}.validation[${j}]`;
        if (isMarker(rule))
          visit({
            holder: field.validation as any,
            key: String(j),
            path: rulePath,
            isRule: true,
          });
        look(rule, "custom", rulePath, { gets: "value", field });
        look(rule, "equalTo", rulePath, { gets: "values", field });
        look(rule, "notEqualTo", rulePath, { gets: "values", field });
      });
      look(field.dynamicOptions, "transformResponse", `${at}.dynamicOptions`, {
        gets: "response",
      });
      for (const key of Object.keys(field))
        if (HOST_PROPS.includes(key) || /^on[A-Z]/.test(key))
          look(field, key, at);
      lookAll(field.icons, `${at}.icons`);
      lookAll(field.events, `${at}.events`);
      lookInActions(field.events, `${at}.events`);
      if (field.fields && !lists.has(field.fields))
        lists.set(field.fields, `${at}.fields`);
    });

  if (!isPlain(schema)) return;
  const options: any = schema.options;
  lookComputed(options?.submit, "disabled", "options.submit");
  for (const name of ["submit", "loading", "skeleton"])
    look(options?.[name], "component", `options.${name}`);
  look(options?.theme, "mergeClassNames", "options.theme");
  lookAll(options?.theme?.components, "options.theme.components");

  // Grows meanwhile. A recursion could be too deep for some JSON, and a list
  // that contains itself would never end.
  const lists = new Map<unknown, string>([[schema.fields, "fields"]]);
  lists.forEach((path, fields) => lookInFields(fields, path));
};

/** Markers that nothing resolves where they are. */
export const strayMarkers = (schema: unknown): string[] => {
  const found: string[] = [];
  const paths = new Map<unknown, string>([[schema, ""]]);
  paths.forEach((path, node) => {
    const isList = Array.isArray(node);
    if (!isList && !isPlain(node)) return;
    if (isMarker(node)) found.push(path);
    const value = node as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const part = value[key];
      if (DATA_PROPS.includes(key) || typeof part !== "object") continue;
      if (!paths.has(part))
        paths.set(
          part,
          isList ? `${path}[${key}]` : path ? `${path}.${key}` : key
        );
    }
  });
  return found;
};

/**
 * A copy of the lists and plain objects in it. Leaves out `__proto__`, which in
 * JSON is a key like any other but would change what it is copied into.
 */
export const copyData = (root: unknown): any => {
  const copies = new Map<unknown, any>();
  const copyOf = (value: unknown) => {
    if (!Array.isArray(value) && !isPlain(value)) return value;
    if (!copies.has(value)) copies.set(value, Array.isArray(value) ? [] : {});
    return copies.get(value);
  };
  const copy = copyOf(root);
  // Grows meanwhile, like the lists above.
  copies.forEach((to, from: any) => {
    for (const key of Object.keys(from))
      if (key !== "__proto__") to[key] = copyOf(from[key]);
  });
  return copy;
};
