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

export default function LargeForm({
  onSubmit,
  fieldCount = 50,
}: BenchFormProps) {
  const numbers = Array.from({ length: fieldCount }, (_, i) => i + 1);
  const schema = z.object(
    Object.fromEntries<z.ZodString>(
      numbers.map((n) => [
        `field${n}`,
        z
          .string()
          .min(1, `Field ${n} is required`)
          .min(2, `Field ${n} must be at least 2 characters`),
      ])
    )
  );
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(numbers.map((n) => [`field${n}`, ""])),
  });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      {numbers.map((n) => (
        <div key={n} className="field">
          <label htmlFor={`field${n}`}>Field {n}</label>
          <input id={`field${n}`} {...register(`field${n}`)} />
          <Alert message={errors[`field${n}`]?.message} />
        </div>
      ))}
      <button type="submit">Submit</button>
    </form>
  );
}
