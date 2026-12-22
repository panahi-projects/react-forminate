import {
  DynamicForm,
  FormThemeProvider,
  registerField,
  useClassNames,
  useField,
  type FormTheme,
  type SelectFieldType,
} from "react-forminate";
import { twMerge } from "tailwind-merge";
import { schema } from "./schema";
import { Button, Checkbox, Input, Select, Textarea } from "./shadcn-ui";
import "./shadcn.css";

const theme: FormTheme = {
  unstyled: true,
  mergeClassNames: twMerge,
  components: {
    // These take the props of the native control, so they fit as they are.
    input: Input,
    textarea: Textarea,
    button: Button,
    // Radix reports the new state instead of an event.
    checkbox: ({ checked, onChange, value, type: _type, ...props }) => (
      <Checkbox
        {...props}
        checked={checked}
        onCheckedChange={(next) =>
          onChange({ target: { checked: next === true, value } })
        }
      />
    ),
  },
  classNames: {
    form: "mx-auto max-w-md text-foreground",
    fields: "grid gap-2",
    container: "grid gap-2",
    label: "text-sm leading-none font-medium",
    description: "text-sm text-muted-foreground",
    error: "min-h-5 text-sm text-destructive",
    errorPlaceholder: "min-h-5",
    options: "flex flex-wrap gap-4",
    option: "flex items-center gap-2 text-sm",
    optionInput: "accent-primary",
    submitContainer: "mt-6",
    input:
      "flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-input px-3 py-1 text-sm shadow-xs",
    tag: "flex gap-1 rounded-sm bg-accent px-1.5 text-xs leading-5",
    chevron: "ml-auto text-[10px]",
    dropdown:
      "absolute z-10 mt-1 w-full rounded-md border border-input bg-background p-1 shadow-md",
    searchInput: "w-full px-2 py-1.5 text-sm outline-none",
    dropdownOption:
      "rounded-sm px-2 py-1.5 text-sm hover:bg-accent data-focused:bg-accent",
  },
  // The components bring their own look; `input` above is for multiSelect.
  fields: Object.fromEntries(
    ["text", "email", "date", "textarea"].map((type) => [type, { input: "" }])
  ),
};

// Radix's select has its own structure, so it replaces the field type.
const SelectField = (props: SelectFieldType) => {
  const { fieldId, fieldValue, eventHandlers, setValue } =
    useField<SelectFieldType>(props);
  const cn = useClassNames(props);
  return (
    <Select
      placeholder={props.placeholder}
      value={fieldValue as string}
      onValueChange={(value) => setValue(fieldId, value)}
      items={(props.options ?? []).map((option) =>
        typeof option === "string"
          ? { value: option, label: option }
          : { value: String(option.value), label: String(option.label) }
      )}
      trigger={{
        id: fieldId,
        className: cn("input"),
        "aria-invalid": props["aria-invalid"],
        onFocus: eventHandlers.htmlHandlers.onFocus as never,
        onBlur: eventHandlers.htmlHandlers.onBlur as never,
      }}
    />
  );
};
registerField("select", SelectField);

const Shadcn = () => (
  <FormThemeProvider theme={theme}>
    <DynamicForm formData={schema} />
  </FormThemeProvider>
);

export default Shadcn;
