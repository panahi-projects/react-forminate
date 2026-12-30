import React from "react";
import {
  DynamicForm,
  FormDataCollectionType,
  StepperFieldType,
} from "../../../..";
import "../../extras.css";

const formData = (
  look: Pick<StepperFieldType, "variant" | "orientation" | "allow">
): FormDataCollectionType => ({
  formId: "stepper-example",
  fields: [
    { fieldId: "nav", type: "stepper", ...look },
    {
      fieldId: "wizard",
      type: "multiStep",
      fields: [
        {
          fieldId: "account",
          type: "group",
          label: "Account",
          fields: [
            { fieldId: "email", type: "email", label: "Email", required: true },
          ],
        },
        {
          fieldId: "approval",
          type: "group",
          label: "Approval",
          fields: [
            {
              fieldId: "approved",
              type: "checkbox",
              label: "Approved (opens the payment step)",
            },
          ],
        },
        {
          fieldId: "payment",
          type: "group",
          label: "Payment",
          stepLocked: {
            not: { dependsOn: "approved", condition: "equals", value: "true" },
          },
          fields: [{ fieldId: "iban", type: "text", label: "IBAN" }],
        },
      ],
    },
  ],
});

const Example: React.FC<
  Pick<StepperFieldType, "variant" | "orientation" | "allow">
> = (look) => (
  <DynamicForm
    formData={formData(look)}
    onSubmit={(values, isValid) => console.log({ values, isValid })}
  />
);

export default Example;
