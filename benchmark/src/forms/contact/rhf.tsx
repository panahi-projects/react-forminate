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

const SUBJECTS = [
  { value: "general", label: "General question" },
  { value: "support", label: "Technical support" },
  { value: "sales", label: "Sales" },
  { value: "feedback", label: "Feedback" },
];

const schema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z
    .string()
    .min(1, "Email is required")
    .pipe(z.email("Enter a valid email")),
  subject: z.string().min(1, "Please choose a subject"),
  message: z
    .string()
    .min(1, "Message is required")
    .min(20, "Message must be at least 20 characters")
    .max(500, "Message must be at most 500 characters"),
});

export default function ContactForm({ onSubmit }: BenchFormProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", subject: "", message: "" },
  });

  return (
    <form noValidate className="bench-form" onSubmit={handleSubmit(onSubmit)}>
      <div className="field">
        <label htmlFor="name">Name</label>
        <input id="name" {...register("name")} />
        <Alert message={errors.name?.message} />
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" type="email" {...register("email")} />
        <Alert message={errors.email?.message} />
      </div>
      <div className="field">
        <label htmlFor="subject">Subject</label>
        <select id="subject" {...register("subject")}>
          <option value="">Select a subject</option>
          {SUBJECTS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Alert message={errors.subject?.message} />
      </div>
      <div className="field">
        <label htmlFor="message">Message</label>
        <textarea id="message" {...register("message")} />
        <Alert message={errors.message?.message} />
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
