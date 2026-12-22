import { useFormTheme } from "@/context/FormTheme";
import { useClassNames } from "@/hooks/useClassNames";
import { BaseField, FormControl, FormSlot } from "@/types";
import React from "react";
import "./FieldStyles.css";

interface ControlProps extends Record<string, any> {
  control: FormControl;
  field: Partial<BaseField>;
  styleSlot?: FormSlot;
  defaultClass?: string;
  hasError?: boolean;
}

/** A native control, or the component the theme renders in its place. */
export const Control: React.FC<ControlProps> = ({
  control,
  field,
  styleSlot = "input",
  defaultClass,
  hasError,
  className,
  ...props
}) => {
  const cn = useClassNames(field);
  const Custom = useFormTheme().components?.[control];
  const Component =
    Custom ??
    (control === "checkbox" || control === "radio" ? "input" : control);
  return (
    <Component
      {...props}
      className={cn(styleSlot, !Custom && defaultClass, className, hasError)}
    />
  );
};
