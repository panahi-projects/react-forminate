import { useClassNames } from "@/hooks/useClassNames";
import {
  ChildrenType,
  FieldDescriptionType,
  FieldStyleType,
  FieldTypeType,
  FormClassNames,
} from "@/types";
import { asNode } from "@/utils";
import React, { ReactNode, memo, useMemo } from "react";
import { useCellPlacement } from "./FieldCell";
import styles from "./FieldWrapper.module.css";
import { FIELDS_WITHOUT_LABEL } from "@/constants";

interface FieldWrapperProps {
  id: string;
  label?: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: ReactNode;
  styles?: React.CSSProperties;
  labelClassName?: string;
  labelStyles?: React.CSSProperties;
  classNames?: FormClassNames;
  type?: FieldTypeType;
  description?: FieldDescriptionType;

  // Accessibility additions
  ariaLabel?: string;
  ariaLabelledby?: string;
  ariaDescribedby?: string;
  ariaInvalid?: boolean | "true" | "false" | "grammar" | "spelling";
  ariaRequired?: boolean | "true" | "false";
  ariaDisabled?: boolean | "true" | "false";
  ariaHidden?: boolean | "true" | "false";
  ariaLive?: "off" | "assertive" | "polite";
  role?: string;

  // Customizable error and description props
  errorClassName?: string;
  errorStyles?: React.CSSProperties;
  descriptionClassName?: string;
  descriptionStyles?: React.CSSProperties;
  errorComponent?: React.ComponentType<{ error: string }>;
  descriptionComponent?: React.ComponentType<{
    description: FieldDescriptionType;
  }>;

  gridColumn?: number | string;
  gridRow?: number | string;
  offsetColumnStart?: number | string;
  offsetColumnEnd?: number | string;
  offsetColumnStartStyles?: FieldStyleType;
  offsetColumnEndStyles?: FieldStyleType;
  offsetStartChildren?: ChildrenType;
  offsetEndChildren?: ChildrenType;

  /** Below the field, e.g. that its options are loading. Its id: `<id>-status` */
  status?: ReactNode;
}

// Shared default, so the memos below do not see a new object on every render.
const NO_STYLES: React.CSSProperties = {};

/**
 * FieldWrapper component - Provides consistent styling, labeling, error handling,
 * and accessibility features for form fields.
 *
 * Optimized with:
 * - Memoized expensive computations
 * - Reduced unnecessary re-renders
 * - Efficient conditional rendering
 * - CSS Modules for scoped styling
 */
const FieldWrapper: React.FC<FieldWrapperProps> = memo(
  ({
    id,
    label,
    required,
    error,
    className = "",
    children,
    styles: inlineStyles = NO_STYLES,
    labelClassName = "",
    labelStyles = NO_STYLES,
    classNames,
    type,
    description,
    errorClassName = "",
    errorStyles = NO_STYLES,
    descriptionClassName = "",
    descriptionStyles = NO_STYLES,
    errorComponent: ErrorComponent,
    descriptionComponent: DescriptionComponent,
    ariaDescribedby,
    ariaLabel,
    ariaDisabled,
    ariaInvalid,
    ariaRequired,
    ariaHidden,
    ariaLive,
    role,
    ariaLabelledby,
    gridColumn: ownGridColumn,
    gridRow: ownGridRow,
    offsetColumnStart,
    offsetColumnEnd,
    offsetColumnStartStyles = NO_STYLES,
    offsetColumnEndStyles = NO_STYLES,
    offsetStartChildren,
    offsetEndChildren,
    status,
  }) => {
    const shouldAddHtmlFor = type !== "radio" && type !== "checkbox";
    const descriptionId = `${id}-description`;
    const errorId = `${id}-error`;
    const cn = useClassNames({ type, classNames });
    const { gridColumn, gridRow } = useCellPlacement({
      gridColumn: ownGridColumn,
      gridRow: ownGridRow,
    });
    const describedBy =
      [
        ariaDescribedby,
        status && `${id}-status`,
        description && descriptionId,
        error && errorId,
      ]
        .filter(Boolean)
        .join(" ") || undefined;

    // Memoize aria props object to prevent unnecessary re-renders of child components
    const ariaProps = useMemo(
      () => ({
        "aria-describedby": describedBy,
        "aria-errormessage": error ? errorId : undefined,
        "aria-invalid": ariaInvalid !== undefined ? ariaInvalid : !!error,
        "aria-required": ariaRequired !== undefined ? ariaRequired : required,
        "aria-disabled": ariaDisabled,
        "aria-label": ariaLabel,
        "aria-hidden": ariaHidden,
        "aria-live": ariaLive,
        "aria-labelledby": ariaLabelledby,
      }),
      [
        describedBy,
        error,
        errorId,
        ariaInvalid,
        ariaRequired,
        required,
        ariaDisabled,
        ariaLabel,
        ariaHidden,
        ariaLive,
        ariaLabelledby,
      ]
    );

    // Memoize error rendering to prevent unnecessary re-renders
    const renderedError = useMemo(() => {
      if (FIELDS_WITHOUT_LABEL.includes(type as string)) return null;

      if (!error) {
        const placeholder = cn("errorPlaceholder", styles.errorPlaceholder);
        return (
          placeholder && <div className={placeholder} aria-hidden="true" />
        );
      }

      if (ErrorComponent) {
        return <ErrorComponent error={error} />;
      }

      return (
        <span
          id={errorId}
          role="alert"
          className={cn("error", styles.errorMessage, errorClassName)}
          style={errorStyles}
        >
          {asNode(error)}
        </span>
      );
    }, [type, error, ErrorComponent, errorId, errorClassName, errorStyles, cn]);

    // Memoize description rendering to prevent unnecessary re-renders
    const renderedDescription = useMemo(() => {
      if (!description) return null;

      if (DescriptionComponent) {
        return <DescriptionComponent description={description} />;
      }

      return (
        <span
          id={descriptionId}
          className={cn(
            "description",
            styles.description,
            descriptionClassName
          )}
          style={descriptionStyles}
        >
          {asNode(description)}
        </span>
      );
    }, [
      description,
      DescriptionComponent,
      descriptionId,
      descriptionClassName,
      descriptionStyles,
      cn,
    ]);

    // Memoize label rendering to prevent unnecessary re-renders
    const renderedLabel = useMemo(() => {
      if (!label || FIELDS_WITHOUT_LABEL.includes(type as string)) return null;

      return (
        <label
          {...(shouldAddHtmlFor ? { htmlFor: id } : {})}
          className={cn("label", styles.label, labelClassName)}
          style={labelStyles}
        >
          <span>{label}</span>
          {required && (
            <span
              className={cn("required", styles.requiredIndicator)}
              aria-hidden="true"
            >
              *
            </span>
          )}
        </label>
      );
    }, [
      label,
      type,
      shouldAddHtmlFor,
      id,
      labelClassName,
      labelStyles,
      required,
      cn,
    ]);

    // Memoize the enhanced child element to prevent unnecessary re-renders
    const enhancedChild = useMemo(() => {
      return React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement, ariaProps)
        : children;
    }, [children, ariaProps]);

    // Determine the appropriate role for the container
    const containerRole = role || (type === "group" ? "group" : undefined);

    return (
      <>
        {offsetColumnStart && (
          <div
            style={{
              gridColumn: `span ${offsetColumnStart || 0}`,
              width: "100%",
              height: "100%",
              ...offsetColumnStartStyles,
            }}
          >
            {offsetStartChildren}
          </div>
        )}
        <div
          className={cn("container", styles.container, className)}
          style={
            {
              gridColumn: gridColumn && `span ${gridColumn}`,
              gridRow: gridRow && `span ${gridRow}`,
              ...inlineStyles,
            } as React.CSSProperties
          }
          role={containerRole}
          data-grid-column={gridColumn}
          data-grid-row={gridRow}
          data-field={type}
          data-invalid={error ? true : undefined}
        >
          {renderedLabel}
          {enhancedChild}
          {status}
          {renderedDescription}
          {renderedError}
        </div>
        {offsetColumnEnd && offsetColumnEnd !== 0 ? (
          <div
            style={{
              gridColumn: `span ${offsetColumnEnd || 0}`,
              width: "100%",
              height: "60px",
              ...offsetColumnEndStyles,
            }}
          >
            {offsetEndChildren}
          </div>
        ) : null}
      </>
    );
  }
);

FieldWrapper.displayName = "FieldWrapper";

export default FieldWrapper;
