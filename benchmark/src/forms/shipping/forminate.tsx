import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const formData: FormDataCollectionType = {
  formId: "shipping",
  fields: [
    {
      fieldId: "firstName",
      type: "text",
      label: "First name",
      required: true,
      requiredMessage: "First name is required",
    },
    {
      fieldId: "lastName",
      type: "text",
      label: "Last name",
      required: true,
      requiredMessage: "Last name is required",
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
      fieldId: "phone",
      type: "tel",
      label: "Phone",
      required: true,
      requiredMessage: "Phone is required",
      validation: [
        {
          pattern: "^\\+?[0-9 ]{7,15}$",
          message: "Enter a valid phone number",
        },
      ],
    },
    {
      fieldId: "address1",
      type: "text",
      label: "Address line 1",
      required: true,
      requiredMessage: "Address is required",
    },
    { fieldId: "address2", type: "text", label: "Address line 2" },
    {
      fieldId: "city",
      type: "text",
      label: "City",
      required: true,
      requiredMessage: "City is required",
    },
    {
      fieldId: "region",
      type: "text",
      label: "State / Region",
      required: true,
      requiredMessage: "State / Region is required",
    },
    {
      fieldId: "postalCode",
      type: "text",
      label: "Postal code",
      required: true,
      requiredMessage: "Postal code is required",
      validation: [
        { pattern: "^\\d{5}$", message: "Postal code must be 5 digits" },
      ],
    },
    {
      fieldId: "country",
      type: "select",
      label: "Country",
      placeholder: "Select a country",
      options: [
        { value: "us", label: "United States" },
        { value: "ca", label: "Canada" },
        { value: "gb", label: "United Kingdom" },
        { value: "de", label: "Germany" },
        { value: "fr", label: "France" },
        { value: "nl", label: "Netherlands" },
        { value: "se", label: "Sweden" },
        { value: "jp", label: "Japan" },
        { value: "au", label: "Australia" },
        { value: "br", label: "Brazil" },
      ],
      required: true,
      requiredMessage: "Please choose a country",
    },
  ],
};

export default function ShippingForm({ onSubmit }: BenchFormProps) {
  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
