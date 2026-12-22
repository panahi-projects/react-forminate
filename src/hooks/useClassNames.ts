import { useFormTheme } from "@/context/FormTheme";
import { FormClassNames, FormSlot, FormTheme } from "@/types";
import { useCallback } from "react";

type StyledField = {
  type?: string;
  classNames?: FormClassNames;
  disableDefaultStyling?: boolean;
};

const themeClass = (theme: FormTheme, type: string, slot: FormSlot) =>
  theme.fields?.[type]?.[slot] ?? theme.classNames?.[slot];

/**
 * Resolves the classes of a field's parts: the default ones, the theme's, and
 * the field's own. Custom fields can use it to follow the form's theme.
 */
export const useClassNames = ({
  type = "",
  classNames,
  disableDefaultStyling,
}: StyledField = {}) => {
  const theme = useFormTheme();
  return useCallback(
    (
      slot: FormSlot,
      defaultClass?: string | false,
      ownClass?: string,
      hasError?: boolean
    ): string | undefined => {
      const base = !theme.unstyled && !disableDefaultStyling && defaultClass;
      const parts = [
        base,
        // The submit button looks like the other buttons unless told otherwise.
        themeClass(theme, type, slot) ??
          (slot === "submit" ? themeClass(theme, "button", "button") : ""),
        ownClass,
        classNames?.[slot],
      ];
      if (hasError)
        parts.push(
          base && "form-element-error",
          themeClass(theme, type, "inputError"),
          classNames?.inputError
        );
      const used = parts.filter(Boolean) as string[];
      return (theme.mergeClassNames?.(...used) ?? used.join(" ")) || undefined;
    },
    [theme, type, classNames, disableDefaultStyling]
  );
};
