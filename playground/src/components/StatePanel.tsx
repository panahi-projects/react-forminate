import { useFormErrors, useFormValues } from "react-forminate";

export interface Submission {
  isValid: boolean;
  values: Record<string, unknown>;
  at: string;
}

// Make File objects and long data-URLs readable in the JSON view.
const replacer = (_key: string, value: unknown) => {
  if (typeof File !== "undefined" && value instanceof File) {
    return `File(${value.name}, ${value.size} bytes)`;
  }
  if (typeof value === "string" && value.length > 80) {
    return `${value.slice(0, 60)}… (${value.length} chars)`;
  }
  return value;
};

const Json = ({ value }: { value: unknown }) => (
  <pre className="json">{JSON.stringify(value, replacer, 2)}</pre>
);

export const StatePanel = ({
  formId,
  submission,
}: {
  formId: string;
  submission: Submission | null;
}) => {
  const values = useFormValues(formId);
  const errors = useFormErrors(formId);

  return (
    <aside className="state-panel card">
      <h3>Live values</h3>
      <Json value={values} />
      <h3>Errors</h3>
      {Object.keys(errors).length ? (
        <Json value={errors} />
      ) : (
        <p className="muted">No errors</p>
      )}
      <h3>Last submit</h3>
      {submission ? (
        <>
          <p className={submission.isValid ? "ok" : "bad"}>
            {submission.isValid ? "Valid" : "Invalid"} · {submission.at}
          </p>
          <Json value={submission.values} />
        </>
      ) : (
        <p className="muted">Not submitted yet</p>
      )}
    </aside>
  );
};
