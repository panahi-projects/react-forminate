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
import { asNode } from "@/utils";
import React, {
  createContext,
  FC,
  ReactNode,
  Suspense,
  useContext,
  useMemo,
} from "react";
import { FieldWrapper } from "../FieldWrapper";
import { FieldCell } from "../FieldWrapper/FieldCell";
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

// Whether a group or container around the field is disabled.
const ParentDisabledContext = createContext(false);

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
    const parentDisabled = useContext(ParentDisabledContext);
    const disabled = parentDisabled || (processedProps.disabled as boolean);
    const fieldComponentProps = useMemo(() => {
      const added: Partial<FormFieldType> = {};
      if (
        formDisableDefaultStyling !== undefined &&
        processedProps.disableDefaultStyling === undefined &&
        !STRUCTURAL_FIELD_TYPES.includes(processedProps.type)
      )
        added.disableDefaultStyling = formDisableDefaultStyling;
      if (disabled !== processedProps.disabled) added.disabled = disabled;
      return Object.keys(added).length
        ? { ...processedProps, ...added }
        : processedProps;
    }, [processedProps, formDisableDefaultStyling, disabled]);
    const componentLoaded = useFieldComponents([props.type]);

    // Built only when shown: while the type loads, or as the Suspense
    // fallback of a registered type.
    const renderSkeletonContent = () => {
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

    const renderSkeleton = () => {
      const content = renderSkeletonContent();
      return content && <FieldCell field={processedProps}>{content}</FieldCell>;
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
    if (!FieldComponent) {
      console.warn(`react-forminate: unknown field type "${props.type}"`);
      return null;
    }

    // Either spelling, "ariaLive" or "aria-live"; the field's own value wins.
    const aria = (name: string) =>
      (processedProps as Record<string, any>)[`aria${name}`] ??
      (processedProps as Record<string, any>)[`aria-${name.toLowerCase()}`];

    const label = asNode(processedProps.label) as TFieldLabel;
    const field = (
      <FieldWrapper
        id={processedProps.fieldId}
        label={label}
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
        ariaDescribedby={aria("Describedby")}
        ariaDisabled={aria("Disabled") || (disabled as TFieldDisabled)}
        ariaLabel={aria("Label") || label}
        ariaLabelledby={aria("Labelledby")}
        ariaInvalid={aria("Invalid")}
        ariaRequired={aria("Required")}
        ariaHidden={aria("Hidden")}
        ariaLive={aria("Live")}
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

    const element = isRegisteredField(props.type) ? (
      <Suspense fallback={renderSkeleton()}>{field}</Suspense>
    ) : (
      field
    );
    return processedProps.fields ? (
      <ParentDisabledContext.Provider value={!!disabled}>
        {element}
      </ParentDisabledContext.Provider>
    ) : (
      element
    );
  }
  // Every prop is compared: nested fields arrive with their computed props
  // already resolved by the parent, and re-render only when one changes.
);

DynamicFormField.displayName = "DynamicFormField";
export default DynamicFormField;
