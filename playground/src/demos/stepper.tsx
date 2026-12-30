import { useState } from "react";
import {
  DynamicForm,
  type FormDataCollectionType,
  type StepperFieldType,
} from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

// Wraps on its own: beside the steps if there is room, above them if not.
const besideSchema: FormDataCollectionType = {
  formId: "stepper-demo",
  fields: [
    {
      fieldId: "approved",
      type: "checkbox",
      label: "Approved (opens the payment step)",
    },
    {
      fieldId: "row",
      type: "container",
      as: "div",
      styles: { display: "flex", flexWrap: "wrap", gap: "1rem 2rem" },
      itemsParentAttributes: {
        nav: { style: { flex: "1 1 10rem" } },
        wizard: { style: { flex: "3 1 16rem" } },
      },
      fields: [
        {
          fieldId: "nav",
          type: "stepper",
          orientation: "vertical",
          allow: "any",
        },
        {
          fieldId: "wizard",
          type: "multiStep",
          initialStep: "company",
          lockedText: "Payment opens after the approval.",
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
                },
              ],
            },
            {
              fieldId: "company",
              type: "group",
              label: "Company",
              fields: [
                {
                  fieldId: "name",
                  type: "text",
                  label: "Name (checked for a second)",
                  required: true,
                  validation: [
                    {
                      custom: async (value) => {
                        await new Promise((resolve) =>
                          setTimeout(resolve, 1000)
                        );
                        return value !== "admin";
                      },
                      message: "This name is taken",
                    },
                  ],
                },
              ],
            },
            {
              fieldId: "payment",
              type: "group",
              label: "Payment",
              stepLocked: {
                not: {
                  dependsOn: "approved",
                  condition: "equals",
                  value: "true",
                },
              },
              fields: [{ fieldId: "iban", type: "text", label: "IBAN" }],
            },
            {
              fieldId: "confirm",
              type: "group",
              label: "Confirm",
              fields: [
                {
                  fieldId: "terms",
                  type: "checkbox",
                  label: "I accept the terms",
                  required: true,
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

type Look = Pick<StepperFieldType, "variant" | "orientation">;

const LOOKS: Look[] = [
  { variant: "numbers", orientation: "horizontal" },
  { variant: "dots", orientation: "horizontal" },
  { variant: "bar" },
  { variant: "tabs", orientation: "horizontal" },
  { variant: "numbers", orientation: "vertical" },
  { variant: "dots", orientation: "vertical" },
  { variant: "tabs", orientation: "vertical" },
];

const nameOf = ({ variant, orientation }: Look) =>
  [variant, orientation].filter(Boolean).join("-");

/** Starts on the second step; the fourth one is always locked. */
const lookSchema = (look: Look): FormDataCollectionType => {
  const id = nameOf(look);
  return {
    formId: `stepper-${id}`,
    options: { submit: { visible: false } },
    fields: [
      { fieldId: `${id}-nav`, type: "stepper", allow: "any", ...look },
      {
        fieldId: `${id}-steps`,
        type: "multiStep",
        progressText: "",
        initialStep: `${id}-company`,
        fields: ["Account", "Company", "Documents", "Payment", "Confirm"].map(
          (label) => {
            const stepId = `${id}-${label.toLowerCase()}`;
            return {
              fieldId: stepId,
              type: "group",
              label,
              // As a function: `true` is a warning of validateSchema.
              ...(label === "Payment" && { stepLocked: () => true }),
              fields: [
                {
                  fieldId: `${stepId}-value`,
                  type: "text",
                  label: `${label} details`,
                  required: label === "Account",
                },
              ],
            };
          }
        ),
      },
    ],
  };
};

const Looks = () => {
  const [isRtl, setRtl] = useState(false);
  return (
    <div style={{ display: "grid", gap: 20, marginTop: 20 }}>
      <div className="card">
        <label>
          <input
            type="checkbox"
            checked={isRtl}
            onChange={(event) => setRtl(event.target.checked)}
          />{" "}
          Right to left
        </label>
      </div>
      {LOOKS.map((look) => (
        <div
          key={nameOf(look)}
          className="card"
          dir={isRtl ? "rtl" : "ltr"}
          data-look={nameOf(look)}
        >
          <h3>{nameOf(look)}</h3>
          <DynamicForm formData={lookSchema(look)} />
        </div>
      ))}
    </div>
  );
};

export const stepperDemo: Demo = {
  id: "stepper",
  title: "Stepper",
  summary:
    "Shows the steps of a multiStep field and opens them. Payment is locked until the box is ticked. The looks come from react-forminate/extras.css.",
  covers: [
    "stepper",
    "variant and orientation",
    "allow",
    "stepLocked",
    "initialStep",
    "lockedText",
  ],
  render: () => (
    <>
      <DemoForm schema={besideSchema} />
      <Looks />
    </>
  ),
};
