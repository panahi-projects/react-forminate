import { useState } from "react";
import {
  DynamicForm,
  useFormActions,
  useFormValues,
  type FormDataCollectionType,
} from "react-forminate";
import { StatePanel } from "../components/StatePanel";
import type { Demo } from "./types";

const addressFields = (prefix: string) => [
  { fieldId: `${prefix}Name`, type: "text", label: "Name", required: true },
  { fieldId: `${prefix}Street`, type: "text", label: "Street", required: true },
  { fieldId: `${prefix}City`, type: "text", label: "City", required: true },
];

const billing: FormDataCollectionType = {
  formId: "billing",
  title: "Billing",
  options: { submit: { visible: false } },
  fields: addressFields("billing"),
};

const shipping: FormDataCollectionType = {
  formId: "shipping",
  title: "Shipping",
  options: { submit: { visible: false } },
  fields: addressFields("shipping"),
};

// Reads one form and writes another, both by formId through the registry.
const Toolbar = () => {
  const billingValues = useFormValues("billing");
  const billingActions = useFormActions("billing");
  const shippingActions = useFormActions("shipping");
  const [result, setResult] = useState("");

  const copy = () => {
    for (const key of ["Name", "Street", "City"]) {
      shippingActions.setValue(
        `shipping${key}`,
        billingValues[`billing${key}`] ?? ""
      );
    }
  };

  const validateBoth = async () => {
    const [a, b] = await Promise.all([
      billingActions.validateForm(billing),
      shippingActions.validateForm(shipping),
    ]);
    setResult(
      `billing: ${a ? "valid" : "invalid"} · shipping: ${b ? "valid" : "invalid"}`
    );
  };

  return (
    <div className="toolbar">
      <button type="button" onClick={copy}>
        Copy billing → shipping
      </button>
      <button type="button" onClick={validateBoth}>
        Validate both forms
      </button>
      {result && <span className="muted">{result}</span>}
    </div>
  );
};

const MultiFormDemo = () => (
  <>
    <Toolbar />
    <div className="two-cols">
      <div className="card">
        <h3>Billing</h3>
        <DynamicForm formId="billing" formData={billing} />
        <StatePanel formId="billing" submission={null} />
      </div>
      <div className="card">
        <h3>Shipping</h3>
        <DynamicForm formId="shipping" formData={shipping} />
        <StatePanel formId="shipping" submission={null} />
      </div>
    </div>
  </>
);

export const multiFormDemo: Demo = {
  id: "multi-form",
  title: "Multiple forms",
  summary:
    "Two independent forms on one page, coordinated from outside through FormRegistryProvider: copy values across and validate both.",
  covers: [
    "FormRegistryProvider",
    "useFormValues(formId)",
    "useFormActions(formId)",
  ],
  render: () => <MultiFormDemo />,
};
