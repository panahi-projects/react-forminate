import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { useClassNames } from "@/hooks/useClassNames";
import { useOptionLayout } from "@/hooks/useOptionLayout";
import { RadioFieldType } from "@/types";
import React from "react";

const RadioField: React.FC<RadioFieldType> = (props) => {
  const {
    eventHandlers,
    fieldId,
    fieldParams,
    fieldValue,
    isTouched,
    hasDefaultStyling,
    fieldErrors,
  } = useField(props);
  const cn = useClassNames(props);
  const layout = props.layout || "inline";
  const inline = useOptionLayout(props, layout);
  const { "aria-label": ariaLabel, ...inputParams } = fieldParams;

  return (
    <div
      id={fieldId}
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid={fieldParams["data-testid"]}
      data-touched={isTouched}
      className={cn(
        "options",
        `radio-container radio-container-${layout === "inline" ? layout : "column"}`
      )}
      style={{
        ...(!hasDefaultStyling && inline.options),
        ...props.containerStyles,
      }}
    >
      {props.options?.map((option, index) => {
        const { value, label, ...rest } =
          typeof option === "string"
            ? { value: option, label: option }
            : option;
        return (
          <label
            key={`${value}-${index}`}
            className={cn("option", "radio-label", props.itemsClassName)}
            style={{
              ...(!hasDefaultStyling && inline.option),
              ...props.itemsStyles,
            }}
          >
            <Control
              control="radio"
              styleSlot="optionInput"
              field={props}
              defaultClass="radio-input"
              {...inputParams}
              {...eventHandlers.htmlHandlers}
              id={`${fieldId}-item-${value}`}
              name={fieldParams.name ?? fieldId}
              {...rest}
              type="radio"
              value={value}
              checked={String(fieldValue) === String(value)}
              className={
                hasDefaultStyling
                  ? fieldParams.className
                  : fieldErrors && "error"
              }
            />
            <span
              className={cn(
                "optionLabel",
                "radio-label-text",
                props.innerItemsClassName
              )}
              style={props.innerItemsStyles}
            >
              {label}
            </span>
          </label>
        );
      })}
    </div>
  );
};

export default React.memo(RadioField);
