import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import type { BenchFormProps } from "../../bench-types";
import { CITIES_BY_COUNTRY, COUNTRIES } from "./data";
import "../form.css";

const Alert = ({ message }: { message?: string }) =>
  message && (
    <p role="alert" className="error">
      {message}
    </p>
  );

const schema = z.object({
  country: z.string().min(1, "Please choose a country"),
  city: z.string().min(1, "Please choose a city"),
  postalCode: z
    .string()
    .min(1, "Postal code is required")
    .regex(/^[A-Za-z0-9 -]{3,10}$/, "Enter a valid postal code"),
});

export default function DependentForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { country: "", city: "", postalCode: "" },
  });
  const country = useWatch({ control, name: "country" });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="country">Country</label>
        <select
          id="country"
          {...register("country", { onChange: () => setValue("city", "") })}
        >
          <option value="">Select a country</option>
          {COUNTRIES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Alert message={errors.country?.message} />
      </div>
      <div className="field">
        <label htmlFor="city">City</label>
        <select id="city" {...register("city")}>
          <option value="">Select a city</option>
          {(CITIES_BY_COUNTRY[country] ?? []).map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
        <Alert message={errors.city?.message} />
      </div>
      <div className="field">
        <label htmlFor="postalCode">Postal code</label>
        <input id="postalCode" {...register("postalCode")} />
        <Alert message={errors.postalCode?.message} />
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
