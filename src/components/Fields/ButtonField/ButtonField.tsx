import { Button } from "@/components/StyledElements";
import { useFormActions, useFormValues, useOptimizedField } from "@/hooks";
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
  const className = [
    fieldParams.className,
    variant && `form-button-${variant}`,
    size && `form-button-${size}`,
    loading && "form-button-loading",
  ]
    .filter(Boolean)
    .join(" ");

  // Create button props without conflicting event handlers
  const buttonProps = {
    ...fieldParams,
    className: className || undefined,
    size: undefined, // the schema's size is a modifier, not the HTML attribute
    type: fieldProps.buttonType || "button",
    disabled: fieldParams.disabled || loading || undefined,
    "aria-busy": loading || undefined,
    // hasError: !!fieldErrors,
  };

  const content = (
    <>
      {loading ? (
        <span className="form-button-spinner" aria-hidden="true" />
      ) : (
        icon && (
          <span className="form-button-icon" aria-hidden="true">
            {icon}
          </span>
        )
      )}
      {props.text as string}
    </>
  );

  // Handle click separately to avoid type conflicts
  const handleButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    handleClick(e);
  };
  return !fieldProps.disableDefaultStyling ? (
    <Button {...buttonProps} onClick={handleButtonClick}>
      {content}
    </Button>
  ) : (
    <button {...buttonProps} onClick={handleButtonClick}>
      {content}
    </button>
  );
  // return !fieldProps.disableDefaultStyling ? (
  //   <Button
  //     {...buttonProps}
  //     onClick={handleButtonClick}
  //     text={fieldParams.text}
  //     {...(eventHandlers.htmlHandlers as any)}
  //   />
  // ) : (
  //   <button {...buttonProps} onClick={handleButtonClick}>
  //     {fieldParams.text}
  //   </button>
  // );
};

export default React.memo(ButtonField);
