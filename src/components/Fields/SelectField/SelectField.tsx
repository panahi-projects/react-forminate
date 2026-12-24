import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { SelectFieldType } from "@/types";
import { asChoices, asNode } from "@/utils";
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

  const normalizedOptions = useMemo(
    () => asChoices(dynamicOptions?.[fieldId] || processedProps.options),
    [dynamicOptions?.[fieldId], processedProps.options]
  );

  // A value that is not offered shows the placeholder: the browser would show
  // the first option instead, which is not what the form holds.
  const isOffered = normalizedOptions.some(
    ({ value }) => String(value) === String(fieldValue)
  );

  const OptionList = useMemo(
    () => (
      <>
        <option value="" disabled>
          {asNode(processedProps.placeholder) || "Select an option"}
        </option>
        {normalizedOptions.map(({ value, label }, index) => (
          <option key={`${value}-${index}`} value={value}>
            {label}
          </option>
        ))}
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
