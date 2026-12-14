import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const schema: FormDataCollectionType = {
  formId: "selection-demo",
  fields: [
    {
      fieldId: "plan",
      type: "select",
      label: "Plan (object options)",
      placeholder: "Choose a plan",
      required: true,
      options: [
        { value: "free", label: "Free" },
        { value: "pro", label: "Pro — $9/mo" },
        { value: "team", label: "Team — $29/mo" },
      ],
    },
    {
      fieldId: "language",
      type: "select",
      label: "Language (string options)",
      options: ["English", "Deutsch", "فارسی", "日本語"],
    },
    {
      fieldId: "skills",
      type: "multiSelect",
      label: "Skills (multiSelect)",
      placeholder: "Pick any",
      options: ["React", "TypeScript", "Node.js", "CSS", "GraphQL", "Testing"],
    },
    {
      fieldId: "contact",
      type: "radio",
      label: "Preferred contact (inline radio)",
      layout: "inline",
      required: true,
      options: ["Email", "Phone", "SMS"],
    },
    {
      fieldId: "size",
      type: "radio",
      label: "T-shirt size (column radio)",
      layout: "column",
      options: [
        { value: "s", label: "Small" },
        { value: "m", label: "Medium" },
        { value: "l", label: "Large" },
      ],
    },
    {
      fieldId: "interests",
      type: "checkbox",
      label: "Interests (checkbox group, pick 2+)",
      layout: "inline",
      options: ["Design", "Frontend", "Backend", "DevOps"],
      validation: [{ minItems: 2, message: "Pick at least two." }],
    },
    {
      fieldId: "terms",
      type: "checkbox",
      label: "I accept the terms (single checkbox)",
      singlePositiveAnswerValue: "yes",
      required: true,
      requiredMessage: "You must accept the terms.",
    },
  ],
};

export const selectionDemo: Demo = {
  id: "selection",
  title: "Selection fields",
  summary:
    "Static options as strings or {value,label}; radio and checkbox in inline and column layouts; a single-checkbox with custom yes/no values.",
  covers: ["select", "multiSelect", "radio", "checkbox", "minItems"],
  knownIssues: [
    'requiredMessage is ignored: RequiredValidationStrategy always shows "This field is required." (src/helpers/validation/validationStrategies.ts).',
    'With singleNegativeAnswerValue set (e.g. "no"), an unticked required checkbox passes validation: the required rule only checks the value is non-empty. Left unset here so the terms box behaves.',
  ],
  render: () => <DemoForm schema={schema} />,
};
