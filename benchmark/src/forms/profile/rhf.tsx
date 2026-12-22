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

const schema = z.object({
  username: z
    .string()
    .min(1, "Username is required")
    .regex(
      /^[a-z0-9_]{3,20}$/,
      "3–20 lowercase letters, numbers or underscores"
    ),
  birthDate: z.string().min(1, "Date of birth is required"),
  gender: z.string().min(1, "Please select an option"),
  interests: z.array(z.string()).min(1, "Pick at least one interest"),
  newsletter: z.string(),
  bio: z.string().max(200, "Bio must be at most 200 characters"),
});

export default function ProfileForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      username: "",
      birthDate: "",
      gender: "",
      interests: [],
      newsletter: "monthly",
      bio: "",
    },
  });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" {...register("username")} />
        <Alert message={errors.username?.message} />
      </div>
      <div className="field">
        <label htmlFor="birthDate">Date of birth</label>
        <input id="birthDate" type="date" {...register("birthDate")} />
        <Alert message={errors.birthDate?.message} />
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
              <input type="radio" value={value} {...register("gender")} />
              {label}
            </label>
          ))}
        </div>
        <Alert message={errors.gender?.message} />
      </div>
      <div className="field">
        <div id="interests-label">Interests</div>
        <div role="group" aria-labelledby="interests-label" className="options">
          {INTERESTS.map(({ value, label }) => (
            <label key={value} className="option">
              <input type="checkbox" value={value} {...register("interests")} />
              {label}
            </label>
          ))}
        </div>
        <Alert message={errors.interests?.message} />
      </div>
      <div className="field">
        <label htmlFor="newsletter">Newsletter</label>
        <select id="newsletter" {...register("newsletter")}>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="never">Never</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="bio">Bio</label>
        <textarea id="bio" {...register("bio")} />
        <Alert message={errors.bio?.message} />
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
