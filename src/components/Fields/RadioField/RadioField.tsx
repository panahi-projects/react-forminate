import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { useClassNames } from "@/hooks/useClassNames";
import { useOptionLayout } from "@/hooks/useOptionLayout";
import { RadioFieldType } from "@/types";
import { asChoices, asStyle, pickProps } from "@/utils";
import React from "react";

// What an option may add to its radio button.
const OPTION_ATTRIBUTE = /^(id|title|style|disabled|tabIndex|(data|aria)-.+)$/;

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
      {asChoices(props.options).map((option, index) => {
        const { value, label, ...rest } = option;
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
              {...pickProps(
                rest,
                (key, value) =>
                  OPTION_ATTRIBUTE.test(key) &&
                  (key !== "style" || !!asStyle(value))
              )}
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
