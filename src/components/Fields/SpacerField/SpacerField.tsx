import { SpacerFieldType } from "@/types";
import { getValidJSXProps } from "@/utils";
import React from "react";

// Schema props that happen to share a name with a DOM attribute.
const SPACER_EXCLUDED_PROPS = ["type", "required", "disabled"];

const SpacerField: React.FC<SpacerFieldType> = ({
  as: Component = "div",
  fieldId,
  width = "100%",
  height = 16,
  className = "",
  styles = {},
  children,
  ...rest
}) => {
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
      {...getValidJSXProps(Component, rest, SPACER_EXCLUDED_PROPS)}
    >
      {children}
    </Component>
  );
};

export default React.memo(SpacerField);
