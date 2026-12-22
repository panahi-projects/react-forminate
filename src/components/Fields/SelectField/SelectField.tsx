import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { OptionsType, SelectFieldType } from "@/types";
import React, { useMemo } from "react";

const SelectField: React.FC<SelectFieldType> = (props) => {
  const {
    eventHandlers,
    processedProps,
    fieldParams,
    fieldValue,
    fieldId,
    dynamicOptions,
    fieldErrors,
  } = useField<SelectFieldType, HTMLSelectElement>(props);

  const normalizedOptions = useMemo(() => {
    const rawOptions =
      dynamicOptions?.[fieldId] || processedProps.options || [];
    if (typeof rawOptions[0] === "string") {
      return (rawOptions as string[]).map((opt) => ({
        label: opt,
        value: opt,
      }));
    }
    return rawOptions as OptionsType[];
  }, [dynamicOptions?.[fieldId], processedProps.options]);

  // A value that is not offered shows the placeholder: the browser would show
  // the first option instead, which is not what the form holds.
  const isOffered = normalizedOptions.some(
    (option) =>
      String(typeof option === "string" ? option : option.value) ===
      String(fieldValue)
  );

  const OptionList = useMemo(
    () => (
      <>
        <option value="" disabled>
          {processedProps.placeholder || "Select an option"}
        </option>
        {normalizedOptions.map((option, index) => {
          const value = typeof option === "string" ? option : option.value;
          const label = typeof option === "string" ? option : option.label;
          return (
            <option key={`${value}-${index}`} value={value}>
              {label}
            </option>
          );
        })}
      </>
    ),
    [normalizedOptions, processedProps.placeholder]
  );

  return (
    <Control
      control="select"
      field={processedProps}
      defaultClass="form-element form-select"
      hasError={!!fieldErrors}
      {...fieldParams}
      {...eventHandlers.htmlHandlers}
      value={isOffered ? (fieldValue as string | number) : ""}
      className={processedProps.className}
    >
      {OptionList}
    </Control>
  );
};

export default React.memo(SelectField);
