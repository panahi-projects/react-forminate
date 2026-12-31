import { PLACEHOLDER } from "./requestAccess";

/** The answer that the actions follow. */
export type Answer = { response?: unknown; status?: number };

type Plain = Record<string, unknown>;

const hasOwn = (object: object, key: string) =>
  Object.prototype.hasOwnProperty.call(object, key);

export const isPlain = (value: unknown): value is Plain => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  // A React element is a plain object too.
  return (
    (!proto || !Object.getPrototypeOf(proto)) && !hasOwn(value, "$$typeof")
  );
};

const isPrimitive = (value: unknown) =>
  value == null || ["string", "number", "boolean"].includes(typeof value);

const MAX_DEPTH = 50;
// Without them, a value that is set to twice itself soon fills the memory. For
// all that is filled in at once; a value on its own can be a file.
const MAX_TEXT = 100_000;
const MAX_PARTS = 100_000;
const MAX_CHARACTERS = 20_000_000;
export const createBudget = () => ({
  text: MAX_TEXT,
  parts: MAX_PARTS,
  characters: MAX_CHARACTERS,
});
type Budget = ReturnType<typeof createBudget>;

const payPart = (left: Budget) => {
  if (--left.parts < 0) throw new Error(`it has more than ${MAX_PARTS} parts`);
};
/** For each time that a text is used, also if it is the same one. */
const payCharacters = (text: string, left: Budget) => {
  if ((left.characters -= text.length) < 0)
    throw new Error(`it has more than ${MAX_CHARACTERS} characters`);
};
/** A copy of an object, with what `copy` makes of its values. */
const copyOf = (
  value: Plain,
  left: Budget,
  copy: (part: unknown) => unknown
): Plain =>
  Object.fromEntries(
    Object.keys(value)
      .filter((key) => key !== "__proto__")
      .map((key) => {
        payCharacters(key, left);
        return [key, copy(value[key])];
      })
  );

/**
 * A copy that holds only what JSON can. Leaves out `__proto__`, which is a key
 * like any other in the answer of a server.
 */
export const toData = (
  value: unknown,
  depth = 0,
  left = createBudget()
): unknown => {
  payPart(left);
  if (typeof value === "string") payCharacters(value, left);
  if (isPrimitive(value)) return value;
  if (value instanceof Date) return value.toISOString();
  if (depth < MAX_DEPTH) {
    if (Array.isArray(value))
      return value.map((item) => toData(item, depth + 1, left));
    if (isPlain(value))
      return copyOf(value, left, (part) => toData(part, depth + 1, left));
  }
  throw new Error("only text, numbers, lists and plain objects can be used");
};

export const toText = (value: unknown, left = createBudget()): string => {
  // Paid for each item before the next one, and not once all are joined.
  const pay = (text: string) => {
    if ((left.text -= text.length + 1) < 0)
      throw new Error(`a text would get longer than ${MAX_TEXT} characters`);
    return text;
  };
  if (value == null) return pay("");
  if (Array.isArray(value))
    return value.map((item) => toText(item, left)).join(",");
  // `String` would call what is in an object, or throw.
  const data = toData(value, 0, left);
  if (isPrimitive(data)) return pay(String(data));
  throw new Error("an object can't be a part of a text");
};

const partOf = (value: unknown, key: string): unknown =>
  value &&
  typeof value === "object" &&
  key !== "__proto__" &&
  hasOwn(value, key)
    ? (value as Plain)[key]
    : undefined;

export type Reader = ReturnType<typeof createReader>;

/** Fills in `{{name}}`. A value is never searched for placeholders itself. */
export const createReader = (
  { response, status }: Answer,
  readField: (fieldId: string) => unknown
) => {
  const valueOf = (name: string): unknown => {
    const [root, ...path] = name.trim().split(".");
    if (root === "$response") return path.reduce(partOf, response);
    return name.trim() === "$status" ? status : readField(name.trim());
  };

  const fill = (
    template: unknown,
    depth = 0,
    left: Budget = createBudget()
  ): unknown => {
    if (typeof template === "string") {
      const whole = /^\{\{([^{}]*)\}\}$/.exec(template);
      if (whole) return toData(valueOf(whole[1]), depth, left);
      payPart(left);
      payCharacters(template, left);
      return template.replace(PLACEHOLDER, (_, name) =>
        toText(valueOf(name), left)
      );
    }
    if (depth < MAX_DEPTH && template && typeof template === "object") {
      payPart(left);
      if (Array.isArray(template))
        return template.map((item) => fill(item, depth + 1, left));
      if (isPlain(template))
        return copyOf(template, left, (part) => fill(part, depth + 1, left));
    }
    return toData(template, depth, left);
  };

  return { valueOf, fill };
};
