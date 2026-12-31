import { focusableIn } from "./fieldUtils";

/**
 * Scrolls to the first field with a validation error
 * @param errors - Object containing field errors
 */
export const scrollToFirstError = (errors: Record<string, string>): void => {
  // No element has the id "", which is looked for without errors.
  const fieldElement = document.getElementById(
    Object.keys(errors ?? {})[0] ?? ""
  );

  if (fieldElement) {
    // jsdom has no scrollIntoView, and this must not break an app's tests.
    fieldElement.scrollIntoView?.({
      behavior: "smooth",
      block: "center",
    });

    // Focus the field itself, or the first focusable control inside it.
    // preventScroll keeps the smooth scroll above from being cut short.
    focusableIn(fieldElement)?.focus({ preventScroll: true });
  }
};
