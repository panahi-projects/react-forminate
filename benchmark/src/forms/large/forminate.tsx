import { useMemo } from "react";
import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import type { BenchFormProps } from "../../bench-types";

const createFormData = (fieldCount: number): FormDataCollectionType => ({
  formId: "large",
  fields: Array.from({ length: fieldCount }, (_, index) => {
    const i = index + 1;
    return {
      fieldId: `field${i}`,
      type: "text",
      label: `Field ${i}`,
      required: true,
      requiredMessage: `Field ${i} is required`,
      validation: [
        { minLength: 2, message: `Field ${i} must be at least 2 characters` },
      ],
    };
  }),
});

export default function LargeForm({
  onSubmit,
  fieldCount = 50,
}: BenchFormProps) {
  const formData = useMemo(() => createFormData(fieldCount), [fieldCount]);

  return (
    <DynamicForm
      formData={formData}
      onSubmit={(values, isValid) => {
        if (isValid) onSubmit(values);
      }}
    />
  );
}
