import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const formData: FormDataCollectionType = {
  formId: "signup",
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
      fieldId: "email",
      type: "email",
      label: "Email",
      required: true,
      requiredMessage: "Email is required",
      validation: [{ type: "email", message: "Enter a valid email" }],
    },
    {
      fieldId: "password",
      type: "password",
      label: "Password",
      required: true,
      requiredMessage: "Password is required",
      validation: [
        { minLength: 8, message: "Password must be at least 8 characters" },
        {
          pattern: "(?=.*[A-Za-z])(?=.*\\d)",
          message: "Password must contain a letter and a number",
        },
      ],
    },
    {
      fieldId: "confirmPassword",
      type: "password",
      label: "Confirm password",
      required: true,
      requiredMessage: "Please confirm your password",
      validation: [
        {
          type: "equalTo",
          equalTo: "{{password}}",
          message: "Passwords do not match",
        },
      ],
    },
    {
      fieldId: "acceptTerms",
      type: "checkbox",
      label: "I accept the terms",
      required: true,
      requiredMessage: "You must accept the terms",
    },
  ],
};

export default function SignupForm({ onSubmit }: BenchFormProps) {
  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
