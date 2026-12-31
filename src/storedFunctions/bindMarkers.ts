import { FormDataCollectionType } from "@/types";
import { isMarker } from "@/utils/globalUtils";
import { forEachPlace, Marker, Place } from "./places";

// validateSchema uses this file too, so it must not import `compile`, or every
// app that checks a schema would load it.

export type AnyFunction = (...args: any[]) => unknown;

// What each function was made of, to store it again.
let markers: WeakMap<object, Marker> | undefined;
const remember = <T extends object>(made: T, marker: Marker): T => {
  (markers ??= new WeakMap()).set(made, marker);
  return made;
};
export const markerOf = (value: unknown): Marker | undefined =>
  typeof value === "function" ? markers?.get(value) : undefined;

/** A rule that nothing passes. */
export const failingRules = () => [{ custom: () => false }];

/** Rules, or `{ fn, dependsOn }`, which gives them. */
const isRuleList = (value: any) =>
  Array.isArray(value) || typeof value?.fn === "function";

/** Puts what the marker stands for after the first argument. */
export const withArgs = (func: AnyFunction, { args }: Marker): AnyFunction =>
  args === undefined ? func : (first, ...rest) => func(first, args, ...rest);

export type Binding = {
  /** Makes a function of its text, or throws an error that says why not. */
  bindFunction: (text: string, marker: Marker, place: Place) => AnyFunction;
  /** Checks what a function of the app gives back as the rules of a field. */
  guardRules?: (compute: AnyFunction, path: string) => AnyFunction;
  findHost: (name: string) => unknown;
  report: (path: string, problem: string) => void;
};

/**
 * Replaces the markers at the places for them. What can't be bound is reported
 * and fails when it is used.
 */
export const bindMarkers = (
  schema: FormDataCollectionType,
  { bindFunction, guardRules, findHost, report }: Binding
) =>
  forEachPlace(schema, (place) => {
    const { holder, key, path, gets, isRules, isRule } = place;
    const marker = holder[key] as Marker;
    if (!isMarker(marker)) return;
    if (isRule) {
      report(path, "Only the functions in a rule can be stored like this.");
      [holder[key]] = failingRules();
      return;
    }
    const { $fn, $host, args } = marker;

    const refuse = (at: string, problem: string) => {
      report(at, problem);
      if (!gets) return undefined;
      return remember(
        isRules
          ? failingRules
          : () => {
              throw new Error(`${at}: ${problem}`);
            },
        marker
      );
    };

    const bind = (): unknown => {
      if ("$fn" in marker && "$host" in marker)
        return refuse(path, 'It can\'t have both "$fn" and "$host".');
      if ("$host" in marker) {
        const value = typeof $host === "string" ? findHost($host) : undefined;
        if (value === undefined)
          return refuse(
            `${path}.$host`,
            `The app hands in nothing under the name ${JSON.stringify($host)}.`
          );
        if (typeof value !== "function") {
          if (gets && gets !== "context")
            return refuse(`${path}.$host`, `"${$host}" is no function.`);
          // Anything else would count as no rules.
          return isRules && !(key === "validation" && isRuleList(value))
            ? refuse(`${path}.$host`, `"${$host}" gives no list of rules.`)
            : value;
        }
        if (isRules && guardRules)
          return remember(
            guardRules(withArgs(value as AnyFunction, marker), path),
            marker
          );
        if (args === undefined) return value;
        if (!gets) {
          report(`${path}.args`, "It has no effect here.");
          return value;
        }
        return remember(withArgs(value as AnyFunction, marker), marker);
      }
      if (!gets)
        return refuse(
          path,
          "Only { $host } works here, the name of something that the app hands in."
        );
      if (typeof $fn !== "string")
        return refuse(`${path}.$fn`, "It has to be the text of a function.");
      try {
        return remember(bindFunction($fn, marker, place), marker);
      } catch (error) {
        return refuse(
          `${path}.$fn`,
          `The function can't be used: ${(error as Error).message}.`
        );
      }
    };
    const value = bind();
    if (value === undefined) delete holder[key];
    else holder[key] = value;
  });
