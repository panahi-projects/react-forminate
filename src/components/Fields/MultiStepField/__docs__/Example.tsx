import React from "react";
import { DynamicForm, FormDataCollectionType } from "../../../..";

const formData: FormDataCollectionType = {
  formId: "multi-step-example",
  options: { submit: { text: "Create account" } },
  fields: [
    {
      fieldId: "wizard",
      type: "multiStep",
      fields: [
        {
          fieldId: "account",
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
              fieldId: "kind",
              type: "select",
              label: "Type",
              options: ["person", "company"],
            },
          ],
        },
        {
          fieldId: "company",
          type: "group",
          label: "Company",
          visibility: {
            dependsOn: "kind",
            condition: "equals",
            value: "company",
          },
          fields: [
            { fieldId: "vat", type: "text", label: "VAT", required: true },
          ],
        },
        {
          fieldId: "confirm",
          type: "group",
          label: "Confirm",
          fields: [
            {
              fieldId: "terms",
              type: "checkbox",
              label: "I agree",
              required: true,
            },
          ],
        },
      ],
    },
  ],
};

const Example: React.FC = () => (
  <DynamicForm
    formData={formData}
    onSubmit={(values, isValid) => console.log({ values, isValid })}
  />
);

export default Example;
