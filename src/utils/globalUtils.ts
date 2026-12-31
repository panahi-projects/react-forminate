import { OptionsType } from "@/types";
import React from "react";

export const isConvertableToNumber = (value: number | string) => {
  if (typeof value === "number") return true;
  if (typeof value === "string") {
    const trimmedValue = value.trim();
    //@ts-ignore
    return !isNaN(trimmedValue) && !isNaN(parseFloat(trimmedValue));
  }
  return false;
};
/** A malformed schema can hold anything where a list belongs, or in it. */
export const asList = <T>(value: T[] | null | undefined): T[] =>
  Array.isArray(value) ? value.filter((item) => item != null) : [];

export const pickProps = (
  props: Record<string, any>,
  keep: (key: string, value: any) => boolean
): Record<string, any> =>
  Object.fromEntries(
    Object.entries(props).filter(([key, value]) => keep(key, value))
  );

/** Whether React can render it as a component; JSON holds no such value. */
export const isComponent = (value: any): boolean =>
  // memo, forwardRef and lazy components are objects.
  typeof value === "function" || typeof value?.$$typeof === "symbol";

/** `{ $fn }` or `{ $host }`, which mean something only to `parseSchema`. */
export const isMarker = (value: any): boolean =>
  "$fn" in Object(value) || "$host" in Object(value);

const isPlainData = (value: any): boolean =>
  Array.isArray(value)
    ? value.some(isPlainData)
    : !!value &&
      Object.getPrototypeOf(value) === Object.prototype &&
      !isComponent(value);

/** Text or a React node. Plain data would take the whole form down. */
export const asNode = <T>(value: T): T | undefined =>
  isPlainData(value) ? undefined : value;

/** CSS properties. React throws for a style written as text. */
export const asStyle = (value: any): React.CSSProperties | undefined =>
  typeof value === "object" && !Array.isArray(value) ? value : undefined;

const warned = new Set<string>();

/** For what is found again at every render or keystroke. */
export const warnOnce = (message: string, ...details: unknown[]) => {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`react-forminate: ${message}`, ...details);
};

/** The options of a field, each with a value and a label that can be shown. */
export const asChoices = (options: any): Exclude<OptionsType, string>[] =>
  asList<any>(options).map((option) =>
    typeof option === "string"
      ? { value: option, label: option }
      : isPlainData(option.label)
        ? { ...option, label: undefined }
        : option
  );

export const customStringify = (obj: unknown): string => {
  const seen = new WeakSet();

  return JSON.stringify(obj, (_, value) => {
    // Handle circular references
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) return "[Circular]";
      seen.add(value);
    }

    // Handle functions
    if (typeof value === "function") {
      return `[Function: ${value.name || "anonymous"}]`;
    }

    // Handle React elements specifically
    if (React.isValidElement(value)) {
      return "[ReactElement]";
    }
    return value;
  });
};

export const shallowEqual = (
  a: Record<string, unknown>,
  b: Record<string, unknown>
) => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && Object.is(a[key], b[key]))
  );
};

/**
 * Whether two values hold the same data, treating any two functions as equal.
 * Objects other than arrays and plain ones (React nodes, files, dates) are
 * equal only to themselves.
 */
export const sameShape = (a: any, b: any, depth = 0): boolean => {
  if (Object.is(a, b)) return true;
  // Something that contains itself would never end.
  if (depth > 200) return false;
  if (typeof a === "function") return typeof b === "function";
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const proto = Object.getPrototypeOf(a);
  if (
    proto !== Object.getPrototypeOf(b) ||
    (proto !== Object.prototype && !Array.isArray(a)) ||
    React.isValidElement(a)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && sameShape(a[key], b[key], depth + 1))
  );
};
