import { DynamicForm, type FormTheme } from "react-forminate";
import { schema } from "./schema";
import "./tailwind-layered.css";

// The default look, adjusted with a few utilities.
const theme: FormTheme = {
  classNames: {
    form: "mx-auto max-w-xl",
    label: "font-semibold text-emerald-900",
    input:
      "rounded-full border-emerald-300 px-5 focus:border-emerald-600 aria-invalid:border-red-500",
    submit: "rounded-full bg-emerald-600 px-8 hover:bg-emerald-700",
  },
  fields: { textarea: { input: "rounded-3xl px-5" } },
};

const TailwindLayered = () => (
  <DynamicForm formData={{ ...schema, options: { theme } }} />
);

export default TailwindLayered;
