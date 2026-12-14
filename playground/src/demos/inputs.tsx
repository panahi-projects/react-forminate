import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const schema: FormDataCollectionType = {
  formId: "inputs-demo",
  title: "Text inputs",
  options: {
    layout: { layoutType: "grid" },
    submit: { text: "Save profile" },
  },
  fields: [
    {
      fieldId: "fullName",
      type: "text",
      label: "Full name",
      placeholder: "Ada Lovelace",
      required: true,
      gridColumn: 6,
    },
    {
      fieldId: "email",
      type: "email",
      label: "Email",
      placeholder: "ada@example.com",
      required: true,
      validation: [{ type: "email" }],
      gridColumn: 6,
    },
    {
      fieldId: "password",
      type: "password",
      label: "Password",
      description: "At least 8 characters, mixed case, a number and a symbol.",
      required: true,
      validation: [{ type: "password" }],
      gridColumn: 6,
    },
    {
      fieldId: "age",
      type: "number",
      label: "Age",
      step: 1,
      validation: [{ min: 18, max: 120, message: "Age must be 18–120." }],
      gridColumn: 6,
    },
    {
      fieldId: "phone",
      type: "tel",
      label: "Phone",
      placeholder: "+49 30 1234567",
      validation: [
        { pattern: "^\\+?[0-9 ]{7,15}$", message: "Digits and spaces only." },
      ],
      gridColumn: 6,
    },
    {
      fieldId: "website",
      type: "url",
      label: "Website",
      placeholder: "https://",
      validation: [{ type: "url", requireHttps: true }],
      gridColumn: 6,
    },
    {
      fieldId: "query",
      type: "search",
      label: "Search keyword",
      gridColumn: 6,
    },
    {
      fieldId: "birthDate",
      type: "date",
      label: "Birth date",
      validation: [
        {
          minDate: "1900-01-01",
          maxDate: "2010-12-31",
          message: "Pick a date between 1900 and 2010.",
        },
      ],
      gridColumn: 6,
    },
    {
      fieldId: "bio",
      type: "textarea",
      label: "Bio",
      rows: 4,
      placeholder: "Tell us about yourself",
      validation: [{ maxLength: 200, message: "200 characters max." }],
    },
  ],
};

export const inputsDemo: Demo = {
  id: "inputs",
  title: "Text inputs",
  summary:
    "Every HTML-input flavour the package renders, on a 12-column grid with per-field validation.",
  covers: [
    "text",
    "email",
    "password",
    "number",
    "tel",
    "url",
    "search",
    "date",
    "textarea",
    "grid layout",
  ],
  knownIssues: [
    "Submitting with an invalid email/url value does nothing: the <form> has no noValidate, so the browser's built-in validation cancels the submit event before DynamicForm sees it. onSubmit, the library's error messages and scroll-to-error never run (src/components/DynamicForm/FormContent.tsx).",
  ],
  render: () => <DemoForm schema={schema} />,
};
