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

const GENDERS = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
  { value: "none", label: "Prefer not to say" },
];

const INTERESTS = [
  { value: "design", label: "Design" },
  { value: "engineering", label: "Engineering" },
  { value: "product", label: "Product" },
  { value: "marketing", label: "Marketing" },
  { value: "sales", label: "Sales" },
  { value: "support", label: "Support" },
];

const ProfileSchema = Yup.object({
  username: Yup.string()
    .required("Username is required")
    .matches(
      /^[a-z0-9_]{3,20}$/,
      "3–20 lowercase letters, numbers or underscores"
    ),
  birthDate: Yup.string().required("Date of birth is required"),
  gender: Yup.string().required("Please select an option"),
  interests: Yup.array().min(1, "Pick at least one interest"),
  bio: Yup.string().max(200, "Bio must be at most 200 characters"),
});

export default function ProfileForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{
        username: "",
        birthDate: "",
        gender: "",
        interests: [] as string[],
        newsletter: "monthly",
        bio: "",
      }}
      validationSchema={ProfileSchema}
      onSubmit={onSubmit}
    >
      <Form noValidate className="bench-form">
        <div className="field">
          <label htmlFor="username">Username</label>
          <Field id="username" name="username" />
          <ErrorMessage name="username" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="birthDate">Date of birth</label>
          <Field id="birthDate" name="birthDate" type="date" />
          <ErrorMessage name="birthDate" component={Alert} />
        </div>
        <div className="field">
          <div id="gender-label">Gender</div>
          <div
            role="radiogroup"
            aria-labelledby="gender-label"
            className="options"
          >
            {GENDERS.map(({ value, label }) => (
              <label key={value} className="option">
                <Field type="radio" name="gender" value={value} />
                {label}
              </label>
            ))}
          </div>
          <ErrorMessage name="gender" component={Alert} />
        </div>
        <div className="field">
          <div id="interests-label">Interests</div>
          <div
            role="group"
            aria-labelledby="interests-label"
            className="options"
          >
            {INTERESTS.map(({ value, label }) => (
              <label key={value} className="option">
                <Field type="checkbox" name="interests" value={value} />
                {label}
              </label>
            ))}
          </div>
          <ErrorMessage name="interests" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="newsletter">Newsletter</label>
          <Field as="select" id="newsletter" name="newsletter">
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="never">Never</option>
          </Field>
        </div>
        <div className="field">
          <label htmlFor="bio">Bio</label>
          <Field as="textarea" id="bio" name="bio" />
          <ErrorMessage name="bio" component={Alert} />
        </div>
        <button type="submit">Submit</button>
      </Form>
    </Formik>
  );
}
