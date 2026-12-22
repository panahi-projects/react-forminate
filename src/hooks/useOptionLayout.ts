import { useFormTheme } from "@/context/FormTheme";
import { BaseField, FieldLayout } from "@/types";
import { CSSProperties } from "react";
import { useClassNames } from "./useClassNames";

/**
 * The inline layout of checkbox and radio options. Classes could not override
 * it, so a part that the theme or the field styles goes without.
 */
export const useOptionLayout = (field: BaseField, layout: FieldLayout) => {
  const { unstyled } = useFormTheme();
  const cn = useClassNames(field);
  const inline = layout === "inline";
  const options: CSSProperties = {
    display: "flex",
    flexDirection: inline ? "row" : "column",
    gap: inline ? "24px" : "8px",
    flexWrap: "wrap",
  };
  const option: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: field.type === "radio" ? "8px" : "4px",
    cursor: "pointer",
  };
  return {
    options: unstyled || cn("options") ? undefined : options,
    option: unstyled || cn("option") ? undefined : option,
  };
};
