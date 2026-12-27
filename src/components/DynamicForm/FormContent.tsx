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
import SubmitButton, {
  FormDataContext,
  isSubmitDisabled,
  StepControls,
  StepsContext,
} from "./SubmitButton";
import { extractFieldTypes, scrollToFirstError } from "@/utils/fieldUtils";
import { asNode, asStyle } from "@/utils/globalUtils";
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
    const { submit, loading, skeleton, scrollOnErrorValidation, layout } =
      formData.options || {};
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

    // Filled in by a field with steps, which also shows the submit button.
    const controls = useRef<StepControls>({}).current;
    const [isClaimed, claim] = useState(false);

    // The submit that is still being validated or handled by the app.
    const pendingSubmit = useRef("");
    // The one whose promise the submit button shows as pending.
    const [shownSubmit, setShownSubmit] = useState("");
    const submitKey = () =>
      `${watcher.store.resets}/${formId ?? formDataRef.current.formId}`;

    // Memoized submit handler with stable dependencies
    const handleSubmit = useCallback(
      async (e: React.FormEvent) => {
        e.preventDefault();
        // A second submit is ignored, unless the form was reset or replaced by
        // another one (the next step, say) since the first.
        const submit = submitKey();
        const { getState, pending } = watcher.store;
        const { next } = controls;
        const isDisabled = () =>
          !controls.next &&
          isSubmitDisabled(formDataRef.current, getState().values);
        if (pendingSubmit.current === submit || isDisabled()) return;
        pendingSubmit.current = submit;

        const run = async () => {
          if (pending?.size) {
            // One update can cause another: a dropped choice is a change too.
            while (pending.size) await pending.values().next().value!();
            // The form may have been reset or disabled by now.
            if (submitKey() !== submit || isDisabled()) return;
          }
          // A "Next" must not submit, even if there is no further step by now.
          if (next || controls.next) return controls.next?.();
          const { values } = getState();
          setIsValidating(true);
          try {
            const isValid = await validateForm(formDataRef.current);
            if (!isValid) controls.reveal?.();
            const result: any = onSubmit?.(values, isValid);
            if (
              formDataRef.current.options?.submit?.loadingText &&
              typeof result?.then === "function"
            )
              setShownSubmit(submit);
            return result;
          } finally {
            setIsValidating(false);
          }
        };
        try {
          // A rejection of onSubmit goes on to the app's error reporting.
          await run();
        } finally {
          if (pendingSubmit.current === submit) pendingSubmit.current = "";
          setShownSubmit((shown) => (shown === submit ? "" : shown));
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

    const submitButton = submit?.visible !== false && allFieldsLoaded && (
      <SubmitButton
        formData={formData}
        isLoading={isLoading}
        isPending={shownSubmit === submitKey()}
      />
    );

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
            {asNode(submit?.loadingText) || "Form is submitting..."}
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
          <FormDataContext.Provider value={formData}>
            <StepsContext.Provider value={{ controls, claim, submitButton }}>
              {renderedFields}
            </StepsContext.Provider>
          </FormDataContext.Provider>
        </div>

        {!isClaimed && submitButton}
      </form>
    );
  }
);

FormContent.displayName = "FormContent";
export default FormContent;
