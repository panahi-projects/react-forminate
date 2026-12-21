import { ARRAY_FIELD_TYPES } from "@/constants";
import type { FormStoreContextValue } from "@/context/formStore";
import { BaseField, FieldIdType, SupportedTypes } from "@/types";
import { fallbackValue } from "@/utils";
import React from "react";

export interface EventHandlersResult<T = HTMLElement> {
  htmlHandlers: React.HTMLAttributes<T>; // For standard HTML events
  customHandlers: {
    onUpload?: (files: File[], fieldId: FieldIdType) => void;
    onRemove?: (file: File | string, fieldId: FieldIdType) => void;
    onChangeItems?: (
      items: (string | number | boolean)[],
      fieldId: FieldIdType
    ) => void;
    onAddItems?: (
      items: (string | number | boolean)[],
      fieldId: FieldIdType
    ) => void;
    onRemoveItems?: (
      items: (string | number | boolean)[],
      fieldId: FieldIdType
    ) => void;
    onSearch?: (
      items: (string | number | boolean)[],
      selectedItems: (string | number | boolean)[],
      fieldId: FieldIdType,
      searchText?: string
    ) => void;
  };
}

interface FieldEvents<T = HTMLInputElement> {
  onCustomChange?: (e: React.ChangeEvent<T>, ...args: any[]) => void;
  onCustomClick?: (e: React.MouseEvent<T>, ...args: any[]) => void;
  onCustomBlur?: (e: React.FocusEvent<T>, ...args: any[]) => void;
  onCustomFocus?: (e: React.FocusEvent<T>, ...args: any[]) => void;
  onCustomKeyDown?: (e: React.KeyboardEvent<T>, ...args: any[]) => void;
  onCustomKeyUp?: (e: React.KeyboardEvent<T>, ...args: any[]) => void;
  onCustomMouseDown?: (e: React.MouseEvent<T>, ...args: any[]) => void;
  onCustomMouseEnter?: (e: React.MouseEvent<T>, ...args: any[]) => void;
  onCustomMouseLeave?: (e: React.MouseEvent<T>, ...args: any[]) => void;
  onCustomContextMenu?: (e: React.MouseEvent<T>, ...args: any[]) => void;
  onCustomUpload?: (files: File[], fieldId: string, ...args: any[]) => void;
  onCustomRemove?: (
    file: File | string, // Could be file object or file name/id
    fieldId: string,
    ...args: any[]
  ) => void;
  onCustomChangeItems?: (...args: any[]) => void;
  onCustomAddItems?: (...args: any[]) => void;
  onCustomRemoveItems?: (...args: any[]) => void;
  onCustomSearch?: (
    items: (string | number | boolean)[],
    selectedItems: (string | number | boolean)[],
    fieldId: FieldIdType,
    searchText?: string
  ) => void;
}

export interface FieldEventHandlersOptions {
  // useOptimizedField falls back to the type's empty value with ?? and
  // validates that on blur; useField falls back with || and validates the
  // stored value. Where FormContext is overridden, only the former gives its
  // values to onCustomFocus and onCustomBlur.
  nullish: boolean;
  // Blur validates only after a focus, which these record.
  focused: { current: boolean };
  onFocused?: (focused: boolean) => void;
}

const noop = () => {};

// Handlers read the form state when they run, so they stay the same across
// renders and do not subscribe the field to the whole form.
export const buildFieldEventHandlers = <T = HTMLInputElement>(
  {
    store,
    actions,
    formSchema,
    formOptions,
    formContext,
  }: FormStoreContextValue,
  fieldProps: BaseField,
  { nullish, focused, onFocused }: FieldEventHandlersOptions
): EventHandlersResult<T> => {
  const { fieldId, type } = fieldProps;
  const events = (fieldProps.events || {}) as FieldEvents<T>;

  // An overridden FormContext handles the events; validation, and touched on
  // blur, go through the actions.
  const form = formContext ?? actions;
  const formState = () => formContext ?? store.getState();
  const focusValues = () => (nullish ? formState() : store.getState()).values;

  const storedValue = () => store.getState().values[fieldId];
  const shownValue = () => {
    const value = storedValue();
    return nullish
      ? (value ?? fallbackValue[type])
      : value || fallbackValue[type];
  };

  const handleCustomEvent = (
    handler: ((...args: any[]) => void) | undefined,
    event: unknown,
    newValue?: unknown
  ) => {
    if (!handler) return;
    const { values, errors } = formState();
    handler(
      event,
      fieldId,
      { ...values, [fieldId]: newValue ?? values[fieldId] },
      form.getFieldSchema(fieldId),
      formContext?.formSchema ?? formSchema,
      errors
    );
  };

  const handleFocus = (e: React.FocusEvent<T>) => {
    form.setTouched(fieldId, true);
    focused.current = true;
    onFocused?.(true);
    events.onCustomFocus?.(e, fieldId, focusValues(), fieldProps, formSchema);
  };

  const handleBlur = (e: React.FocusEvent<T>) => {
    form.setBlurred(fieldId, true);
    actions.setTouched(fieldId, true);
    if (focused.current && formOptions?.validateFieldsOnBlur !== false) {
      actions.validateField(
        fieldId,
        (nullish ? shownValue() : storedValue()) as SupportedTypes
      );
    }
    events.onCustomBlur?.(e, fieldId, focusValues(), fieldProps, formSchema);
  };

  const handleChange = (e: React.ChangeEvent<T>) => {
    const target = e.target as unknown as HTMLInputElement;
    const newValue = type === "number" ? +target.value : target.value;
    let newFieldValue: SupportedTypes = newValue;

    if (ARRAY_FIELD_TYPES.includes(type as string)) {
      const currentValue = (shownValue() || []) as unknown[];
      newFieldValue = (
        target.checked
          ? [...currentValue, newValue]
          : currentValue.filter((item) => item !== newValue)
      ) as SupportedTypes;
    }

    // Always update value
    form.setValue(fieldId, newFieldValue);

    handleCustomEvent(events.onCustomChange, e, newFieldValue);
  };

  const handleUpload = (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    events.onCustomUpload?.(fileArray, fieldId);
    form.setValue(fieldId, fileArray);
  };

  const handleRemove = (file: File | string) => {
    events.onCustomRemove?.(file, fieldId);
    // Update form value logic would need current value
  };

  const handleSearch = (
    items?: (string | number | boolean)[],
    selectedItems?: (string | number | boolean)[],
    searchTerm?: string | null
  ) => {
    events.onCustomSearch?.(
      items || [],
      selectedItems || [],
      fieldId,
      searchTerm || ""
    );
  };

  // Most fields have none of these handlers, so they share one no-op.
  const wrapHandler = (handler: ((...args: any[]) => void) | undefined) =>
    handler ? (e: any) => handleCustomEvent(handler, e, shownValue()) : noop;

  return {
    htmlHandlers: {
      onChange: handleChange,
      onClick: wrapHandler(events.onCustomClick),
      onBlur: handleBlur,
      onFocus: handleFocus,
      onKeyDown: wrapHandler(events.onCustomKeyDown),
      onKeyUp: wrapHandler(events.onCustomKeyUp),
      onMouseDown: wrapHandler(events.onCustomMouseDown),
      onMouseEnter: wrapHandler(events.onCustomMouseEnter),
      onMouseLeave: wrapHandler(events.onCustomMouseLeave),
      onContextMenu: wrapHandler(events.onCustomContextMenu),
    },
    customHandlers: {
      onUpload: events.onCustomUpload ? handleUpload : undefined,
      onRemove: events.onCustomRemove ? handleRemove : undefined,
      onAddItems: wrapHandler(events.onCustomAddItems),
      onRemoveItems: wrapHandler(events.onCustomRemoveItems),
      onChangeItems: wrapHandler(events.onCustomChangeItems),
      onSearch: events.onCustomSearch ? handleSearch : undefined,
    },
  };
};
