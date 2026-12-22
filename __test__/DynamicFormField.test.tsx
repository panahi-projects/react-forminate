import { render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it } from "vitest";
import { FormFieldType, FormProvider } from "../src";
import DynamicFormField from "../src/components/DynamicFormField/DynamicFormField";

const renderField = (field: FormFieldType) =>
  render(
    <FormProvider formSchema={{ formId: "f", fields: [field] }}>
      <DynamicFormField {...field} />
    </FormProvider>
  );

describe("DynamicFormField Component", () => {
  it.each([
    ["text", "INPUT", "text"],
    ["date", "INPUT", "date"],
    ["select", "SELECT", "select-one"],
    ["textarea", "TEXTAREA", "textarea"],
    ["checkbox", "INPUT", "checkbox"],
  ])("should render a %s field", (type, tagName, controlType) => {
    renderField({ fieldId: "a", type, label: "A" });
    const control = document.getElementById("a") as HTMLInputElement;
    expect([control.tagName, control.type]).toEqual([tagName, controlType]);
  });

  it("should render a radio input per option", () => {
    renderField({ fieldId: "a", type: "radio", options: ["x", "y"] });
    expect(screen.getAllByRole("radio")).toHaveLength(2);
  });

  it("should not render a hidden field", () => {
    renderField({ fieldId: "a", type: "text", label: "A", visibility: false });
    expect(screen.queryByText("A")).toBeNull();
  });
});
