import { FormTheme } from "@/types";
import { isComponent, pickProps } from "@/utils";

/**
 * Whether a theme in a schema may set this control: with a component, or with
 * the native element's own name, which undoes the app's theme. Another tag
 * would get the attributes of a control and could run or send something.
 */
export const isAllowedControl = (control: string, value: unknown): boolean =>
  value == null ||
  isComponent(value) ||
  value === (/^(checkbox|radio)$/.test(control) ? "input" : control);

/** The theme of a schema without what only the app's own code may set. */
export const schemaTheme = (theme?: FormTheme): FormTheme | undefined => {
  if (!theme) return;
  const safe = {
    ...theme,
    components: pickProps(theme.components ?? {}, isAllowedControl),
  };
  if (safe.mergeClassNames && typeof safe.mergeClassNames !== "function")
    delete safe.mergeClassNames;
  return safe;
};
