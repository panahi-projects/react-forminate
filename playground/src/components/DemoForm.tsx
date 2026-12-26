import { useState, type ReactNode } from "react";
import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import { StatePanel, type Submission } from "./StatePanel";

interface DemoFormProps {
  schema: FormDataCollectionType;
  isLoading?: boolean;
  onSubmit?: (values: Record<string, unknown>, isValid: boolean) => unknown;
  /** Rendered above the form, inside the same card. */
  toolbar?: ReactNode;
}

export const DemoForm = ({
  schema,
  isLoading,
  onSubmit,
  toolbar,
}: DemoFormProps) => {
  const [submission, setSubmission] = useState<Submission | null>(null);

  return (
    <div className="demo-grid">
      <div className="card">
        {toolbar}
        <DynamicForm
          formId={schema.formId}
          formData={schema}
          isLoading={isLoading}
          onSubmit={(values, isValid) => {
            setSubmission({
              isValid,
              values,
              at: new Date().toLocaleTimeString(),
            });
            return onSubmit?.(values, isValid);
          }}
        />
      </div>
      <StatePanel formId={schema.formId} submission={submission} />
    </div>
  );
};
