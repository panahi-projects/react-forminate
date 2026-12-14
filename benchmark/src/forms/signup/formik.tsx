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

const SignupSchema = Yup.object({
  fullName: Yup.string()
    .required("Full name is required")
    .min(2, "Full name must be at least 2 characters"),
  email: Yup.string()
    .required("Email is required")
    .email("Enter a valid email"),
  password: Yup.string()
    .required("Password is required")
    .min(8, "Password must be at least 8 characters")
    .matches(
      /(?=.*[A-Za-z])(?=.*\d)/,
      "Password must contain a letter and a number"
    ),
  confirmPassword: Yup.string()
    .required("Please confirm your password")
    .oneOf([Yup.ref("password")], "Passwords do not match"),
  acceptTerms: Yup.boolean().oneOf([true], "You must accept the terms"),
});

export default function SignupForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{
        fullName: "",
        email: "",
        password: "",
        confirmPassword: "",
        acceptTerms: false,
      }}
      validationSchema={SignupSchema}
      onSubmit={onSubmit}
    >
      <Form noValidate className="bench-form">
        <div className="field">
          <label htmlFor="fullName">Full name</label>
          <Field id="fullName" name="fullName" />
          <ErrorMessage name="fullName" component={Alert} />
        </div>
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
          <label htmlFor="confirmPassword">Confirm password</label>
          <Field id="confirmPassword" name="confirmPassword" type="password" />
          <ErrorMessage name="confirmPassword" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="acceptTerms" className="option">
            <Field id="acceptTerms" name="acceptTerms" type="checkbox" />I
            accept the terms
          </label>
          <ErrorMessage name="acceptTerms" component={Alert} />
        </div>
        <button type="submit">Submit</button>
      </Form>
    </Formik>
  );
}
