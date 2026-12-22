import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import React, { lazy } from "react";
import { describe, expect, it, vi } from "vitest";
import { DynamicForm, registerField } from "../src/components";
import { FormDataCollectionType } from "../src/types";

// Older builds preload field chunks with requestIdleCallback, which jsdom lacks.
globalThis.requestIdleCallback ??= ((cb: IdleRequestCallback) =>
  setTimeout(() => cb({} as IdleDeadline), 0)) as any;

const renderForm = (formData: FormDataCollectionType) =>
  render(
    <DynamicForm
      formId={formData.formId}
      formData={formData}
      onSubmit={vi.fn()}
    />
  );

// Each test uses field types no earlier test has loaded: loaded components are
// cached for the life of the module.
describe("loading field components", () => {
  it("renders bundled field types and the submit button in the first render", () => {
    const { container } = renderForm({
      formId: "bundled",
      fields: [
        ...Array.from({ length: 20 }, (_, i) => ({
          fieldId: `text${i}`,
          type: "text" as const,
          label: `Text ${i}`,
        })),
        { fieldId: "email", type: "email", label: "Email" },
        { fieldId: "notes", type: "textarea", label: "Notes" },
        { fieldId: "born", type: "date", label: "Born" },
        { fieldId: "plan", type: "select", label: "Plan", options: ["a", "b"] },
        { fieldId: "kind", type: "radio", label: "Kind", options: ["x", "y"] },
        { fieldId: "terms", type: "checkbox", label: "Terms" },
      ],
    });

    // No waiting: nothing suspends, so it is all in the DOM after render().
    expect(screen.getAllByRole("textbox")).toHaveLength(22);
    expect(screen.getByRole("combobox")).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByRole("checkbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit" })).toBeVisible();
    expect(container.querySelector("form")).toHaveClass("loaded");
  });

  it("shows the configured skeleton, then the field and the submit button", async () => {
    renderForm({
      formId: "lazy-type",
      options: {
        skeleton: { component: <div data-testid="custom-skeleton" /> },
      },
      fields: [
        { fieldId: "name", type: "text", label: "Name" },
        { fieldId: "note", type: "content", content: "Read me" },
      ],
    });

    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByTestId("custom-skeleton")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();

    expect(await screen.findByText("Read me")).toBeInTheDocument();
    expect(screen.queryByTestId("custom-skeleton")).toBeNull();
    expect(screen.getByRole("button", { name: "Submit" })).toBeVisible();
  });

  it("renders nothing in place of a loading field when the skeleton is off", async () => {
    const { container } = renderForm({
      formId: "no-skeleton",
      options: { skeleton: { visible: false } },
      fields: [{ fieldId: "gap", type: "spacer" }],
    });

    expect(container.querySelector(".skeleton-label")).toBeNull();
    expect(await screen.findByTestId("spacer-field")).toBeInTheDocument();
  });

  it("shows top-level group, container and conditional fields, nested two deep", async () => {
    renderForm({
      formId: "structural",
      fields: [
        {
          fieldId: "outer",
          type: "container",
          fields: [
            {
              fieldId: "inner",
              type: "group",
              label: "Inner group",
              fields: [{ fieldId: "street", type: "text", label: "Street" }],
            },
          ],
        },
        {
          fieldId: "company",
          type: "text",
          label: "Company",
          visibility: {
            dependsOn: ["street"],
            condition: "equals",
            value: "x",
          },
        },
      ],
    });

    expect(await screen.findByRole("button", { name: "Submit" })).toBeVisible();
    expect(screen.getByLabelText("Street")).toBeInTheDocument();
    expect(screen.queryByLabelText("Company")).toBeNull();
  });

  it("renders a registered React.lazy field", async () => {
    const Stars = () => <div data-testid="stars" />;
    registerField(
      "lazyStars",
      lazy(() => Promise.resolve({ default: Stars }))
    );
    renderForm({
      formId: "registered-lazy",
      fields: [
        { fieldId: "rating", type: "lazyStars" as "text", label: "Rating" },
      ],
    });

    expect(await screen.findByTestId("stars")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit" })).toBeVisible();
  });
});
