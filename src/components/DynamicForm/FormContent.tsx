import { useFormTheme } from "@/context/FormTheme";
import {
  loadRangeRules,
  preloadRules,
} from "@/helpers/validation/validationStrategies";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { DynamicFormType } from "@/types";
import React, { useEffect, useMemo, useState, useRef } from "react";
import { DynamicFormField } from "../DynamicFormField";
import { checkValues } from "./checkValues";
import { useFieldComponents } from "../DynamicFormField/fieldRegistry";
import SubmitButton, {
  FormDataContext,
  isSubmitDisabled,
  StepControls,
  StepsContext,
} from "./SubmitButton";
import { extractFieldTypes } from "@/utils/fieldUtils";
import { asNode, asStyle } from "@/utils/globalUtils";
import "./FormStyle.css";
import "./SubmitStyle.css";

// Inline, so that it also works for forms that do not load the stylesheet.
export const SR_ONLY: React.CSSProperties = {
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
    // Re-render for errors only, which a reset replaces too; values are read
    // when the form submits.
    const watcher = useFormWatch();
    const { unstyled } = useFormTheme();
    const cn = useClassNames();
    watcher.watch("errors");
    // For a submit that is still running when these are replaced.
    const formDataRef = useRef(formData);
    formDataRef.current = formData;
    const watcherRef = useRef(watcher);
    watcherRef.current = watcher;
    const store = () => watcherRef.current.store;

    // Memoize form options to prevent unnecessary recalculations
    const { submit, loading, skeleton, layout } = formData.options || {};
    const CustomLoadingComponent = loading?.component;

    // Every type in the schema, nested and hidden fields included, so a field
    // that appears later renders at once. A form made only of bundled types is
    // ready in its first render; otherwise the submit button waits for the
    // imports while the fields show their skeletons.
    const fieldTypes = useMemo(
      () => extractFieldTypes(formData),
      [formData.fields]
    );
    const allFieldsLoaded = useFieldComponents(fieldTypes);
    // Along with them, as the form has to wait anyway. Any other form is ready
    // now and gets the code of its rules once the user turns to it.
    if (!allFieldsLoaded) preloadRules(formData.fields);

    // Filled in by a field with steps, which also shows the submit button.
    const controls = useRef<StepControls>({}).current;
    const [isClaimed, claim] = useState(false);

    // The submit that is still being validated or handled by the app.
    const pendingSubmit = useRef("");
    // The one whose promise the submit button shows as pending.
    const [shownSubmit, setShownSubmit] = useState("");
    const submitKey = () =>
      `${store().resets}/${formId ?? formDataRef.current.formId}`;

    // What came while a field type was loading: a field with steps could not
    // take part in it yet. A reset or another form gives it up.
    const held = useRef<{ click?(): unknown; submit?(): unknown }>({});
    controls.hold = allFieldsLoaded
      ? undefined
      : (name, run) => {
          const key = submitKey();
          held.current[name] = () => key === submitKey() && run();
        };
    useEffect(() => {
      if (!allFieldsLoaded) return;
      const { click, submit } = held.current;
      held.current = {};
      click?.();
      // Not run by itself: `onSubmit` can be new since then.
      if (submit?.()) handleSubmit();
    }, [allFieldsLoaded]);

    const handleSubmit = async (e?: React.FormEvent) => {
      e?.preventDefault();
      // A second submit is ignored, unless the form was reset or replaced by
      // another one (the next step, say) since the first.
      const submit = submitKey();
      if (controls.hold && pendingSubmit.current !== submit)
        return controls.hold("submit", () => true);
      const { next, backs, isGivenUp } = controls;
      const isDisabled = () =>
        isSubmitDisabled(formDataRef.current, store().getState().values);
      if (pendingSubmit.current === submit || (!next && isDisabled())) return;
      pendingSubmit.current = submit;

      try {
        const { isValid, values } = await checkValues(
          store,
          async () => {
            // Who went back to change something is not done, and a repeated
            // check must not move the step again.
            if (controls.backs !== backs) return null;
            if (controls.next) return controls.next();
            // A "Next" must not submit, even if there is no further step by
            // now, and another value can disable the form.
            if (next || isDisabled()) return null;
            return watcherRef.current.context.actions.validateForm(
              formDataRef.current
            );
          },
          () => submitKey() !== submit
        );
        // A lock can turn on without a new value. The locks of a form that was
        // reset meanwhile have nothing to do with this submit.
        const isHeld = () => controls.isHeld && submitKey() === submit;
        if (isValid === null || (isGivenUp ?? isHeld)()) return;
        const { scrollOnErrorValidation, submit: button } =
          formDataRef.current.options || {};
        if (scrollOnErrorValidation) {
          // Loads while the DOM is updated with the error messages.
          const code = loadRangeRules();
          setTimeout(
            () =>
              code.then(
                (module) =>
                  module.scrollToFirstError(store().getState().errors),
                () => {}
              ),
            100
          );
        }
        if (!isValid) controls.reveal?.();
        const result: any = onSubmit?.(values, isValid!);
        if (button?.loadingText && typeof result?.then === "function")
          setShownSubmit(submit);
        // A rejection of onSubmit goes on to the app's error reporting.
        await result;
      } finally {
        if (pendingSubmit.current === submit) pendingSubmit.current = "";
        setShownSubmit((shown) => (shown === submit ? "" : shown));
      }
    };

    const loadingOverlay = loading?.visible !== false &&
      !allFieldsLoaded &&
      (!unstyled || CustomLoadingComponent) && (
        <div className={unstyled ? undefined : "form-loading-overlay"}>
          {CustomLoadingComponent ? (
            React.isValidElement(CustomLoadingComponent) ? (
              CustomLoadingComponent
            ) : (
              <CustomLoadingComponent />
            )
          ) : (
            <div className="form-loading-spinner">
              <div className="spinner" />
            </div>
          )}
        </div>
      );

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
        onFocus={() => preloadRules(formData.fields)}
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
                  columnGap: "1rem",
                  rowGap: "0rem",
                  gridTemplateColumns: "repeat(12, 1fr)",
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
