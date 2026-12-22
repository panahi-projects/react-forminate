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

const STATUSES = [
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
  { value: "student", label: "Student" },
  { value: "unemployed", label: "Unemployed" },
];

const ApplicationSchema = Yup.object({
  fullName: Yup.string()
    .required("Full name is required")
    .min(2, "Full name must be at least 2 characters"),
  employmentStatus: Yup.string().required(
    "Please select your employment status"
  ),
  companyName: Yup.string().when("employmentStatus", {
    is: "employed",
    then: (schema) => schema.required("Company name is required"),
  }),
  jobTitle: Yup.string().when("employmentStatus", {
    is: "employed",
    then: (schema) => schema.required("Job title is required"),
  }),
  university: Yup.string().when("employmentStatus", {
    is: "student",
    then: (schema) => schema.required("University is required"),
  }),
  portfolioUrl: Yup.string().url("Enter a valid URL"),
});

export default function ConditionalForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{
        fullName: "",
        employmentStatus: "",
        companyName: "",
        jobTitle: "",
        university: "",
        portfolioUrl: "",
      }}
      validationSchema={ApplicationSchema}
      onSubmit={onSubmit}
    >
      {({ values }) => (
        <Form noValidate className="bench-form">
          <div className="field">
            <label htmlFor="fullName">Full name</label>
            <Field id="fullName" name="fullName" />
            <ErrorMessage name="fullName" component={Alert} />
          </div>
          <div className="field">
            <div id="employmentStatus-label">Employment status</div>
            <div
              role="radiogroup"
              aria-labelledby="employmentStatus-label"
              className="options"
            >
              {STATUSES.map(({ value, label }) => (
                <label key={value} className="option">
                  <Field type="radio" name="employmentStatus" value={value} />
                  {label}
                </label>
              ))}
            </div>
            <ErrorMessage name="employmentStatus" component={Alert} />
          </div>
          {values.employmentStatus === "employed" && (
            <>
              <div className="field">
                <label htmlFor="companyName">Company name</label>
                <Field id="companyName" name="companyName" />
                <ErrorMessage name="companyName" component={Alert} />
              </div>
              <div className="field">
                <label htmlFor="jobTitle">Job title</label>
                <Field id="jobTitle" name="jobTitle" />
                <ErrorMessage name="jobTitle" component={Alert} />
              </div>
            </>
          )}
          {values.employmentStatus === "student" && (
            <div className="field">
              <label htmlFor="university">University</label>
              <Field id="university" name="university" />
              <ErrorMessage name="university" component={Alert} />
            </div>
          )}
          <div className="field">
            <label htmlFor="portfolioUrl">Portfolio URL</label>
            <Field id="portfolioUrl" name="portfolioUrl" type="url" />
            <ErrorMessage name="portfolioUrl" component={Alert} />
          </div>
          <button type="submit">Submit</button>
        </Form>
      )}
    </Formik>
  );
}
