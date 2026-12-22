import { Control } from "@/components/StyledElements";
import { useFormActions, useFormValues, useOptimizedField } from "@/hooks";
import { useFormTheme } from "@/context/FormTheme";
import { ButtonFieldType } from "@/types";
import React, { useCallback } from "react";

const ButtonField: React.FC<ButtonFieldType> = (props) => {
  const {
    props: fieldProps,
    fieldParams,
    formContext,
  } = useOptimizedField(props);

  const formValues = useFormValues();
  const { validateForm } = useFormActions();

  // Handle submit button functionality
  const handleClick = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      // If this is a submit button, handle form submission
      if (fieldProps.buttonType === "submit") {
        // Call the original onClick handler if provided
        if (props.onClick) {
          // Create a custom event with form values attached
          const isValid = await validateForm(formContext?.formSchema);

          props.onClick(event, formValues, isValid);
        }
      } else if (fieldProps.buttonType === "reset") {
        // Reset form values to initial state
        if (formContext?.resetForm) {
          formContext.resetForm();
        }
        // Call the original onClick handler if provided
        if (props.onClick) {
          props.onClick(event, formValues);
        }
      } else {
        if (props.onClick) {
          props.onClick(event, formValues);
        }
      }
    },
    [fieldProps.buttonType, props.onClick, formValues, props.fieldId]
  );

  const { variant, size, icon, loading } = fieldProps;
  const { unstyled } = useFormTheme();
  const modifiers = [
    variant && `form-button-${variant}`,
    size && `form-button-${size}`,
    loading && "form-button-loading",
    fieldParams.className,
  ].filter(Boolean);

  return (
    <Control
      control="button"
      styleSlot="button"
      field={fieldProps}
      defaultClass="form-element form-button"
      {...fieldParams}
      className={unstyled ? fieldParams.className : modifiers.join(" ")}
      size={undefined} // the schema's size is a modifier, not the HTML attribute
      data-variant={variant}
      data-size={size}
      type={fieldProps.buttonType || "button"}
      disabled={fieldParams.disabled || loading || undefined}
      aria-busy={loading || undefined}
      onClick={handleClick}
    >
      {loading
        ? !unstyled && (
            <span className="form-button-spinner" aria-hidden="true" />
          )
        : icon && (
            <span
              className={unstyled ? undefined : "form-button-icon"}
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
      {props.text as string}
    </Control>
  );
};

export default React.memo(ButtonField);
