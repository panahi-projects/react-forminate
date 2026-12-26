import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const isBusiness = {
  dependsOn: "account",
  condition: "equals",
  value: "business",
} as const;

const schema: FormDataCollectionType = {
  formId: "conditions-demo",
  options: {
    debounce: 200,
    submit: {
      text: "Create account",
      loadingText: "Creating…",
      disabled: {
        not: { dependsOn: "terms", condition: "equals", value: "true" },
      },
    },
  },
  fields: [
    {
      fieldId: "account",
      type: "radio",
      label: "Account",
      layout: "inline",
      _defaultValue: "personal",
      options: [
        { value: "personal", label: "Personal" },
        { value: "business", label: "Business" },
      ],
    },
    {
      fieldId: "country",
      type: "select",
      label: "Country",
      options: ["Germany", "Iran", "Japan"],
    },
    {
      fieldId: "vat",
      type: "text",
      label: "VAT number (required for a business in Germany or Japan)",
      required: {
        and: [
          isBusiness,
          {
            dependsOn: "country",
            condition: "in",
            value: ["Germany", "Japan"],
          },
        ],
      },
      disabled: { not: isBusiness },
      // Computed from other values, without a cast.
      className: {
        fn: ({ values }) =>
          values.account === "business" ? "is-business" : "",
        dependsOn: ["account"],
      },
      description: ({ values }) =>
        values.country === "Germany" ? "Starts with DE" : "",
      validation: {
        fn: ({ values }) =>
          values.country === "Germany"
            ? [{ pattern: "^DE", message: "Has to start with DE" }]
            : [],
        dependsOn: ["country"],
      },
    },
    {
      fieldId: "discount",
      type: "text",
      label: "Discount code (business, or any account in Iran)",
      visibility: {
        or: [
          isBusiness,
          { dependsOn: "country", condition: "equals", value: "Iran" },
        ],
      },
    },
    {
      fieldId: "terms",
      type: "checkbox",
      label: "I accept the terms (enables the button)",
    },
  ],
};

export const conditionsDemo: Demo = {
  id: "conditions",
  title: "Conditions with and, or, not",
  summary:
    "One condition format for visibility, disabled, required and the submit button. The submit takes two seconds and shows its loadingText.",
  covers: [
    "nested conditions",
    "options.submit.disabled",
    "options.submit.loadingText",
    "options.debounce",
    "computed className, description and validation",
  ],
  render: () => (
    <DemoForm
      schema={schema}
      onSubmit={() => new Promise((resolve) => setTimeout(resolve, 2000))}
    />
  ),
};
