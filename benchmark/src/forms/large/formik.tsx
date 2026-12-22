import { ErrorMessage, Field, Form, Formik } from "formik";
import type { PropsWithChildren } from "react";
import * as Yup from "yup";
import type { BenchFormProps } from "../../bench-types";
import "../form.css";

const Alert = ({ children }: PropsWithChildren) => (
  <p role="alert" className="error">
    {children}
  </p>
);

export default function LargeForm({
  onSubmit,
  fieldCount = 50,
}: BenchFormProps) {
  const numbers = Array.from({ length: fieldCount }, (_, i) => i + 1);
  const initialValues = Object.fromEntries(
    numbers.map((n) => [`field${n}`, ""])
  );
  const schema = Yup.object(
    Object.fromEntries(
      numbers.map((n) => [
        `field${n}`,
        Yup.string()
          .required(`Field ${n} is required`)
          .min(2, `Field ${n} must be at least 2 characters`),
      ])
    )
  );

  return (
    <Formik
      initialValues={initialValues}
      validationSchema={schema}
      onSubmit={onSubmit}
    >
      <Form noValidate className="bench-form">
        {numbers.map((n) => (
          <div key={n} className="field">
            <label htmlFor={`field${n}`}>Field {n}</label>
            <Field id={`field${n}`} name={`field${n}`} />
            <ErrorMessage name={`field${n}`} component={Alert} />
          </div>
        ))}
        <button type="submit">Submit</button>
      </Form>
    </Formik>
  );
}
