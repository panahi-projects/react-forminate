import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const formData: FormDataCollectionType = {
  formId: "profile",
  fields: [
    {
      fieldId: "username",
      type: "text",
      label: "Username",
      required: true,
      requiredMessage: "Username is required",
      validation: [
        {
          pattern: "^[a-z0-9_]{3,20}$",
          message: "3–20 lowercase letters, numbers or underscores",
        },
      ],
    },
    {
      fieldId: "birthDate",
      type: "date",
      label: "Date of birth",
      required: true,
      requiredMessage: "Date of birth is required",
    },
    {
      fieldId: "gender",
      type: "radio",
      label: "Gender",
      options: [
        { value: "female", label: "Female" },
        { value: "male", label: "Male" },
        { value: "other", label: "Other" },
        { value: "none", label: "Prefer not to say" },
      ],
      required: true,
      requiredMessage: "Please select an option",
    },
    {
      fieldId: "interests",
      type: "checkbox",
      label: "Interests",
      options: [
        { value: "design", label: "Design" },
        { value: "engineering", label: "Engineering" },
        { value: "product", label: "Product" },
        { value: "marketing", label: "Marketing" },
        { value: "sales", label: "Sales" },
        { value: "support", label: "Support" },
      ],
      required: true,
      requiredMessage: "Pick at least one interest",
    },
    {
      fieldId: "newsletter",
      type: "select",
      label: "Newsletter",
      options: [
        { value: "weekly", label: "Weekly" },
        { value: "monthly", label: "Monthly" },
        { value: "never", label: "Never" },
      ],
      _defaultValue: "monthly",
    },
    {
      fieldId: "bio",
      type: "textarea",
      label: "Bio",
      validation: [
        { maxLength: 200, message: "Bio must be at most 200 characters" },
      ],
    },
  ],
};

export default function ProfileForm({ onSubmit }: BenchFormProps) {
  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
