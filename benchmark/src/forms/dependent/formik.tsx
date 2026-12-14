import { ErrorMessage, Field, Form, Formik } from "formik";
import type { ChangeEvent, PropsWithChildren } from "react";
import * as Yup from "yup";
import type { BenchFormProps } from "../../bench-types";
import { CITIES_BY_COUNTRY, COUNTRIES } from "./data";
import "../form.css";

const Alert = ({ children }: PropsWithChildren) => (
  <p role="alert" className="error">
    {children}
  </p>
);

const DeliverySchema = Yup.object({
  country: Yup.string().required("Please choose a country"),
  city: Yup.string().required("Please choose a city"),
  postalCode: Yup.string()
    .required("Postal code is required")
    .matches(/^[A-Za-z0-9 -]{3,10}$/, "Enter a valid postal code"),
});

export default function DependentForm({ onSubmit }: BenchFormProps) {
  return (
    <Formik
      initialValues={{ country: "", city: "", postalCode: "" }}
      validationSchema={DeliverySchema}
      onSubmit={onSubmit}
    >
      {({ values, handleChange, setFieldValue }) => (
        <Form noValidate className="bench-form">
          <div className="field">
            <label htmlFor="country">Country</label>
            <Field
              as="select"
              id="country"
              name="country"
              onChange={(e: ChangeEvent<HTMLSelectElement>) => {
                handleChange(e);
                setFieldValue("city", "");
              }}
            >
              <option value="">Select a country</option>
              {COUNTRIES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Field>
            <ErrorMessage name="country" component={Alert} />
          </div>
          <div className="field">
            <label htmlFor="city">City</label>
            <Field as="select" id="city" name="city">
              <option value="">Select a city</option>
              {(CITIES_BY_COUNTRY[values.country] ?? []).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </Field>
            <ErrorMessage name="city" component={Alert} />
          </div>
          <div className="field">
            <label htmlFor="postalCode">Postal code</label>
            <Field id="postalCode" name="postalCode" />
            <ErrorMessage name="postalCode" component={Alert} />
          </div>
          <button type="submit">Submit</button>
        </Form>
      )}
    </Formik>
  );
}
