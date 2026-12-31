import { useFormWatch, useProcessedField } from "@/hooks/formStoreHooks";
import {
  FieldStatusModule,
  loadEventActions,
  loadOptionsStatus,
  useFieldStatus,
} from "@/hooks/useFieldStatus";
import {
  BaseField,
  CheckboxFieldType,
  FormFieldType,
  TFieldDisabled,
  TFieldLabel,
  TFieldRequired,
  OptionsType,
  dynamicOptionsType,
} from "@/types";
import { asNode, asStyle, isChoiceField, pickProps, warnOnce } from "@/utils";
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

// A style that is no object would take the whole form down.
const withValidStyles = <T extends object>(field: T): T => {
  const invalid = Object.entries(field).filter(
    ([name, value]) =>
      /(^style|[sS]tyles)$/.test(name) &&
      value !== undefined &&
      asStyle(value) === undefined
  );
  if (!invalid.length) return field;
  invalid.forEach(([name, value]) => {
    // e.g. `condition && { ... }` is meant to be nothing.
    if (value)
      warnOnce(
        `"${name}" of the field "${(field as FormFieldType).fieldId}" is no object of CSS properties and is ignored.`
      );
  });
  return pickProps(
    field,
    (name) => !invalid.some(([other]) => other === name)
  ) as T;
};

// Anything but a function describes what the event does.
// The library's own fields whose choices can come from a server.
type FieldWithOptions = BaseField & {
  options?: OptionsType[];
  dynamicOptions?: dynamicOptionsType;
};

type ExtendedFormField = FormFieldType & {
  showSkeletonLoading?: boolean;
  skeleton?: ReactNode;
};

/**
 * DynamicFormField component that renders form fields based on their type
 * with optimized rendering and lazy loading capabilities
 */
const DynamicFormField: FC<ExtendedFormField> = React.memo(
  ({ showSkeletonLoading, skeleton, ...props }) => {
    const watcher = useFormWatch();
    const fieldErrors: string = watcher.get("errors", props.fieldId) || "";
    const { processedProps: processed, isVisible } = useProcessedField(
      watcher,
      props
    );
    // A registered type gets what is loaded from useField().dynamicOptions.
    const hasOptions = !isRegisteredField(props.type) && isChoiceField(props);
    const loadedOptions: OptionsType[] | undefined = hasOptions
      ? watcher.get("dynamicOptions", props.fieldId)
      : undefined;
    const allProps = useMemo(() => {
      const field = processed as FieldWithOptions;
      const { options, dynamicOptions } = field;
      return hasOptions && (loadedOptions || (dynamicOptions && !options))
        ? { ...field, options: loadedOptions ?? [] }
        : field;
    }, [processed, hasOptions, loadedOptions]);
    const processedProps = useMemo(() => withValidStyles(allProps), [allProps]);
    // Form-level options are the default; a field's own value wins.
    const { disableDefaultStyling: formDisableDefaultStyling, skeleton: form } =
      watcher.context.formOptions ?? {};
    const parentDisabled = useContext(ParentDisabledContext);
    const disabled = parentDisabled || (processedProps.disabled as boolean);
    const fieldComponentProps = useMemo(() => {
      // A registered type may use such a property its own way.
      const own = isRegisteredField(props.type) ? allProps : processedProps;
      const added: Partial<FormFieldType> = {};
      if (
        formDisableDefaultStyling !== undefined &&
        processedProps.disableDefaultStyling === undefined &&
        !STRUCTURAL_FIELD_TYPES.includes(processedProps.type)
      )
        added.disableDefaultStyling = formDisableDefaultStyling;
      if (disabled !== processedProps.disabled) added.disabled = disabled;
      const { events } = processedProps as { events?: Record<string, unknown> };
      for (const name in events) {
        const actions = events[name];
        // Anything but a function describes what the event does.
        if (actions && typeof actions !== "function")
          added.events = {
            ...(added.events ?? events),
            [name]: (event: unknown) =>
              loadEventActions()
                .then((module) => {
                  setStatus(module);
                  return module.runActions(
                    watcher.context,
                    props.fieldId,
                    name,
                    actions,
                    event
                  );
                })
                .catch((error) => {
                  console.error("react-forminate:", error);
                  // A failed request too. The form announces it.
                  setStatus({
                    default: () => "The request failed. Please try again.",
                  });
                }),
          };
      }
      return Object.keys(added).length ? { ...own, ...added } : own;
    }, [allProps, processedProps, formDisableDefaultStyling, disabled]);
    // The one of the actions shows the state of the options as well.
    const [status, setStatus] = useFieldStatus<FieldStatusModule>(
      fieldComponentProps.events !== allProps.events
        ? loadEventActions
        : hasOptions && !!allProps.dynamicOptions && loadOptionsStatus
    );
    const Status = status?.default;
    const componentLoaded = useFieldComponents([props.type]);

    // Built only when shown: while the type loads, or as the Suspense
    // fallback of a registered type.
    const renderSkeletonContent = () => {
      if (!(showSkeletonLoading ?? form?.visible ?? true)) return null;

      const custom = skeleton ?? form?.component;
      if (custom) return custom;

      const { options, layout } = props as CheckboxFieldType;
      const isGrid = props.type === "gridview";
      return (
        <SkeletonComponent
          type={(isGrid ? "grid" : props.type) as SkeletonComponentType}
          // How many options, or about a row of a grid.
          itemsCount={options?.length || (isGrid ? 4 : 1)}
          layout={layout || "column"}
        />
      );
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
        status={Status && <Status field={processedProps} />}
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
