import type { FormInternals } from "@/context/formStore";
import type { FormDataCollectionType } from "@/types";

// For stored functions, which don't get these: a rule gets only values, and
// what computes a prop doesn't know where it is shown.

/** The schema that the values of a form were checked with. */
export const schemaOf = new WeakMap<object, FormDataCollectionType>();
/**
 * What was rendered with a schema, as `FormInternals.shown`. The forms that got
 * the same object share it: a function in the schema can't tell them apart, and
 * a password of one must not be read through another.
 */
export const shownOf = new WeakMap<object, Set<string>>();
/** The form that showed a schema last. */
export const formOf = new WeakMap<object, FormInternals>();
