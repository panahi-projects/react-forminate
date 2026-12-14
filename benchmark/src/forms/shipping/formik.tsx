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

const COUNTRIES = [
  { value: "us", label: "United States" },
  { value: "ca", label: "Canada" },
  { value: "gb", label: "United Kingdom" },
  { value: "de", label: "Germany" },
  { value: "fr", label: "France" },
  { value: "nl", label: "Netherlands" },
  { value: "se", label: "Sweden" },
  { value: "jp", label: "Japan" },
  { value: "au", label: "Australia" },
  { value: "br", label: "Brazil" },
];

const ShippingSchema = Yup.object({
  firstName: Yup.string().required("First name is required"),
  lastName: Yup.string().required("Last name is required"),
  email: Yup.string()
    .required("Email is required")
    .email("Enter a valid email"),
  phone: Yup.string()
    .required("Phone is required")
    .matches(/^\+?[0-9 ]{7,15}$/, "Enter a valid phone number"),
  address1: Yup.string().required("Address is required"),
  city: Yup.string().required("City is required"),
  region: Yup.string().required("State / Region is required"),
  postalCode: Yup.string()
    .required("Postal code is required")
    .matches(/^\d{5}$/, "Postal code must be 5 digits"),
  country: Yup.string().required("Please choose a country"),
});

export default function ShippingForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{
        firstName: "",
        lastName: "",
        email: "",
        phone: "",
        address1: "",
        address2: "",
        city: "",
        region: "",
        postalCode: "",
        country: "",
      }}
      validationSchema={ShippingSchema}
      onSubmit={onSubmit}
    >
      <Form noValidate className="bench-form">
        <div className="field">
          <label htmlFor="firstName">First name</label>
          <Field id="firstName" name="firstName" />
          <ErrorMessage name="firstName" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="lastName">Last name</label>
          <Field id="lastName" name="lastName" />
          <ErrorMessage name="lastName" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <Field id="email" name="email" type="email" />
          <ErrorMessage name="email" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="phone">Phone</label>
          <Field id="phone" name="phone" type="tel" />
          <ErrorMessage name="phone" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="address1">Address line 1</label>
          <Field id="address1" name="address1" />
          <ErrorMessage name="address1" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="address2">Address line 2</label>
          <Field id="address2" name="address2" />
        </div>
        <div className="field">
          <label htmlFor="city">City</label>
          <Field id="city" name="city" />
          <ErrorMessage name="city" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="region">State / Region</label>
          <Field id="region" name="region" />
          <ErrorMessage name="region" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="postalCode">Postal code</label>
          <Field id="postalCode" name="postalCode" />
          <ErrorMessage name="postalCode" component={Alert} />
        </div>
        <div className="field">
          <label htmlFor="country">Country</label>
          <Field as="select" id="country" name="country">
            <option value="">Select a country</option>
            {COUNTRIES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Field>
          <ErrorMessage name="country" component={Alert} />
        </div>
        <button type="submit">Submit</button>
      </Form>
    </Formik>
  );
}
