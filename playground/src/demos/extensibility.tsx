import { forwardRef, useState } from "react";
import {
  DynamicForm,
  registerField,
  useFormActions,
  useFormError,
  useFormValue,
  validationEngine,
  type FormDataCollectionType,
} from "react-forminate";
import { StatePanel, type Submission } from "../components/StatePanel";
import type { Demo } from "./types";

// 1) A custom field type: any component, wired to form state through the hooks.
const RatingField = forwardRef<
  HTMLDivElement,
  { fieldId: string; max?: number }
>(({ fieldId, max = 5 }, ref) => {
  const value = Number(useFormValue(fieldId) ?? 0);
  const error = useFormError(fieldId);
  const { setValue, setTouched, setBlurred } = useFormActions();

  return (
    <div ref={ref} className="rating" role="radiogroup" aria-invalid={!!error}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          className={n <= value ? "on" : undefined}
          onClick={() => {
            setTouched(fieldId, true);
            setBlurred(fieldId, true);
            setValue(fieldId, n);
          }}
        >
          ★
        </button>
      ))}
    </div>
  );
});
RatingField.displayName = "RatingField";
registerField("rating", RatingField);

// 2) A custom validation strategy, usable as { type: "iban" }.
validationEngine.registerStrategy("iban", {
  validate: (value: unknown, rule) => {
    const iban = String(value ?? "")
      .replace(/\s+/g, "")
      .toUpperCase();
    const isValid = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban);
    return {
      isValid,
      message: isValid ? undefined : rule.message || "Invalid IBAN.",
    };
  },
});

// 3) A custom error renderer.
const ErrorBadge = ({ error }: { error: string }) => (
  <span className="error-badge">⚠ {error}</span>
);

const schema: FormDataCollectionType = {
  formId: "extensibility-demo",
  options: {
    submit: { text: "Send feedback", containerClassName: "submit-right" },
  },
  fields: [
    {
      fieldId: "stars",
      type: "rating",
      label: "Rating (custom field via registerField)",
      required: true,
      requiredMessage: "Please rate us.",
    },
    {
      fieldId: "iban",
      type: "text",
      label: "IBAN (custom validation strategy)",
      placeholder: "DE89 3704 0044 0532 0130 00",
      validation: [{ type: "iban" }],
      errorComponent: ErrorBadge,
    },
    {
      fieldId: "plain",
      type: "text",
      label: "Unstyled input (disableDefaultStyling + own class)",
      disableDefaultStyling: true,
      className: "my-input",
    },
  ],
};

const ExtensibilityDemo = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [submission, setSubmission] = useState<Submission | null>(null);

  return (
    <div className="demo-grid">
      <div className="card">
        <DynamicForm
          formId={schema.formId}
          formData={schema}
          isLoading={isLoading}
          onSubmit={(values, isValid) => {
            setSubmission({
              isValid,
              values,
              at: new Date().toLocaleTimeString(),
            });
            if (!isValid) return;
            setIsLoading(true); // shows the built-in "Submitting..." state
            setTimeout(() => setIsLoading(false), 1500);
          }}
        />
      </div>
      <StatePanel formId={schema.formId} submission={submission} />
    </div>
  );
};

export const extensibilityDemo: Demo = {
  id: "extensibility",
  title: "Extending the package",
  summary:
    "Register a new field type and a new validation rule, swap the error renderer, opt out of default styling, and show the loading state on submit.",
  covers: [
    "registerField",
    "validationEngine.registerStrategy",
    "errorComponent",
    "disableDefaultStyling",
    "isLoading",
  ],
  knownIssues: [
    'requiredMessage is ignored: RequiredValidationStrategy always shows "This field is required." (src/helpers/validation/validationStrategies.ts).',
  ],
  render: () => <ExtensibilityDemo />,
};
