import { Control } from "@/components/StyledElements";
import { useField } from "@/hooks";
import { useClassNames } from "@/hooks/useClassNames";
import { useOptionLayout } from "@/hooks/useOptionLayout";
import { CheckboxFieldType } from "@/types";
import React from "react";

/**
 * CheckboxField component - Renders either a single checkbox or a group of checkboxes
 */
const CheckboxField: React.FC<CheckboxFieldType> = (props) => {
  const {
    eventHandlers,
    fieldParams,
    fieldValue,
    fieldId,
    isTouched,
    setValue,
  } = useField(props);
  const cn = useClassNames(props);
  const inline = useOptionLayout(props, props.layout || "column");
  const { options, description } = props;
  const checkedValue = props.singlePositiveAnswerValue || "true";
  const uncheckedValue = props.singleNegativeAnswerValue ?? "";

  const renderOption = (
    id: string,
    inputProps: Record<string, unknown>,
    label?: React.ReactNode
  ) => (
    <label
      key={id}
      htmlFor={id}
      className={cn("option", false, props.itemsClassName)}
      style={{ ...inline.option, ...props.itemsStyles }}
    >
      <Control
        control="checkbox"
        styleSlot="optionInput"
        field={props}
        {...fieldParams}
        {...eventHandlers.htmlHandlers}
        type="checkbox"
        id={id}
        {...inputProps}
      />
      {label !== undefined && (
        <span className={cn("optionLabel")}>{label}</span>
      )}
    </label>
  );

  return (
    <div
      {...(options && {
        id: fieldId,
        role: "group",
        "aria-label": fieldParams["aria-label"],
      })}
      data-testid={fieldParams["data-testid"]}
      data-touched={isTouched}
      className={cn("options")}
      style={{ ...inline.options, ...props.containerStyles }}
    >
      {options
        ? options.map((option) => {
            const { value, label } =
              typeof option === "string"
                ? { value: option, label: option }
                : option;
            return renderOption(
              `${fieldId}-item-${value}`,
              {
                value,
                checked:
                  Array.isArray(fieldValue) &&
                  (fieldValue as unknown[]).includes(value),
                "aria-label": undefined,
              },
              label
            );
          })
        : renderOption(
            fieldId,
            {
              checked: fieldValue === checkedValue || fieldValue === "true",
              onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                setValue(
                  fieldId,
                  e.target.checked ? checkedValue : uncheckedValue
                ),
            },
            description || undefined
          )}
    </div>
  );
};

export default React.memo(CheckboxField);
