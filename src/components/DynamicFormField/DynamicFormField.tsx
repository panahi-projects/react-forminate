import { useDynamicField } from "@/hooks";
import { useFormStore } from "@/hooks/formStoreHooks";
import {
  CheckboxFieldType,
  FormFieldType,
  RadioFieldType,
  TFieldDisabled,
  TFieldLabel,
  TFieldRequired,
} from "@/types";
import React, { FC, ReactNode, Suspense, useMemo } from "react";
import { FieldWrapper } from "../FieldWrapper";
import { SkeletonComponent } from "../ui";
import { SkeletonComponentType } from "../ui/SkeletonComponent";
import {
  getFieldComponent,
  isRegisteredField,
  useFieldComponents,
} from "./fieldRegistry";

export { registerField, unregisterField } from "./fieldRegistry";

// Layout-only types: they have no default styling and spread unknown props
// onto DOM elements, so they must not receive disableDefaultStyling.
const STRUCTURAL_FIELD_TYPES: string[] = [
  "group",
  "container",
  "spacer",
  "content",
];

type ExtendedFormField = FormFieldType & {
  showSkeletonLoading?: boolean;
  skeleton?: ReactNode;
};

/**
 * DynamicFormField component that renders form fields based on their type
 * with optimized rendering and lazy loading capabilities
 */
const DynamicFormField: FC<ExtendedFormField> = React.memo(
  ({ showSkeletonLoading = true, skeleton, ...props }) => {
    const { processedProps, fieldErrors, isVisible } = useDynamicField(props);
    // The form-level option is the default; a field's own value wins.
    const formDisableDefaultStyling =
      useFormStore().formOptions?.disableDefaultStyling;
    const fieldComponentProps = useMemo(
      () =>
        formDisableDefaultStyling !== undefined &&
        processedProps.disableDefaultStyling === undefined &&
        !STRUCTURAL_FIELD_TYPES.includes(processedProps.type)
          ? {
              ...processedProps,
              disableDefaultStyling: formDisableDefaultStyling,
            }
          : processedProps,
      [processedProps, formDisableDefaultStyling]
    );
    const componentLoaded = useFieldComponents([props.type]);

    // Built only when shown: while the type loads, or as the Suspense
    // fallback of a registered type.
    const renderSkeleton = () => {
      if (!showSkeletonLoading) return null;

      if (skeleton) return skeleton;

      // Handle special cases for checkbox and radio fields
      if (props.type === "checkbox" || props.type === "radio") {
        const fieldProps = props as RadioFieldType | CheckboxFieldType;
        return (
          <SkeletonComponent
            type={props.type as SkeletonComponentType}
            itemsCount={fieldProps?.options?.length || 1}
            layout={fieldProps?.layout || "column"}
          />
        );
      }

      // Default skeleton for other field types
      return <SkeletonComponent type={props.type as SkeletonComponentType} />;
    };

    const FieldComponent =
      isVisible && componentLoaded ? getFieldComponent(props.type) : undefined;
    // The same element while its props are unchanged, so FieldWrapper's memo
    // holds when this field re-renders for a change that does not reach it.
    const fieldElement = useMemo(
      () => FieldComponent && <FieldComponent {...fieldComponentProps} />,
      [FieldComponent, fieldComponentProps]
    );

    if (!isVisible) return null;
    if (!componentLoaded) return renderSkeleton();
    if (!FieldComponent) return null;

    const field = (
      <FieldWrapper
        id={processedProps.fieldId}
        label={processedProps.label as TFieldLabel}
        required={processedProps.required as TFieldRequired}
        error={fieldErrors}
        className={processedProps.containerClassName}
        styles={processedProps.containerStyles}
        labelClassName={processedProps.labelClassName}
        labelStyles={processedProps.labelStyles}
        type={processedProps.type}
        description={
          // A single checkbox shows it next to the box.
          processedProps.type === "checkbox" &&
          !(processedProps as CheckboxFieldType).options &&
          !processedProps.descriptionComponent
            ? undefined
            : processedProps.description
        }
        classNames={processedProps.classNames}
        ariaDescribedby={processedProps.ariaDescribedby}
        ariaDisabled={
          processedProps.ariaDisabled ||
          (processedProps.disabled as TFieldDisabled)
        }
        ariaLabel={
          processedProps.ariaLabel || (processedProps.label as TFieldLabel)
        }
        errorClassName={processedProps.errorClassName}
        errorStyles={processedProps.errorStyles}
        descriptionClassName={processedProps.descriptionClassName}
        descriptionStyles={processedProps.descriptionStyles}
        errorComponent={processedProps.errorComponent}
        descriptionComponent={processedProps.descriptionComponent}
        gridColumn={processedProps.gridColumn}
        gridRow={processedProps.gridRow}
        offsetColumnStart={processedProps.offsetColumnStart}
        offsetColumnEnd={processedProps.offsetColumnEnd}
        offsetColumnStartStyles={processedProps.offsetColumnStartStyles}
        offsetColumnEndStyles={processedProps.offsetColumnEndStyles}
        offsetStartChildren={processedProps.offsetStartChildren}
        offsetEndChildren={processedProps.offsetEndChildren}
      >
        {fieldElement}
      </FieldWrapper>
    );

    return isRegisteredField(props.type) ? (
      <Suspense fallback={renderSkeleton()}>{field}</Suspense>
    ) : (
      field
    );
  }
  // Every prop is compared: nested fields arrive with their computed props
  // already resolved by the parent, and re-render only when one changes.
);

DynamicFormField.displayName = "DynamicFormField";
export default DynamicFormField;
