import { Control } from "@/components/StyledElements";
import { useOptimizedField } from "@/hooks";
import { TextFieldType } from "@/types";
import React from "react";

const InputField: React.FC<TextFieldType> = (props) => {
  const { eventHandlers, value, error, fieldParams } = useOptimizedField(props);

  return (
    <Control
      control="input"
      field={props}
      defaultClass="form-element form-input"
      hasError={!!error}
      {...fieldParams}
      {...eventHandlers.htmlHandlers}
      value={value as string | number}
    />
  );
};

export default React.memo(InputField);
