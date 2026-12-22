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

const schema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .pipe(z.email("Enter a valid email")),
  password: z
    .string()
    .min(1, "Password is required")
    .min(8, "Password must be at least 8 characters"),
  rememberMe: z.boolean(),
});

export default function LoginForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", rememberMe: false },
  });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" {...register("email")} />
        <Alert message={errors.email?.message} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" type="password" {...register("password")} />
        <Alert message={errors.password?.message} />
      </div>
      <div className="field">
        <label htmlFor="rememberMe" className="option">
          <input id="rememberMe" type="checkbox" {...register("rememberMe")} />
          Remember me
        </label>
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
