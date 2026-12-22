import "bootstrap/dist/css/bootstrap.min.css";
import { DynamicForm, type FormTheme } from "react-forminate";
import { schema } from "./schema";

const theme: FormTheme = {
  unstyled: true,
  classNames: {
    form: "container",
    fields: "row g-2",
    container: "col-md-6",
    label: "form-label",
    required: "text-danger ms-1",
    input: "form-control",
    inputError: "is-invalid",
    error: "invalid-feedback d-block",
    errorPlaceholder: "invalid-feedback d-block pb-3",
    description: "form-text",
    option: "form-check form-check-inline",
    optionInput: "form-check-input",
    optionLabel: "form-check-label",
    submitContainer: "mt-4",
    submit: "btn btn-primary",
    tag: "badge text-bg-primary d-inline-flex align-items-center",
    tagRemove: "btn-close btn-close-white ms-1",
    chevron: "ms-auto small",
    placeholder: "text-secondary",
    dropdown: "position-absolute w-100 z-1 border rounded bg-body shadow p-2",
    searchInput: "form-control form-control-sm mb-2",
    dropdownOption: "dropdown-item rounded",
  },
  fields: {
    select: { input: "form-select" },
    multiSelect: { input: "form-control d-flex flex-wrap gap-1" },
    textarea: { container: "col-12" },
  },
};

const Bootstrap = () => (
  <DynamicForm formData={{ ...schema, options: { theme } }} />
);

export default Bootstrap;
