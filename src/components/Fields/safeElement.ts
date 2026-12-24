// Has a chunk of its own (see vite.config.ts), which would take along anything
// imported here.

// A schema can come from a server or a language model, so the elements it names
// must not be able to load, run or send anything.
const INERT_TAG =
  /^(div|span|p|section|article|main|header|footer|aside|nav|fieldset|h[1-6]|[uo]l|li|blockquote|pre|code|small|strong|em|label|figure|figcaption)$/;

/** Whether `as` is a tag from the list above or a React component. */
export const isAllowedElement = (as: any, hasChildren: boolean): boolean =>
  typeof as === "string"
    ? // React throws for an <hr> with something in it.
      INERT_TAG.test(as) || (as === "hr" && !hasChildren)
    : typeof as === "function" || typeof as?.$$typeof === "symbol";

/** What a field renders as: a component is trusted, a tag has to be listed. */
export const safeElement = (
  as: any,
  hasChildren: boolean,
  fallback = "div"
): React.ElementType => {
  if (!as) return fallback as React.ElementType;
  if (isAllowedElement(as, hasChildren)) return as;
  console.warn(
    `react-forminate: "as" can't be ${JSON.stringify(as)}, a div is used instead.`
  );
  return "div";
};
