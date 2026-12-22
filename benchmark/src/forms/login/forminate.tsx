import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const formData: FormDataCollectionType = {
  formId: "login",
  fields: [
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
      ],
    },
    { fieldId: "rememberMe", type: "checkbox", label: "Remember me" },
  ],
};

export default function LoginForm({ onSubmit }: BenchFormProps) {
  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
