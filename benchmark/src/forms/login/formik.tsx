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

const LoginSchema = Yup.object({
  email: Yup.string()
    .required("Email is required")
    .email("Enter a valid email"),
  password: Yup.string()
    .required("Password is required")
    .min(8, "Password must be at least 8 characters"),
});

export default function LoginForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{ email: "", password: "", rememberMe: false }}
      validationSchema={LoginSchema}
      onSubmit={onSubmit}
    >
      <Form noValidate className="bench-form">
        <div className="field">
          <label htmlFor="email">Email</label>
          <Field id="email" name="email" type="email" />
          <ErrorMessage name="email" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <Field id="password" name="password" type="password" />
          <ErrorMessage name="password" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="rememberMe" className="option">
            <Field id="rememberMe" name="rememberMe" type="checkbox" />
            Remember me
          </label>
        </div>
        <button type="submit">Submit</button>
      </Form>
    </Formik>
  );
}
