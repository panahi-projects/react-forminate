import { DynamicForm, type FormTheme } from "react-forminate";
import { twMerge } from "tailwind-merge";
import { schema } from "./schema";
import "./tailwind.css";

const control =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-xs outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-500/20";

// No default styles: every class on the page is a Tailwind one.
const theme: FormTheme = {
  unstyled: true,
  mergeClassNames: twMerge,
  classNames: {
    form: "mx-auto max-w-2xl rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-200",
    fields: "grid gap-x-6 gap-y-2 sm:grid-cols-2",
    container: "flex flex-col gap-1.5",
    label: "text-sm font-medium text-slate-700",
    required: "ml-0.5 text-rose-500",
    description: "text-xs text-slate-500",
    error: "min-h-4 text-xs font-medium text-rose-600",
    errorPlaceholder: "min-h-4",
    input: control,
    inputError: "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20",
    options: "flex flex-wrap gap-4",
    option: "flex cursor-pointer items-center gap-2 text-sm text-slate-700",
    optionInput: "size-4 accent-indigo-600",
    submitContainer: "mt-6",
    submit:
      "w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50",
    tag: "flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700",
    tagRemove: "text-indigo-400 hover:text-indigo-700",
    chevron: "ml-auto text-[10px] text-slate-400",
    placeholder: "text-slate-400",
    dropdown:
      "absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg",
    searchInput:
      "w-full border-b border-slate-200 px-3 py-2 text-sm outline-none",
    dropdownOption:
      "cursor-pointer px-3 py-2 text-sm hover:bg-slate-50 data-focused:bg-slate-100 aria-selected:font-medium aria-selected:text-indigo-600",
  },
  // Per type, in place of the classes above.
  fields: {
    multiSelect: {
      input: `${control} flex min-h-10 cursor-pointer flex-wrap items-center gap-1.5 py-1.5`,
    },
    textarea: {
      container: "flex flex-col gap-1.5 sm:col-span-2",
      input: `${control} min-h-24`,
    },
  },
};

const Tailwind = () => (
  <DynamicForm formData={{ ...schema, options: { theme } }} />
);

export default Tailwind;
