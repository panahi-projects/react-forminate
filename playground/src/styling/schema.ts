import type { FormDataCollectionType } from "react-forminate";

// Every styling page renders this same schema. Only the theme differs.
export const schema: FormDataCollectionType = {
  formId: "styling",
  fields: [
    { fieldId: "name", type: "text", label: "Name", required: true },
    {
      fieldId: "email",
      type: "email",
      label: "Email",
      placeholder: "ada@example.com",
      required: true,
      validation: [{ type: "email" }],
    },
    { fieldId: "birthDate", type: "date", label: "Birth date" },
    {
      fieldId: "country",
      type: "select",
      label: "Country",
      placeholder: "Choose one",
      options: ["Germany", "Iran", "Japan"],
    },
    {
      fieldId: "plan",
      type: "radio",
      label: "Plan",
      required: true,
      options: ["Free", "Pro", "Team"],
    },
    {
      fieldId: "topics",
      type: "checkbox",
      label: "Topics",
      layout: "inline",
      options: ["Design", "Code", "Data"],
    },
    {
      fieldId: "skills",
      type: "multiSelect",
      label: "Skills",
      placeholder: "Pick any",
      options: ["React", "TypeScript", "CSS", "GraphQL"],
      _defaultValue: ["React", "CSS"],
    },
    {
      fieldId: "bio",
      type: "textarea",
      label: "Bio",
      description: "A few words about you.",
    },
    {
      fieldId: "terms",
      type: "checkbox",
      description: "I accept the terms",
      required: true,
      requiredMessage: "You must accept the terms.",
    },
  ],
};
