import { DynamicForm } from "@/index";
import { act, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const formData: any = {
  formId: "f",
  fields: [
    { fieldId: "name", type: "text", label: "Name" },
    { fieldId: "tags", type: "multiSelect", label: "Tags", options: ["a"] },
    {
      fieldId: "group",
      type: "group",
      label: "Group",
      fields: [{ fieldId: "inner", type: "text", label: "Inner" }],
    },
  ],
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("server rendering", () => {
  it("renders the same HTML before and after the field types have loaded", async () => {
    // A server keeps running: from the second request on, every type is loaded.
    const first = renderToString(<DynamicForm formData={formData} />);
    await vi.dynamicImportSettled();
    const second = renderToString(<DynamicForm formData={formData} />);
    expect(second).toBe(first);
    expect(second).toContain('id="name"');

    // This module now has them loaded too, as after a client-side navigation.
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = second;
    const onRecoverableError = vi.fn();
    await act(async () => {
      hydrateRoot(container, <DynamicForm formData={formData} />, {
        onRecoverableError,
      });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(await screen.findByLabelText("Inner")).toBeInTheDocument();
    expect(screen.getByText("Submit")).toBeInTheDocument();
  });
});
