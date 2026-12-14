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

const SUBJECTS = [
  { value: "general", label: "General question" },
  { value: "support", label: "Technical support" },
  { value: "sales", label: "Sales" },
  { value: "feedback", label: "Feedback" },
];

const ContactSchema = Yup.object({
  name: Yup.string().required("Name is required"),
  email: Yup.string()
    .required("Email is required")
    .email("Enter a valid email"),
  subject: Yup.string().required("Please choose a subject"),
  message: Yup.string()
    .required("Message is required")
    .min(20, "Message must be at least 20 characters")
    .max(500, "Message must be at most 500 characters"),
});

export default function ContactForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{ name: "", email: "", subject: "", message: "" }}
      validationSchema={ContactSchema}
      onSubmit={onSubmit}
    >
      <Form noValidate className="bench-form">
        <div className="field">
          <label htmlFor="name">Name</label>
          <Field id="name" name="name" />
          <ErrorMessage name="name" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <Field id="email" name="email" type="email" />
          <ErrorMessage name="email" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="subject">Subject</label>
          <Field as="select" id="subject" name="subject">
            <option value="">Select a subject</option>
            {SUBJECTS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Field>
          <ErrorMessage name="subject" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="message">Message</label>
          <Field as="textarea" id="message" name="message" />
          <ErrorMessage name="message" component={Alert} />
        </div>
        <button type="submit">Submit</button>
      </Form>
    </Formik>
  );
}
