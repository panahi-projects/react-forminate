import { Control } from "@/components/StyledElements";
import { useFormTheme } from "@/context/FormTheme";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { DynamicFormType } from "@/types";
import React, {
  useCallback,
  useMemo,
  useState,
  useRef,
  useEffect,
} from "react";
import { DynamicFormField } from "../DynamicFormField";
import { useFieldComponents } from "../DynamicFormField/fieldRegistry";
import { extractFieldTypes, scrollToFirstError } from "@/utils/fieldUtils";
import { asStyle } from "@/utils/globalUtils";
import "./FormStyle.css";
import "./SubmitStyle.css";

const DefaultLoadingSpinner = React.memo(() => (
  <div className="form-loading-spinner">
    <div className="spinner" />
  </div>
));

// Inline, so that it also works for forms that do not load the stylesheet.
const SR_ONLY: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};

interface FormContentProps extends DynamicFormType {
  onSubmit?: (values: any, isValid: boolean) => void;
  isLoading?: boolean;
}

/**
 * FormContent component - Renders a dynamic form with fields, loading states, and submission handling
 * Optimized for performance with memoization and reduced re-renders
 */
const FormContent: React.FC<FormContentProps> = React.memo(
  ({ formId, formData, onSubmit, isLoading }) => {
    // Re-render for errors only; values are read when the form submits.
    const watcher = useFormWatch();
    const { unstyled } = useFormTheme();
    const cn = useClassNames();
    const errors = watcher.all("errors");
    const { validateForm } = watcher.context.actions;
    const [isValidating, setIsValidating] = useState(false);
    const formDataRef = useRef(formData);
    const errorsRef = useRef(errors);

    // Update errors ref when errors change
    useEffect(() => {
      errorsRef.current = errors;
    }, [errors]);

    // Use ref to avoid dependency changes in useCallback/useMemo
    formDataRef.current = formData;

    // Memoize form options to prevent unnecessary recalculations
    const {
      submit,
      loading,
      skeleton,
      scrollOnErrorValidation,
      layout,
      disableDefaultStyling,
    } = formData.options || {};
    const SubmitCustomComponent = submit?.component;
    const CustomLoadingComponent = loading?.component;

    // Auto-scroll to first error when errors appear and scrollOnErrorValidation is enabled
    useEffect(() => {
      if (
        scrollOnErrorValidation &&
        errors &&
        Object.keys(errors).length > 0 &&
        isValidating
      ) {
        // Wait for DOM to update with error messages
        setTimeout(() => {
          scrollToFirstError(errors);
        }, 100);
      }
    }, [errors, scrollOnErrorValidation, isValidating]);

    // Every type in the schema, nested and hidden fields included, so a field
    // that appears later renders at once. A form made only of bundled types is
    // ready in its first render; otherwise the submit button waits for the
    // imports while the fields show their skeletons.
    const fieldTypes = useMemo(
      () => extractFieldTypes(formData),
      [formData.fields]
    );
    const allFieldsLoaded = useFieldComponents(fieldTypes);

    // The submit that is still being validated or handled by the app.
    const pendingSubmit = useRef("");

    // Memoized submit handler with stable dependencies
    const handleSubmit = useCallback(
      async (e: React.FormEvent) => {
        e.preventDefault();
        // A second submit is ignored, unless the form was reset or replaced by
        // another one (the next step, say) since the first.
        const submit = `${watcher.store.resets}/${formId ?? formDataRef.current.formId}`;
        if (pendingSubmit.current === submit) return;
        pendingSubmit.current = submit;

        const run = async () => {
          const { values } = watcher.store.getState();
          setIsValidating(true);
          try {
            const isValid = await validateForm(formDataRef.current);
            return onSubmit?.(values, isValid);
          } finally {
            setIsValidating(false);
          }
        };
        try {
          // A rejection of onSubmit goes on to the app's error reporting.
          await run();
        } finally {
          if (pendingSubmit.current === submit) pendingSubmit.current = "";
        }
      },
      [formId, onSubmit, validateForm, watcher]
    );

    // Memoized loading overlay
    const loadingOverlay = useMemo(() => {
      if (
        loading?.visible === false ||
        allFieldsLoaded ||
        (unstyled && !CustomLoadingComponent)
      )
        return null;

      return (
        <div className={unstyled ? undefined : "form-loading-overlay"}>
          {CustomLoadingComponent ? (
            React.isValidElement(CustomLoadingComponent) ? (
              CustomLoadingComponent
            ) : (
              <CustomLoadingComponent />
            )
          ) : (
            <DefaultLoadingSpinner />
          )}
        </div>
      );
    }, [loading?.visible, allFieldsLoaded, CustomLoadingComponent, unstyled]);

    // Memoized submit button
    const submitButton = useMemo(() => {
      if (submit?.visible === false || !allFieldsLoaded) return null;

      return (
        <div className={unstyled ? undefined : "form-submit-container"}>
          {SubmitCustomComponent ?? (
            <div
              className={cn(
                "submitContainer",
                "submit-button-container",
                submit?.containerClassName
              )}
              style={asStyle(submit?.containerStyles)}
            >
              <Control
                control="button"
                styleSlot="submit"
                field={{ disableDefaultStyling }}
                defaultClass="submit-button"
                type="submit"
                className={submit?.className}
                style={asStyle(submit?.styles)}
                disabled={isLoading}
                aria-disabled={isLoading}
              >
                {isLoading ? "Submitting..." : submit?.text || "Submit"}
              </Control>
            </div>
          )}
        </div>
      );
    }, [
      submit,
      allFieldsLoaded,
      isLoading,
      SubmitCustomComponent,
      disableDefaultStyling,
      unstyled,
      cn,
    ]);

    // Memoize fields rendering to prevent unnecessary re-renders
    const renderedFields = useMemo(() => {
      return formData.fields.map((field) => (
        <DynamicFormField
          key={field.fieldId}
          skeleton={skeleton?.component}
          showSkeletonLoading={skeleton?.visible}
          {...field}
        />
      ));
    }, [formData.fields, skeleton]);

    return (
      <form
        onSubmit={handleSubmit}
        noValidate
        role="form"
        aria-busy={isLoading || !allFieldsLoaded}
        aria-live="polite"
        className={cn(
          "form",
          `form-content ${allFieldsLoaded ? "loaded" : ""}`
        )}
      >
        {/* Accessibility announcements */}
        {!allFieldsLoaded && (
          <div role="status" aria-live="polite" style={SR_ONLY}>
            Loading form fields...
          </div>
        )}
        {isLoading && (
          <div role="status" aria-live="assertive" style={SR_ONLY}>
            Form is submitting...
          </div>
        )}

        {loadingOverlay}

        <div
          className={cn("fields")}
          style={
            // Classes could not override an inline layout.
            cn("fields")
              ? undefined
              : {
                  display: layout?.layoutType || "block",
                  columnGap: layout?.layoutConfig?.columnGap || "1rem",
                  rowGap: layout?.layoutConfig?.rowGap || "0rem",
                  gridTemplateColumns:
                    layout?.layoutConfig?.gridTemplateColumns ||
                    "repeat(12, 1fr)",
                  ...asStyle(layout?.layoutConfig),
                }
          }
        >
          {renderedFields}
        </div>

        {submitButton}
      </form>
    );
  }
);

FormContent.displayName = "FormContent";
export default FormContent;
