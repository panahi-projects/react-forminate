import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { DateFieldType } from "@/types";
import React from "react";

const DatePickerField: React.FC<DateFieldType> = (props) => {
  const { eventHandlers, fieldParams, fieldValue, fieldErrors } =
    useField(props);

  return (
    <Control
      control="input"
      field={props}
      defaultClass="form-element form-input"
      hasError={!!fieldErrors}
      {...fieldParams}
      {...eventHandlers.htmlHandlers}
      value={(fieldValue as string) ?? ""}
    />
  );
};

export default React.memo(DatePickerField);
