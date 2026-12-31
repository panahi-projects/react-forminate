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
// Without them, a value that is set to twice itself soon fills the memory.
const MAX_TEXT = 100_000;
const MAX_PARTS = 100_000;
type Budget = { parts: number };

/**
 * A copy that holds only what JSON can. Leaves out `__proto__`, which is a key
 * like any other in the answer of a server.
 */
export const toData = (
  value: unknown,
  depth = 0,
  left: Budget = { parts: MAX_PARTS }
): unknown => {
  if (--left.parts < 0) throw new Error(`it has more than ${MAX_PARTS} parts`);
  if (isPrimitive(value)) return value;
  if (value instanceof Date) return value.toISOString();
  if (depth < MAX_DEPTH) {
    if (Array.isArray(value))
      return value.map((item) => toData(item, depth + 1, left));
    if (isPlain(value))
      return Object.fromEntries(
        Object.keys(value)
          .filter((key) => key !== "__proto__")
          .map((key) => [key, toData(value[key], depth + 1, left)])
      );
  }
  throw new Error("only text, numbers, lists and plain objects can be used");
};

export const toText = (value: unknown): string => {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(toText).join(",");
  // `String` would call what is in an object, or throw.
  const data = toData(value);
  if (isPrimitive(data)) return String(data);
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
    left: Budget = { parts: MAX_PARTS }
  ): unknown => {
    if (typeof template === "string") {
      const whole = /^\{\{([^{}]*)\}\}$/.exec(template);
      if (whole) return toData(valueOf(whole[1]), depth, left);
      let { length } = template;
      return template.replace(PLACEHOLDER, (_, name) => {
        const text = toText(valueOf(name));
        length += text.length;
        if (length > MAX_TEXT)
          throw new Error(
            `a text would get longer than ${MAX_TEXT} characters`
          );
        return text;
      });
    }
    if (depth < MAX_DEPTH) {
      if (Array.isArray(template))
        return template.map((item) => fill(item, depth + 1, left));
      if (isPlain(template))
        return Object.fromEntries(
          Object.entries(template)
            .filter(([key]) => key !== "__proto__")
            .map(([key, item]) => [key, fill(item, depth + 1, left)])
        );
    }
    return toData(template, depth, left);
  };

  return { valueOf, fill };
};
