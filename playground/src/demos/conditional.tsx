import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const schema: FormDataCollectionType = {
  formId: "conditional-demo",
  fields: [
    {
      fieldId: "employment",
      type: "radio",
      label: "Employment status",
      layout: "inline",
      options: [
        { value: "employed", label: "Employed" },
        { value: "student", label: "Student" },
        { value: "other", label: "Other" },
      ],
    },
    {
      fieldId: "company",
      type: "text",
      label: "Company (visible when employed)",
      required: true,
      visibility: {
        dependsOn: ["employment"],
        condition: "equals",
        value: "employed",
      },
    },
    {
      fieldId: "school",
      type: "text",
      label: "School (visible when not employed)",
      visibility: {
        dependsOn: ["employment"],
        condition: "not_equals",
        value: "employed",
      },
    },
    {
      fieldId: "years",
      type: "number",
      label: "Years of experience",
    },
    {
      fieldId: "mentoring",
      type: "checkbox",
      label: "I can mentor juniors (visible when years > 5)",
      visibility: {
        dependsOn: ["years"],
        condition: "greater_than",
        value: 5,
      },
    },
    {
      fieldId: "hasVat",
      type: "checkbox",
      label: "I have a VAT number",
    },
    {
      fieldId: "vat",
      type: "text",
      // Computed props: label, required and disabled derived from other values.
      label: {
        fn: ({ values }) =>
          values.hasVat === "true" ? "VAT number (required)" : "VAT number",
        dependsOn: ["hasVat"],
      },
      required: {
        fn: ({ values }) => values.hasVat === "true",
        dependsOn: ["hasVat"],
      },
      disabled: {
        fn: ({ values }) => values.hasVat !== "true",
        dependsOn: ["hasVat"],
      },
    },
    {
      fieldId: "summary",
      type: "content",
      as: "div",
      content: {
        fn: ({ values }) => (
          <p className="note">
            Computed content: {String(values.company || values.school || "…")}
          </p>
        ),
        dependsOn: ["company", "school"],
      },
    },
  ],
};

export const conditionalDemo: Demo = {
  id: "conditional",
  title: "Conditional logic",
  summary:
    "Declarative visibility rules and computed props ({ fn, dependsOn }) for label, required, disabled and content.",
  covers: [
    "visibility equals / not_equals / greater_than",
    "computed label",
    "computed required",
    "computed disabled",
    "computed content",
  ],
  render: () => <DemoForm schema={schema} />,
};
