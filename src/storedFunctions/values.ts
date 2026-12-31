import {
  charge,
  chargeText,
  checkPart,
  fail,
  isOwn,
  isSecret,
  newText,
  show,
  textMade,
} from "./limits";
import type { Pattern } from "./pattern";

// Everything that a stored function does with a value goes through this file.
// It sees the own properties of plain objects and lists, and nothing else: no
// prototype, no getter, no class instance, DOM node or React element.

/** A function in a stored function. It is no JavaScript function on purpose:
 * whatever gets hold of it, such as `toString` or `toJSON`, can't call it. */
export class Closure {
  constructor(readonly call: (args: unknown[]) => unknown) {}
}

/** `Math`, `Number` and the like. */
export class Builtin {
  constructor(
    readonly members: Record<string, unknown>,
    readonly call?: (args: unknown[]) => unknown
  ) {}
}

/** `/a/g`, with the position that `test` and `exec` go on from. */
export class PatternValue {
  lastIndex = 0;
  constructor(readonly pattern: Pattern) {}
}

export type Plain = Record<string, unknown>;

export const hasOwn = (object: object, key: PropertyKey): boolean =>
  Object.prototype.hasOwnProperty.call(object, key);

export const isPlain = (value: unknown): value is Plain => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return (
    // Of another window too.
    (!proto || !Object.getPrototypeOf(proto)) && !hasOwn(value, "$$typeof")
  );
};

const isPrimitive = (value: unknown) =>
  value == null || ["string", "number", "boolean"].includes(typeof value);

export const isDate = (value: unknown): value is Date => value instanceof Date;

const MAX_DEPTH = 50;

export const joinList = (list: unknown[], separator: string, depth = 0) => {
  if (depth > MAX_DEPTH) fail("a list is nested too deeply");
  let all = "";
  for (let i = 0; i < list.length; i++) {
    charge(1);
    if (i) all += separator;
    if (list[i] != null) all += toText(list[i], depth + 1);
    checkPart(all);
  }
  return newText(all);
};

export const toText = (value: unknown, depth = 0): string => {
  if (typeof value === "string") {
    charge(value.length >> 6);
    return value;
  }
  if (isPrimitive(value)) return String(value);
  if (Array.isArray(value)) return joinList(value, ",", depth);
  if (isDate(value)) return Date.prototype.toString.call(value);
  // JavaScript would call these.
  if (isPlain(value) && !hasOwn(value, "toString") && !hasOwn(value, "valueOf"))
    return "[object Object]";
  return fail("it can't turn this value into text");
};

type Primitive = string | number | boolean | null | undefined;

/** The value that operators compute with. */
export const toPrimitive = (value: unknown, dateAsText = false): Primitive => {
  if (isPrimitive(value)) {
    if (typeof value === "string") charge(value.length >> 6);
    return value as Primitive;
  }
  return isDate(value) && !dateAsText
    ? Date.prototype.getTime.call(value)
    : toText(value);
};

export const toNumber = (value: unknown): number => Number(toPrimitive(value));

/** A key, once and for all: it can't turn into another one when read again. */
export const toKey = (value: unknown): string | number => {
  const key = typeof value === "number" ? value : toText(value);
  // Whoever copies the second one could forge a React element with raw HTML.
  if (key === "__proto__" || key === "$$typeof")
    fail(`it can't use the key "${key}"`);
  return key;
};

const FILE_KEYS = ["name", "size", "type", "lastModified"];

/** The keys of a password field that could hold a password. */
const isDefault = (object: object, key: string | number) =>
  /^(_defaultValue|value|defaultValue)$/.test(String(key)) &&
  hasOwn(object, "fieldId") &&
  (object as Plain).type === "password" &&
  !isOwn(object);

/** Not just `undefined`, with which a rule could wrongly pass. */
const checkSecret = (object: unknown, key: unknown) => {
  if (isSecret(object, key)) fail(`it can't read the password "${key}"`);
};

export const getValue = (object: unknown, name: unknown): unknown => {
  const key = toKey(name);
  if (object == null) return fail(`it can't read ${show(key)} of ${object}`);
  if (typeof object === "string")
    return key === "length" || /^\d+$/.test(String(key))
      ? object[key as number]
      : undefined;
  if (Array.isArray(object) || isPlain(object)) {
    checkSecret(object, key);
    if (isDefault(object, key)) return undefined;
    // Asks with "in" first, which tells the form that the function depends on
    // this value even if there is none yet.
    const property =
      key in object ? Object.getOwnPropertyDescriptor(object, key) : undefined;
    if (!property) return undefined;
    if (property.get || property.set)
      fail(`it can't read ${show(key)}, which code of the app computes`);
    const value = (object as Plain)[key];
    return typeof value === "symbol"
      ? fail(`it can't read ${show(key)}`)
      : value;
  }
  if (isPrimitive(object)) return undefined;
  if (object instanceof Builtin)
    return hasOwn(object.members, key)
      ? object.members[key]
      : fail(`${show(key)} is not supported`);
  if (
    typeof Blob !== "undefined" &&
    object instanceof Blob &&
    FILE_KEYS.includes(String(key))
  )
    return (object as unknown as Plain)[key];
  return fail(`it can't read ${show(key)} of this value`);
};

export const hasKey = (name: unknown, object: unknown): boolean => {
  const key = toKey(name);
  checkSecret(object, key);
  return Array.isArray(object) || isPlain(object)
    ? key in object && hasOwn(object, key) && !isDefault(object, key)
    : fail('it needs an object after "in"');
};

export const setKey = (object: object, name: unknown, value: unknown) => {
  (object as Plain)[toKey(name)] = value;
};

/** Without those of passwords. */
export const keysOf = (object: unknown): string[] => {
  if (!Array.isArray(object) && !isPlain(object))
    return fail("it needs an object or a list");
  const keys = Object.keys(object);
  charge(keys.length);
  return keys.filter(
    (key) => !isSecret(object, key) && !isDefault(object, key)
  );
};

export const listFrom = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : fail("it needs a list");

export const isCallable = (value: unknown): value is Closure =>
  value instanceof Closure || (value instanceof Builtin && !!value.call);

export const callValue = (value: unknown, args: unknown[]): unknown => {
  charge(1 + (args.length >> 5));
  return isCallable(value)
    ? value.call(args)
    : fail(
        typeof value === "function"
          ? "it can't call a function of the app"
          : "it calls something that is no function"
      );
};

/**
 * Dates, files and elements, which pass as they are. Nothing else may: other
 * objects could hold what was hidden. JSON can't fake an element, as it has no
 * symbols.
 */
const isOfApp = (value: any) =>
  isDate(value) ||
  (typeof Blob !== "undefined" && value instanceof Blob) ||
  (typeof value === "object" && typeof value.$$typeof === "symbol");

const MAX_RESULT_NODES = 10_000;
const MAX_RESULT_TEXT = 200_000;

/**
 * What a function gives back, and about how many bytes that keeps in memory: a
 * part of a text can keep the whole text, so all that were made count.
 */
export type Result = { data: unknown; size: number };

/**
 * A copy of what a function gives back, which can only be data. `keep` turns a
 * function at some place in it into one that the form can call.
 */
export const toData = (
  value: unknown,
  keep?: (path: string) => unknown
): Result => {
  let nodes = 0;
  let textLength = 0;
  const copy = (value: unknown, path: string, depth: number): unknown => {
    if (++nodes > MAX_RESULT_NODES || depth > MAX_DEPTH)
      fail("it gives back too much");
    if (typeof value === "string") {
      textLength += value.length;
      if (textLength > MAX_RESULT_TEXT) fail("it gives back too much text");
      chargeText(value.length);
      return value;
    }
    if (Array.isArray(value)) {
      const list: unknown[] = [];
      for (let i = 0; i < value.length; i++)
        list.push(copy(getValue(value, i), `${path}[${i}]`, depth + 1));
      return list;
    }
    if (isPlain(value)) {
      const object = {};
      for (const key of keysOf(value))
        setKey(
          object,
          key,
          copy(getValue(value, key), `${path}.${key}`, depth + 1)
        );
      return object;
    }
    if (isCallable(value) && keep) {
      const kept = keep(path);
      if (kept) return kept;
    }
    return isPrimitive(value) || typeof value === "bigint" || isOfApp(value)
      ? value
      : fail("it gives back something other than data");
  };
  return { data: copy(value, "", 0), size: textMade() * 2 + nodes * 50 };
};
