import { checkValues } from "@/components/DynamicForm/checkValues";
import {
  FormDataContext,
  isSubmitDisabled,
  StepsContext,
} from "@/components/DynamicForm/SubmitButton";
import { Control } from "@/components/StyledElements";
import { useFormActions, useFormValues, useOptimizedField } from "@/hooks";
import { useFormTheme } from "@/context/FormTheme";
import { useFormStore } from "@/hooks/formStoreHooks";
import { ButtonFieldType } from "@/types";
import { asNode } from "@/utils";
import React, { useCallback, useContext, useRef } from "react";

const ButtonField: React.FC<ButtonFieldType> = (props) => {
  const {
    props: fieldProps,
    fieldParams,
    eventHandlers,
    formContext,
  } = useOptimizedField(props);

  const { unstyled } = useFormTheme();
  const formValues = useFormValues();
  const { validateForm } = useFormActions();
  const { store, formSchema } = useFormStore();
  const formData = useContext(FormDataContext) ?? formSchema;
  const controls = useContext(StepsContext)?.controls;
  const isBlocked = () =>
    fieldProps.buttonType === "submit" &&
    isSubmitDisabled(formData, formValues);
  const blocked = isBlocked();

  // For a check that is still running when these are replaced.
  const latest = useRef({ store, formData, formContext, validateForm });
  latest.current = { store, formData, formContext, validateForm };

  // Handle submit button functionality
  const handleClick = useCallback(
    async (event: React.MouseEvent<HTMLButtonElement>) => {
      // If this is a submit button, handle form submission
      if (fieldProps.buttonType === "submit") {
        const { store } = latest.current;
        const { resets } = store;
        const backs = controls?.backs;
        const hasLeft = () =>
          store.resets !== resets ||
          controls?.backs !== backs ||
          !!controls?.isHeld;
        // Asked before `onClick` and before the form's `onSubmit`. The first
        // answer counts for both, as either of them may reset the form itself.
        let givenUp: boolean | undefined;
        const isGivenUp = () => (givenUp ??= hasLeft());
        if (controls) {
          controls.isGivenUp = isGivenUp;
          // The click submits the form at once. Later submits are not its own.
          setTimeout(() => (controls.isGivenUp = undefined));
        }
        // Call the original onClick handler if provided
        if (props.onClick) {
          const formKey = () =>
            `${latest.current.store.resets}/${latest.current.formData?.formId}`;
          const clickedIn = formKey();
          const { isValid, values } = await checkValues(
            () => latest.current.store,
            async () => {
              const { store, formData, formContext, validateForm } =
                latest.current;
              // Another value can disable the form.
              if (isSubmitDisabled(formData, store.getState().values))
                return null;
              return validateForm(formContext?.formSchema);
            },
            () => formKey() !== clickedIn || hasLeft()
          );
          if (isValid !== null && !isGivenUp())
            props.onClick(event, values, isValid);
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
    [fieldProps.buttonType, props.onClick, formValues, props.fieldId, controls]
  );

  // A click can wait for the form to load, and `onClick` can be new by then.
  const clickRef = useRef(handleClick);
  clickRef.current = handleClick;

  // Without events there is nothing to call, and a button takes no part in
  // touched and blurred.
  const {
    onChange: _onChange,
    onClick: onCustomClick,
    ...htmlHandlers
  } = props.events ? eventHandlers.htmlHandlers : {};

  const { variant, size, icon, iconPosition, loading } = fieldProps;
  const { iconSize, iconColor, iconBackgroundColor } = fieldProps;
  const iconElement = icon && !loading && (
    <span
      className={
        unstyled
          ? undefined
          : `form-button-icon${iconPosition === "right" ? " form-button-icon-right" : ""}`
      }
      style={{
        fontSize: iconSize,
        color: iconColor,
        backgroundColor: iconBackgroundColor,
      }}
      aria-hidden="true"
    >
      {asNode(icon)}
    </span>
  );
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
      disabled={fieldParams.disabled || loading || blocked || undefined}
      aria-disabled={blocked || fieldParams["aria-disabled"]}
      aria-busy={loading || undefined}
      {...htmlHandlers}
      onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
        // Asked again: a function can answer differently without a new value,
        // and a button from the theme may ignore `disabled`.
        if (isBlocked()) return;
        onCustomClick?.(event as React.MouseEvent<any>);
        const run = () => clickRef.current(event);
        if (fieldProps.buttonType === "submit" && controls?.hold)
          controls.hold("click", run);
        else run();
      }}
    >
      {loading && !unstyled && (
        <span className="form-button-spinner" aria-hidden="true" />
      )}
      {iconPosition !== "right" && iconElement}
      {asNode(props.text as string)}
      {iconPosition === "right" && iconElement}
    </Control>
  );
};

export default React.memo(ButtonField);
