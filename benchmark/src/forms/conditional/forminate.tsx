import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const formData: FormDataCollectionType = {
  formId: "conditional",
  fields: [
    {
      fieldId: "fullName",
      type: "text",
      label: "Full name",
      required: true,
      requiredMessage: "Full name is required",
      validation: [
        { minLength: 2, message: "Full name must be at least 2 characters" },
      ],
    },
    {
      fieldId: "employmentStatus",
      type: "radio",
      label: "Employment status",
      options: [
        { value: "employed", label: "Employed" },
        { value: "self-employed", label: "Self-employed" },
        { value: "student", label: "Student" },
        { value: "unemployed", label: "Unemployed" },
      ],
      required: true,
      requiredMessage: "Please select your employment status",
    },
    {
      fieldId: "companyName",
      type: "text",
      label: "Company name",
      required: true,
      requiredMessage: "Company name is required",
      visibility: {
        dependsOn: "employmentStatus",
        condition: "equals",
        value: "employed",
      },
    },
    {
      fieldId: "jobTitle",
      type: "text",
      label: "Job title",
      required: true,
      requiredMessage: "Job title is required",
      visibility: {
        dependsOn: "employmentStatus",
        condition: "equals",
        value: "employed",
      },
    },
    {
      fieldId: "university",
      type: "text",
      label: "University",
      required: true,
      requiredMessage: "University is required",
      visibility: {
        dependsOn: "employmentStatus",
        condition: "equals",
        value: "student",
      },
    },
    {
      fieldId: "portfolioUrl",
      type: "url",
      label: "Portfolio URL",
      validation: [
        { type: "url", requireAbsolute: true, message: "Enter a valid URL" },
      ],
    },
  ],
};

export default function ConditionalForm({ onSubmit }: BenchFormProps) {
  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
