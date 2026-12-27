import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const schema: FormDataCollectionType = {
  formId: "multi-step-demo",
  options: {
    submit: {
      text: "Create account",
      disabled: {
        not: { dependsOn: "terms", condition: "equals", value: "true" },
      },
    },
  },
  fields: [
    {
      fieldId: "wizard",
      type: "multiStep",
      progressText: "Step {{current}} of {{total}}: {{label}}",
      fields: [
        {
          fieldId: "accountStep",
          type: "group",
          label: "Account",
          fields: [
            {
              fieldId: "email",
              type: "email",
              label: "Email",
              required: true,
              validation: [{ type: "email" }],
            },
            {
              fieldId: "username",
              type: "text",
              label: "Username (checked for a second; “admin” is taken)",
              required: true,
              validation: [
                {
                  custom: async (value) => {
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                    return value !== "admin";
                  },
                  message: "This name is taken",
                },
              ],
            },
            {
              fieldId: "kind",
              type: "radio",
              label: "Type",
              layout: "inline",
              _defaultValue: "person",
              options: [
                { value: "person", label: "Person" },
                { value: "company", label: "Company (adds a step)" },
              ],
            },
          ],
        },
        {
          fieldId: "companyStep",
          type: "group",
          label: "Company",
          visibility: {
            dependsOn: "kind",
            condition: "equals",
            value: "company",
          },
          fields: [
            {
              fieldId: "vat",
              type: "text",
              label: "VAT number",
              required: true,
            },
          ],
        },
        {
          fieldId: "documentStep",
          type: "group",
          label: "Document",
          fields: [
            {
              fieldId: "document",
              type: "file",
              label: "A file, still here after Back",
            },
          ],
        },
        {
          fieldId: "confirmStep",
          type: "container",
          as: "div",
          label: "Confirm",
          fields: [
            {
              fieldId: "emailAgain",
              type: "email",
              label: "Email again",
              required: true,
              validation: [
                {
                  type: "equalTo",
                  equalTo: "{{email}}",
                  message: "This is not the email from the first step",
                },
              ],
            },
            {
              fieldId: "terms",
              type: "checkbox",
              label: "I accept the terms (enables the button)",
            },
          ],
        },
      ],
    },
  ],
};

export const multiStepDemo: Demo = {
  id: "multi-step",
  title: "Multi-step form",
  summary:
    "One schema, shown step by step. Next checks the current step only, and the last step has the form's submit button.",
  covers: [
    "multiStep",
    "a step with a condition",
    "progressText",
    "async validation between steps",
    "options.submit.disabled",
  ],
  render: () => <DemoForm schema={schema} />,
};
