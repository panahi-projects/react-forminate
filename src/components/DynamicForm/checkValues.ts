import { asyncResults } from "@/helpers/validation/validationStrategies";
import type { FormStoreReader } from "@/context/formStore";

/**
 * Runs a check of the form, and again if values change meanwhile, so that what
 * follows is about the values on screen. `isValid` is null if nothing should
 * follow: `check` said so, or `isOver` before there was anything to check.
 */
export const checkValues = async (
  // Asked each time: an app that overrides the form brings a new one.
  store: () => FormStoreReader,
  check: () => Promise<boolean | null | undefined>,
  isOver: () => boolean
) => {
  const results = new Map();
  for (let pass = 1; ; pass++) {
    const { getState, pending } = store();
    // One update can cause another: a dropped choice is a change too.
    while (pending?.size) await pending.values().next().value!();
    const { values } = getState();
    // Everything is checked anew once. If the values still change after that,
    // as with a clock, slow rules of the other fields must not hold it up.
    if (pass > 1) asyncResults.set(values, results);
    const isValid = isOver() ? null : await check();
    asyncResults.delete(values);
    if (
      isValid === null ||
      isOver() ||
      store().getState().values === values ||
      // A value with a slow rule that never stops changing: the form could not
      // be submitted at all without settling for the values checked last.
      pass > 9
    )
      return { isValid, values };
  }
};
