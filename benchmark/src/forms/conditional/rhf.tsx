import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import type { BenchFormProps } from "../../bench-types";
import "../form.css";

const Alert = ({ message }: { message?: string }) =>
  message && (
    <p role="alert" className="error">
      {message}
    </p>
  );

const STATUSES = [
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
  { value: "student", label: "Student" },
  { value: "unemployed", label: "Unemployed" },
];

// Hidden fields are unregistered (shouldUnregister), so they arrive as undefined.
const schema = z.object({
  fullName: z
    .string()
    .min(1, "Full name is required")
    .min(2, "Full name must be at least 2 characters"),
  employmentStatus: z.string().min(1, "Please select your employment status"),
  companyName: z.string().min(1, "Company name is required").optional(),
  jobTitle: z.string().min(1, "Job title is required").optional(),
  university: z.string().min(1, "University is required").optional(),
  portfolioUrl: z.url("Enter a valid URL").or(z.literal("")),
});

export default function ConditionalForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    shouldUnregister: true,
    defaultValues: {
      fullName: "",
      employmentStatus: "",
      companyName: "",
      jobTitle: "",
      university: "",
      portfolioUrl: "",
    },
  });
  const employmentStatus = useWatch({ control, name: "employmentStatus" });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="fullName">Full name</label>
        <input id="fullName" {...register("fullName")} />
        <Alert message={errors.fullName?.message} />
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
              <input
                type="radio"
                value={value}
                {...register("employmentStatus")}
              />
              {label}
            </label>
          ))}
        </div>
        <Alert message={errors.employmentStatus?.message} />
      </div>
      {employmentStatus === "employed" && (
        <>
          <div className="field">
            <label htmlFor="companyName">Company name</label>
            <input id="companyName" {...register("companyName")} />
            <Alert message={errors.companyName?.message} />
          </div>
          <div className="field">
            <label htmlFor="jobTitle">Job title</label>
            <input id="jobTitle" {...register("jobTitle")} />
            <Alert message={errors.jobTitle?.message} />
          </div>
        </>
      )}
      {employmentStatus === "student" && (
        <div className="field">
          <label htmlFor="university">University</label>
          <input id="university" {...register("university")} />
          <Alert message={errors.university?.message} />
        </div>
      )}
      <div className="field">
        <label htmlFor="portfolioUrl">Portfolio URL</label>
        <input id="portfolioUrl" type="url" {...register("portfolioUrl")} />
        <Alert message={errors.portfolioUrl?.message} />
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
