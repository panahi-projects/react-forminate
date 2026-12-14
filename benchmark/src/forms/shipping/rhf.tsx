import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { BenchFormProps } from "../../bench-types";
import "../form.css";

const Alert = ({ message }: { message?: string }) =>
  message && (
    <p role="alert" className="error">
      {message}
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

const schema = z.object({
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  email: z
    .string()
    .min(1, "Email is required")
    .pipe(z.email("Enter a valid email")),
  phone: z
    .string()
    .min(1, "Phone is required")
    .regex(/^\+?[0-9 ]{7,15}$/, "Enter a valid phone number"),
  address1: z.string().min(1, "Address is required"),
  address2: z.string(),
  city: z.string().min(1, "City is required"),
  region: z.string().min(1, "State / Region is required"),
  postalCode: z
    .string()
    .min(1, "Postal code is required")
    .regex(/^\d{5}$/, "Postal code must be 5 digits"),
  country: z.string().min(1, "Please choose a country"),
});

export default function ShippingForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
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
    },
  });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="firstName">First name</label>
        <input id="firstName" {...register("firstName")} />
        <Alert message={errors.firstName?.message} />
      </div>
      <div className="field">
        <label htmlFor="lastName">Last name</label>
        <input id="lastName" {...register("lastName")} />
        <Alert message={errors.lastName?.message} />
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" {...register("email")} />
        <Alert message={errors.email?.message} />
      </div>
      <div className="field">
        <label htmlFor="phone">Phone</label>
        <input id="phone" type="tel" {...register("phone")} />
        <Alert message={errors.phone?.message} />
      </div>
      <div className="field">
        <label htmlFor="address1">Address line 1</label>
        <input id="address1" {...register("address1")} />
        <Alert message={errors.address1?.message} />
      </div>
      <div className="field">
        <label htmlFor="address2">Address line 2</label>
        <input id="address2" {...register("address2")} />
      </div>
      <div className="field">
        <label htmlFor="city">City</label>
        <input id="city" {...register("city")} />
        <Alert message={errors.city?.message} />
      </div>
      <div className="field">
        <label htmlFor="region">State / Region</label>
        <input id="region" {...register("region")} />
        <Alert message={errors.region?.message} />
      </div>
      <div className="field">
        <label htmlFor="postalCode">Postal code</label>
        <input id="postalCode" {...register("postalCode")} />
        <Alert message={errors.postalCode?.message} />
      </div>
      <div className="field">
        <label htmlFor="country">Country</label>
        <select id="country" {...register("country")}>
          <option value="">Select a country</option>
          {COUNTRIES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Alert message={errors.country?.message} />
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
