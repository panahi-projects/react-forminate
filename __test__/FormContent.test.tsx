import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DynamicForm, FormDataCollectionType } from "../src";

const scrollIntoView = vi.fn();

const form = (
  scrollOnErrorValidation: boolean,
  required: boolean
): FormDataCollectionType => ({
  formId: "test-form",
  options: { scrollOnErrorValidation },
  fields: [
    { fieldId: "name", type: "text", label: "Name", required },
    { fieldId: "email", type: "email", label: "Email", required },
  ],
});

const submit = async (formData: FormDataCollectionType) => {
  const onSubmit = vi.fn();
  render(<DynamicForm formData={formData} onSubmit={onSubmit} />);
  fireEvent.submit(screen.getByRole("form"));
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
};

// The scroll starts 100 ms after the errors appear.
const afterScrollDelay = () =>
  new Promise((resolve) => setTimeout(resolve, 150));

describe("FormContent component with scrollOnErrorValidation", () => {
  beforeEach(() => {
    scrollIntoView.mockClear();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  it("should scroll to and focus the first field with an error", async () => {
    await submit(form(true, true));
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByLabelText(/Name/));
    expect(document.activeElement).toBe(screen.getByLabelText(/Name/));
  });

  it("should not scroll when form validation passes", async () => {
    await submit(form(true, false));
    await afterScrollDelay();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("should not scroll when scrollOnErrorValidation is disabled", async () => {
    await submit(form(false, true));
    await afterScrollDelay();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
