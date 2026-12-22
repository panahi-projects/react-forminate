import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { DynamicForm } from "../../src";

describe("CheckboxField Component", () => {
  it("should collect the ticked options in an array", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={{
          formId: "f",
          fields: [{ fieldId: "c", type: "checkbox", options: ["One", "Two"] }],
        }}
        onSubmit={onSubmit}
      />
    );
    fireEvent.click(screen.getByLabelText("One"));
    fireEvent.click(screen.getByLabelText("Two"));
    fireEvent.click(screen.getByLabelText("One"));
    fireEvent.submit(screen.getByRole("form"));
    await vi.waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ c: ["Two"] }, true)
    );
  });
});
