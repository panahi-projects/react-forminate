import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const isUsernameFree = async (value: unknown) => {
  if (!value) return true;
  const res = await fetch(
    `/api/username-available?u=${encodeURIComponent(String(value))}`
  );
  const { available } = (await res.json()) as { available: boolean };
  return available;
};

const filler = Array.from({ length: 6 }, (_, i) => ({
  fieldId: `filler${i + 1}`,
  type: "text",
  label: `Optional filler ${i + 1} (makes the form long)`,
}));

const schema: FormDataCollectionType = {
  formId: "validation-demo",
  options: {
    scrollOnErrorValidation: true,
    submit: { text: "Validate & submit" },
  },
  fields: [
    {
      fieldId: "username",
      type: "text",
      label: "Username (async custom: try “admin”)",
      required: true,
      requiredMessage: "Pick a username.",
      validation: [
        { minLength: 3, maxLength: 16, message: "3–16 characters." },
        { pattern: "^[a-z0-9_]+$", message: "Lowercase, digits, _ only." },
        { custom: isUsernameFree, message: "That username is taken." },
      ],
    },
    ...filler,
    {
      fieldId: "password",
      type: "password",
      label: "Password (strength rule)",
      required: true,
      validation: [{ type: "password", minLength: 10 }],
    },
    {
      fieldId: "confirmPassword",
      type: "password",
      label: "Confirm password (equalTo)",
      required: true,
      validation: [
        { type: "equalTo", equalTo: "{{password}}", message: "Passwords differ." },
      ],
    },
    {
      fieldId: "quantity",
      type: "number",
      label: "Quantity (1–10)",
      validation: [{ min: 1, max: 10 }],
    },
    {
      fieldId: "homepage",
      type: "url",
      label: "Homepage (https only)",
      validation: [{ type: "url", requireHttps: true }],
    },
    {
      fieldId: "server",
      type: "text",
      label: "Server address (url rule as ip:port)",
      validation: [{ type: "url", validateAs: "ipPort" }],
    },
  ],
};

export const validationDemo: Demo = {
  id: "validation",
  title: "Validation",
  summary:
    "Built-in rules, custom messages and an async custom validator against the mock API. Submit an invalid form: it scrolls to the first error.",
  covers: [
    "required",
    "length",
    "pattern",
    "custom (async)",
    "password",
    "equalTo",
    "number",
    "url / ipPort",
    "scrollOnErrorValidation",
  ],
  knownIssues: [
    'requiredMessage is ignored: RequiredValidationStrategy always shows "This field is required." (src/helpers/validation/validationStrategies.ts).',
    "Submitting with an invalid email/url value does nothing: the <form> has no noValidate, so the browser's built-in validation cancels the submit event before DynamicForm sees it. onSubmit, the library's error messages and scroll-to-error never run (src/components/DynamicForm/FormContent.tsx).",
  ],
  render: () => <DemoForm schema={schema} />,
};
