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

const schema = z
  .object({
    fullName: z
      .string()
      .min(1, "Full name is required")
      .min(2, "Full name must be at least 2 characters"),
    email: z
      .string()
      .min(1, "Email is required")
      .pipe(z.email("Enter a valid email")),
    password: z
      .string()
      .min(1, "Password is required")
      .min(8, "Password must be at least 8 characters")
      .regex(
        /(?=.*[A-Za-z])(?=.*\d)/,
        "Password must contain a letter and a number"
      ),
    confirmPassword: z.string().min(1, "Please confirm your password"),
    acceptTerms: z
      .boolean()
      .refine((accepted) => accepted, "You must accept the terms"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export default function SignupForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="fullName">Full name</label>
        <input id="fullName" {...register("fullName")} />
        <Alert message={errors.fullName?.message} />
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" {...register("email")} />
        <Alert message={errors.email?.message} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          {...register("password", { deps: "confirmPassword" })}
        />
        <Alert message={errors.password?.message} />
      </div>
      <div className="field">
        <label htmlFor="confirmPassword">Confirm password</label>
        <input
          id="confirmPassword"
          type="password"
          {...register("confirmPassword")}
        />
        <Alert message={errors.confirmPassword?.message} />
      </div>
      <div className="field">
        <label htmlFor="acceptTerms" className="option">
          <input
            id="acceptTerms"
            type="checkbox"
            {...register("acceptTerms")}
          />
          I accept the terms
        </label>
        <Alert message={errors.acceptTerms?.message} />
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
