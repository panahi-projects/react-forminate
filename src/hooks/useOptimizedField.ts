import { buildFieldEventHandlers, initFieldSetup } from "@/helpers";
import { BaseField, FormContextType, SupportedTypes } from "@/types";
import { fallbackValue } from "@/utils";
import { useMemo, useRef } from "react";
import { useFormWatch } from "./formStoreHooks";

export const useOptimizedField = <
  T extends BaseField,
  E extends HTMLElement = HTMLInputElement,
>(
  fieldProps: T
) => {
  // 1. Subscribe to this field's entries only
  const watcher = useFormWatch();
  const { context } = watcher;
  const { fieldId } = fieldProps;
  const value: SupportedTypes = watcher.get("values", fieldId);
  const fieldError: string = watcher.get("errors", fieldId) || "";
  const touched: boolean = watcher.get("touched", fieldId);
  const blurred: boolean = watcher.get("blurred", fieldId);
  const focused = useRef(false);

  // 2. Derived value
  const fieldValue = value ?? fallbackValue[fieldProps.type];

  // 3. Event handlers read the form when they run, so they stay stable
  const eventHandlers = useMemo(
    () =>
      buildFieldEventHandlers<E>(context, fieldProps, {
        nullish: true,
        focused,
      }),
    [context, fieldProps]
  );

  // 4. Calculate field parameters
  const fieldParams = useMemo(() => {
    const params = initFieldSetup(
      fieldProps.type,
      fieldProps,
      touched,
      !!fieldError
    );

    if (fieldError) {
      params.className = `${params.className || ""} field-validation-error`;
    }

    return params;
  }, [fieldProps, touched, fieldError]);

  // 5. Final memoized return value. formContext covers the whole form, so a
  // field that reads it re-renders on every change, as it always has.
  return useMemo(
    () => ({
      value: fieldValue,
      error: fieldError,
      touched,
      blurred,
      props: fieldProps,
      fieldParams,
      eventHandlers,
      get formContext(): FormContextType {
        const { currentActions, formSchema, formOptions, formContext } =
          watcher.context;
        if (formContext) return formContext;
        const actions = currentActions();
        return {
          values: watcher.all("values"),
          errors: watcher.all("errors"),
          dynamicOptions: watcher.all("dynamicOptions"),
          formSchema,
          observer: actions.observer,
          formOptions,
          touched: watcher.all("touched"),
          blurred: watcher.all("blurred"),
          setTouched: actions.setTouched,
          setBlurred: actions.setBlurred,
          setValue: actions.setValue,
          validateField: actions.validateField,
          validateForm: actions.validateForm,
          shouldShowField: actions.shouldShowField,
          fetchDynamicOptions: actions.fetchDynamicOptions,
          getFieldSchema: actions.getFieldSchema,
          resetForm: actions.resetForm,
        };
      },
    }),
    [
      fieldValue,
      fieldError,
      touched,
      blurred,
      fieldProps,
      fieldParams,
      eventHandlers,
      watcher,
    ]
  );
};
