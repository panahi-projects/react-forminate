import { useFormActions, type FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const FORM_ID = "control-demo";

const schema: FormDataCollectionType = {
  formId: FORM_ID,
  options: {
    layout: { layoutType: "grid" },
    submit: { visible: false },
  },
  fields: [
    { fieldId: "name", type: "text", label: "Name", required: true },
    {
      fieldId: "email",
      type: "email",
      label: "Email",
      required: true,
      validation: [{ type: "email" }],
    },
    {
      fieldId: "save",
      type: "button",
      text: "Submit (button field)",
      buttonType: "submit",
      variant: "primary",
      gridColumn: 4,
      onClick: (_event, values, isValid) =>
        console.info("[button submit]", { isValid, values }),
    },
    {
      fieldId: "reset",
      type: "button",
      text: "Reset",
      buttonType: "reset",
      variant: "secondary",
      gridColumn: 4,
      onClick: () => console.info("[button reset]"),
    },
    {
      fieldId: "hello",
      type: "button",
      text: "Plain button",
      buttonType: "button",
      variant: "link",
      gridColumn: 4,
      onClick: (_event, values) => alert(`Hello ${values.name || "stranger"}`),
    },
  ],
};

// Lives outside the form: talks to it through the registry by formId.
const ExternalToolbar = () => {
  const actions = useFormActions(FORM_ID);
  const ready = typeof actions.setValue === "function";

  return (
    <div className="toolbar">
      <span className="muted">Outside the form (useFormActions):</span>
      <button
        type="button"
        disabled={!ready}
        onClick={() => {
          actions.setValue("name", "Ada Lovelace");
          actions.setValue("email", "ada@example.com");
        }}
      >
        Fill
      </button>
      <button
        type="button"
        disabled={!ready}
        onClick={async () =>
          alert(`Valid: ${await actions.validateForm(schema)}`)
        }
      >
        Validate
      </button>
      <button
        type="button"
        disabled={!ready}
        onClick={() => actions.resetForm()}
      >
        Reset
      </button>
    </div>
  );
};

const ControlDemo = () => (
  <DemoForm schema={schema} toolbar={<ExternalToolbar />} />
);

export const controlDemo: Demo = {
  id: "control",
  title: "Buttons & external control",
  summary:
    "Button fields (submit, reset, plain) replace the default submit button; a toolbar outside the form fills, validates and resets it by formId.",
  covers: ["button", "submit.visible", "useFormActions(formId)", "resetForm"],
  knownIssues: [
    "An invalid email makes the submit button do nothing: the <form> has no noValidate, so native browser validation cancels the submit before the library runs.",
  ],
  render: () => <ControlDemo />,
};
