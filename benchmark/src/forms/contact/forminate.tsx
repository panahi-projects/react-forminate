import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const formData: FormDataCollectionType = {
  formId: "contact",
  fields: [
    {
      fieldId: "name",
      type: "text",
      label: "Name",
      required: true,
      requiredMessage: "Name is required",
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
      fieldId: "subject",
      type: "select",
      label: "Subject",
      placeholder: "Select a subject",
      options: [
        { value: "general", label: "General question" },
        { value: "support", label: "Technical support" },
        { value: "sales", label: "Sales" },
        { value: "feedback", label: "Feedback" },
      ],
      required: true,
      requiredMessage: "Please choose a subject",
    },
    {
      fieldId: "message",
      type: "textarea",
      label: "Message",
      required: true,
      requiredMessage: "Message is required",
      validation: [
        { minLength: 20, message: "Message must be at least 20 characters" },
        { maxLength: 500, message: "Message must be at most 500 characters" },
      ],
    },
  ],
};

export default function ContactForm({ onSubmit }: BenchFormProps) {
  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
