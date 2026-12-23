import { SpacerFieldType } from "@/types";
import { asNode } from "@/utils";
import React from "react";
import { safeElement } from "../safeElement";
import { elementProps } from "../withoutSchemaProps";

const SpacerField: React.FC<SpacerFieldType> = ({
  as,
  fieldId,
  width = "100%",
  height = 16,
  className = "",
  styles = {},
  children,
  ...rest
}) => {
  const content = asNode(children);
  const Component = safeElement(as, content != null);
  return (
    <Component
      data-testid="spacer-field"
      id={fieldId}
      className={className}
      style={{
        width,
        height,
        ...styles,
      }}
      {...elementProps(rest)}
    >
      {content}
    </Component>
  );
};

export default React.memo(SpacerField);
