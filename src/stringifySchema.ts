import { markerOf } from "./storedFunctions/bindMarkers";
import { createCompiler } from "./storedFunctions/compile";
import { passwordIds } from "./storedFunctions/passwords";
import {
  copyData,
  forEachPlace,
  Marker,
  valuesAt,
} from "./storedFunctions/places";
import { hasOwn, isPlain } from "./storedFunctions/values";
import { FormDataCollectionType, StringifySchemaOptions } from "./types";
import { isComponent, isMarker } from "./utils";

const WAYS_OUT = [
  'Values from outside of a function can be stored with it: { $fn: "(value, args) => value >= args.min", args: { min: 18 } }.',
  'Anything can be stored by its name: hand it to stringifySchema and parseSchema as { host: { name: … } }, which gives { "$host": "name" }.',
];

/** Why JSON can't hold the value, if it can't. */
const problemOf = (value: unknown): string | undefined => {
  if (isComponent(value))
    return typeof value === "function"
      ? "a function can't be stored here"
      : "a React element or component can only be stored by its name";
  if (typeof value === "number" && !Number.isFinite(value))
    return `${value} is not in JSON`;
  if (typeof value === "bigint" || typeof value === "symbol")
    return `a ${typeof value} can't be stored`;
  const isData =
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    isPlain(value) ||
    value instanceof Date;
  return isData ? undefined : "only plain data can be stored";
};

/**
 * Turns a schema into JSON that `parseSchema` reads. Functions that only compute
 * are stored as text. Throws an error that names everything that can't be
 * stored, and why.
 */
export const stringifySchema = (
  schema: FormDataCollectionType,
  { host = {} }: StringifySchemaOptions = {}
): string => {
  const problems: string[] = [];
  const copy = copyData(schema);
  // With the same limit for all of them as in parseSchema.
  const compile = createCompiler(passwordIds(copy));
  const nameOf = (value: unknown) =>
    Object.keys(host).find((name) => host[name] === value);

  forEachPlace(copy, (place) => {
    const { holder, key, path, gets } = place;
    const value = holder[key];
    const store = (text: string, marker: Marker) => {
      try {
        compile(text, valuesAt(place, marker));
        holder[key] = marker;
      } catch (error) {
        problems.push(`${path}: ${(error as Error).message}`);
        delete holder[key];
      }
    };
    const known = isMarker(value) ? value : markerOf(value);
    if (known) {
      if (hasOwn(known, "$fn")) store(String(known.$fn), known);
      else holder[key] = known;
      return;
    }
    if (!isComponent(value)) return;
    const name = nameOf(value);
    if (name !== undefined) holder[key] = { $host: name };
    else if (typeof value === "function" && gets) {
      const text = Function.prototype.toString.call(value);
      store(text, { $fn: text });
    } else {
      problems.push(
        `${path}: ${typeof value === "function" ? "a function" : "a React element or component"} can only be stored by its name here`
      );
      delete holder[key];
    }
  });

  const parents: unknown[] = [];
  const check = (value: any, path: string) => {
    const problem = parents.includes(value)
      ? "it contains itself"
      : problemOf(value);
    if (problem) problems.push(`${path || "the schema"}: ${problem}`);
    if (problem || !value || typeof value !== "object") return;
    parents.push(value);
    for (const key of Object.keys(value)) {
      const at = Array.isArray(value)
        ? `${path}[${key}]`
        : path
          ? `${path}.${key}`
          : key;
      const part = value[key];
      // Rules take a pattern as text too, but without flags.
      if (part instanceof RegExp && /attern$/.test(key) && !part.flags)
        value[key] = part.source;
      else if (
        key === "src" &&
        value.type === "content" &&
        /^\s*blob:/i.test(part)
      )
        problems.push(
          `${at}: a blob: address is gone once the page is closed; store the image as a data: address`
        );
      else check(part, at);
    }
    parents.pop();
  };
  check(copy, "");

  if (problems.length)
    throw new Error(
      [
        "react-forminate: the schema can't be stored.",
        ...problems.map((problem) => `- ${problem}`),
        ...WAYS_OUT,
      ].join("\n")
    );
  return JSON.stringify(copy);
};
