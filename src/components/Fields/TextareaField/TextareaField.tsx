import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { TextareaFieldType } from "@/types";
import React from "react";

const TextareaField: React.FC<TextareaFieldType> = (props) => {
  const { eventHandlers, fieldParams, fieldValue, fieldErrors } = useField<
    TextareaFieldType,
    HTMLTextAreaElement
  >(props);

  return (
    <Control
      control="textarea"
      field={props}
      defaultClass="form-element form-textarea"
      hasError={!!fieldErrors}
      {...fieldParams}
      {...eventHandlers.htmlHandlers}
      value={(fieldValue as string) ?? ""}
    />
  );
};

export default React.memo(TextareaField);
