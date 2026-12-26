//Global internal imports
import { buildFieldEventHandlers, FieldFocus, initFieldSetup } from "@/helpers";
import {
  BaseField,
  FieldDynamicOptionsType,
  FieldIdType,
  FormFieldType,
  SupportedTypes,
} from "@/types";
import { fallbackValue } from "@/utils";

//Relative internal import
import { useFormWatch } from "./formStoreHooks";

//External libraries & tools import
import { useMemo, useRef, useState } from "react";

export const useField = <
  T extends FormFieldType,
  E extends HTMLElement = HTMLInputElement,
>(
  fieldProps: T
) => {
  const watcher = useFormWatch();
  const { context } = watcher;
  const { actions, formSchema } = context;

  const [hasBeenFocused, setHasBeenFocused] = useState(false);
  const focus = useRef<FieldFocus>({}).current;

  const fieldId: FieldIdType = fieldProps?.fieldId;
  // Get the current value of the field from form values
  const storedValue: SupportedTypes = watcher.get("values", fieldId);
  const fieldValue =
    storedValue || storedValue === 0
      ? storedValue
      : fallbackValue[fieldProps.type];

  const fieldErrors: string = watcher.get("errors", fieldId);
  const isTouched: boolean = watcher.get("touched", fieldId);

  const eventHandlers = useMemo(
    () =>
      buildFieldEventHandlers<E>(context, fieldProps as BaseField, {
        nullish: false,
        focus,
        onFocused: setHasBeenFocused,
      }),
    [context, fieldProps]
  ); // Build event handlers for the field

  const fieldParams = initFieldSetup(
    fieldProps.type,
    fieldProps,
    isTouched,
    !!fieldErrors
  ); // Initialize field setup based on type and processed props

  //Automatically adds a default and empty className to the field if the field has validation error
  if (fieldErrors) {
    fieldParams.className = `${fieldParams.className ? `${fieldParams.className} ` : ""}field-validation-error`;
  }
  const isDisable = fieldProps.disabled || false; // Determine if the field is disabled

  // values, errors and dynamicOptions cover the whole form: a field that
  // reads one of them re-renders on every change to it, as it always has.
  return {
    fieldId,
    processedProps: fieldProps,
    fieldParams,
    fieldValue,
    get values(): Record<string, SupportedTypes> {
      return watcher.all("values");
    },
    fieldErrors,
    get errors(): Record<string, string> {
      return watcher.all("errors");
    },
    formSchema,
    get dynamicOptions(): FieldDynamicOptionsType {
      return watcher.all("dynamicOptions");
    },
    eventHandlers,
    isDisable,
    observer: actions.observer,
    isTouched: isTouched || false,
    hasBeenFocused,
    hasDefaultStyling: !fieldProps.disableDefaultStyling,
    setValue: actions.setValue,
    validateField: actions.validateField,
  };
};
