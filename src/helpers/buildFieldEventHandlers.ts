import { ARRAY_FIELD_TYPES } from "@/constants";
import type { FormStoreContextValue } from "@/context/formStore";
import {
  BaseField,
  CheckboxFieldType,
  FieldIdType,
  SupportedTypes,
} from "@/types";
import { fallbackValue } from "@/utils";
import { createCustomEvent } from "@/utils/events";
import React from "react";
import { followOptionGroup, OptionGroup } from "./optionGroup";

export interface EventHandlersResult<T = HTMLElement> {
  htmlHandlers: React.HTMLAttributes<T>; // For standard HTML events
  customHandlers: {
    /** Calls onCustomChange, for a field that stored its value itself. */
    onValueChange: (value: SupportedTypes) => void;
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

export type FieldFocus = {
  // Blur validates only after a focus.
  hasFocused?: boolean;
  // The radio or checkbox group that the user is in, and how to leave it.
  group?: OptionGroup;
  leave?: () => void;
};

export interface FieldEventHandlersOptions {
  // useOptimizedField falls back to the type's empty value with ?? and
  // validates that on blur; useField falls back with || and validates the
  // stored value. Where FormContext is overridden, only the former gives its
  // values to onCustomFocus and onCustomBlur.
  nullish: boolean;
  focus: FieldFocus; // kept for the life of the field
  onFocused?: (focused: boolean) => void;
}

const noop = () => {};

/** What a single checkbox stores when it is ticked, and when it is not. */
export const singleCheckboxValues = (field: BaseField) => {
  const { singlePositiveAnswerValue, singleNegativeAnswerValue } =
    field as CheckboxFieldType;
  return {
    checkedValue: singlePositiveAnswerValue || "true",
    uncheckedValue: singleNegativeAnswerValue ?? "",
  };
};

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
  { nullish, focus, onFocused }: FieldEventHandlersOptions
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
      : value || value === 0
        ? value
        : fallbackValue[type];
  };

  // An input holds text; the schema's option can be a number.
  const chosenOption = (text: string): SupportedTypes => {
    const { options } = fieldProps as { options?: unknown };
    if (Array.isArray(options))
      for (const option of options) {
        const value = option?.value ?? option;
        if (String(value) === text) return value;
      }
    return text;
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

  const enterGroup = (e: React.SyntheticEvent<T>) => {
    if (focus.group) return;
    const { parentElement } = (e?.currentTarget ?? {}) as Partial<Element>;
    const group = parentElement?.closest('[role$="group"]');
    if (group?.id !== fieldId) return; // not one of several options
    focus.hasFocused = true;
    // The latest handlers count when the group is left.
    focus.group = followOptionGroup(group, () => focus.leave!());
  };

  const leave = (focus.leave = () => {
    focus.group?.stop();
    focus.group = undefined;
    form.setBlurred(fieldId, true);
    actions.setTouched(fieldId, true);
    if (focus.hasFocused && formOptions?.validateFieldsOnBlur !== false) {
      actions.validateField(
        fieldId,
        (nullish ? shownValue() : storedValue()) as SupportedTypes
      );
    }
  });

  const handleFocus = (e: React.FocusEvent<T>) => {
    form.setTouched(fieldId, true);
    focus.hasFocused = true;
    enterGroup(e);
    onFocused?.(true);
    events.onCustomFocus?.(e, fieldId, focusValues(), fieldProps, formSchema);
  };

  const handleBlur = (e: React.FocusEvent<T>) => {
    if (!focus.group?.keeps(e?.relatedTarget)) leave();
    events.onCustomBlur?.(e, fieldId, focusValues(), fieldProps, formSchema);
  };

  const handleChange = (e: React.ChangeEvent<T>) => {
    enterGroup(e); // in Safari a click gives no focus
    const target = e.target as unknown as HTMLInputElement;
    let newFieldValue: SupportedTypes = target.value;

    if (type === "number") {
      if (target.value !== "") newFieldValue = +target.value;
    } else if (type === "radio") {
      newFieldValue = chosenOption(target.value);
    } else if (
      type === "checkbox" &&
      !("options" in fieldProps && fieldProps.options)
    ) {
      const { checkedValue, uncheckedValue } = singleCheckboxValues(fieldProps);
      newFieldValue = target.checked ? checkedValue : uncheckedValue;
    } else if (ARRAY_FIELD_TYPES.includes(type as string)) {
      const currentValue = (shownValue() || []) as unknown[];
      const others = currentValue.filter(
        (item) => String(item) !== target.value
      );
      newFieldValue = (
        target.checked ? [...others, chosenOption(target.value)] : others
      ) as SupportedTypes;
    }

    // Always update value
    form.setValue(fieldId, newFieldValue);

    handleCustomEvent(events.onCustomChange, e, newFieldValue);
  };

  const handleValueChange = (value: SupportedTypes) => {
    handleCustomEvent(
      events.onCustomChange,
      createCustomEvent(value, fieldId),
      value
    );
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
    _fieldId?: FieldIdType,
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
      onValueChange: handleValueChange,
      onUpload: events.onCustomUpload ? handleUpload : undefined,
      onRemove: events.onCustomRemove ? handleRemove : undefined,
      onAddItems: wrapHandler(events.onCustomAddItems),
      onRemoveItems: wrapHandler(events.onCustomRemoveItems),
      onChangeItems: wrapHandler(events.onCustomChangeItems),
      onSearch: events.onCustomSearch ? handleSearch : undefined,
    },
  };
};
