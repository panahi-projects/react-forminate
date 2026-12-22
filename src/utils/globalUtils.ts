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
export const sameShape = (a: any, b: any): boolean => {
  if (Object.is(a, b)) return true;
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
    keys.every((key) => key in b && sameShape(a[key], b[key]))
  );
};
