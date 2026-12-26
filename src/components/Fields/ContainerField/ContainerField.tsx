import { DynamicFormField } from "@/components/DynamicFormField";
import { safeElement } from "../safeElement";
import { componentProps, elementProps } from "../withoutSchemaProps";
import { ContainerFieldType, FieldAsHTMLContainerTagType } from "@/types";
import { asList, asNode, asStyle } from "@/utils";
import React, { createElement } from "react";

interface ContainerFieldProps extends Omit<ContainerFieldType, "as"> {
  as: FieldAsHTMLContainerTagType | React.ComponentType<any>;
}

const ContainerField: React.FC<ContainerFieldProps> = ({
  as,
  fieldId: id,
  columns = 1,
  gap = 16,
  fields,
  containerStyles,
  containerClassName,
  styles,
  className,
  itemsStyles,
  itemsClassName,
  children,
  header,
  footer,
  itemsParentAttributes,
  classNames: _classNames,
  ...rest
}) => {
  const Component = safeElement(as, true);
  const getMergedGridItemStyle = (
    colSpan?: number,
    baseStyle?: React.CSSProperties,
    extraStyle?: React.CSSProperties
  ): React.CSSProperties => ({
    ...baseStyle,
    ...asStyle(extraStyle),
    ...(colSpan && {
      gridColumn: `span ${colSpan} / span ${colSpan}`,
    }),
  });

  // Determine if Component is a string (HTML tag) or React component
  const isHtmlTag = typeof Component === "string";

  return (
    <div style={containerStyles} className={containerClassName}>
      {asNode(header)}
      {isHtmlTag ? (
        // Render as HTML tag
        createElement(
          Component,
          {
            className,
            style: {
              display: "grid",
              gridTemplateColumns: `repeat(${columns}, 1fr)`,
              gap: gap,
              ...styles,
            },
            ...elementProps(rest),
          },
          <>
            {asList(fields).map((field) => {
              const {
                colSpan,
                style: customStyle,
                ...restAttrs
              } = itemsParentAttributes?.[field.fieldId] || {};

              return (
                <div
                  key={field.fieldId}
                  className={itemsClassName}
                  style={getMergedGridItemStyle(
                    colSpan,
                    itemsStyles,
                    customStyle
                  )}
                  {...elementProps(restAttrs)}
                >
                  <DynamicFormField {...field} />
                </div>
              );
            })}
            {asNode(children)}
          </>
        )
      ) : (
        // Render as React component
        <Component
          className={className}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, 1fr)`,
            gap: gap,
            ...styles,
          }}
          {...componentProps(rest)}
        >
          {asList(fields).map((field) => {
            const {
              colSpan,
              style: customStyle,
              ...restAttrs
            } = itemsParentAttributes?.[field.fieldId] || {};

            return (
              <div
                key={field.fieldId}
                className={itemsClassName}
                style={getMergedGridItemStyle(
                  colSpan,
                  itemsStyles,
                  customStyle
                )}
                {...elementProps(restAttrs)}
              >
                <DynamicFormField {...field} />
              </div>
            );
          })}
          {asNode(children)}
        </Component>
      )}
      {asNode(footer)}
    </div>
  );
};

export default React.memo(ContainerField);
