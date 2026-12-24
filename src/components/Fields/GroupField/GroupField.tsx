import { DynamicFormField } from "@/components/DynamicFormField";
import { safeElement } from "../safeElement";
import { elementProps, withoutSchemaProps } from "../withoutSchemaProps";
import { useClassNames } from "@/hooks/useClassNames";
import { GroupFieldType, TFieldLabel } from "@/types";
import { asNode } from "@/utils";
import React from "react";

const GroupField: React.FC<GroupFieldType> = ({
  fieldId: id,
  as,
  label,
  fields,
  className = "",
  styles = {},
  legendClassName = "",
  legendStyles = {},
  classNames,
  ...rest
}) => {
  const Component = safeElement(as, true, "fieldset");
  const cn = useClassNames({ type: "group", classNames });
  return (
    <Component
      id={id}
      data-testid="group-field"
      className={cn("group", false, className)}
      style={styles}
      // A fieldset disables its controls; no other element has the attribute.
      {...(Component === "fieldset" && typeof rest.disabled === "boolean"
        ? { disabled: rest.disabled }
        : {})}
      {...(typeof Component === "string" ? elementProps : withoutSchemaProps)(
        rest
      )}
    >
      {Component === "fieldset" && (
        <legend
          className={cn("legend", false, legendClassName)}
          style={legendStyles}
        >
          {asNode(label as TFieldLabel)}
        </legend>
      )}

      {fields &&
        fields.map((field) => (
          <DynamicFormField key={field.fieldId} {...field} />
        ))}
    </Component>
  );
};

export default React.memo(GroupField);
