import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { byId, renderForm, type } from "./helpers";

const NUMBERS = [
  { value: 0, label: "Zero" },
  { value: 1, label: "One" },
  { value: 2, label: "Two" },
];

describe("numeric option values", () => {
  it("radio shows and stores the chosen number", async () => {
    const { submit } = await renderForm([
      { fieldId: "r", type: "radio", label: "r", options: NUMBERS },
    ]);
    fireEvent.click(screen.getByLabelText("Two"));
    expect((screen.getByLabelText("Two") as any).checked).toBe(true);
    expect((await submit()).values.r).toBe(2);
    fireEvent.click(screen.getByLabelText("Zero"));
    expect((screen.getByLabelText("Zero") as any).checked).toBe(true);
    expect((screen.getByLabelText("Two") as any).checked).toBe(false);
    expect((await submit()).values.r).toBe(0);
  });

  it("a checkbox group adds and removes numbers", async () => {
    const { submit } = await renderForm([
      {
        fieldId: "c",
        type: "checkbox",
        label: "c",
        options: NUMBERS,
        _defaultValue: [1],
      },
    ]);
    fireEvent.click(screen.getByLabelText("Two"));
    expect((screen.getByLabelText("Two") as any).checked).toBe(true);
    expect((await submit()).values.c).toEqual([1, 2]);
    fireEvent.click(screen.getByLabelText("One"));
    expect((screen.getByLabelText("One") as any).checked).toBe(false);
    expect((await submit()).values.c).toEqual([2]);
  });

  it("radio and select show a default of 0", async () => {
    await renderForm([
      {
        fieldId: "r",
        type: "radio",
        label: "r",
        options: NUMBERS,
        _defaultValue: 0,
      },
      {
        fieldId: "s",
        type: "select",
        label: "s",
        options: NUMBERS,
        _defaultValue: 0,
      },
    ]);
    expect(byId("r-item-0").checked).toBe(true);
    expect(byId("s").value).toBe("0");
  });

  it("a select still stores the value as text", async () => {
    const { submit } = await renderForm([
      { fieldId: "s", type: "select", label: "s", options: NUMBERS },
    ]);
    type("s", "2");
    expect((await submit()).values.s).toBe("2");
  });
});

describe("number", () => {
  it("is empty after it was cleared, so required applies", async () => {
    const { submit } = await renderForm([
      {
        fieldId: "n",
        type: "number",
        label: "n",
        required: true,
        _defaultValue: 5,
      },
    ]);
    type("n", "");
    expect(byId("n").value).toBe("");
    const { values, isValid } = await submit();
    expect(values.n).toBe("");
    expect(isValid).toBe(false);
    type("n", "0");
    const again = await submit();
    expect(again.values.n).toBe(0);
    expect(again.isValid).toBe(true);
  });
});

describe("single checkbox", () => {
  it("calls onCustomChange with the new value", async () => {
    const onCustomChange = vi.fn();
    const { submit } = await renderForm([
      {
        fieldId: "c",
        type: "checkbox",
        label: "c",
        singlePositiveAnswerValue: true,
        singleNegativeAnswerValue: false,
        events: { onCustomChange },
      },
    ]);
    fireEvent.click(byId("c"));
    expect(onCustomChange).toHaveBeenCalledTimes(1);
    expect(onCustomChange.mock.calls[0][1]).toBe("c");
    expect(onCustomChange.mock.calls[0][2].c).toBe(true);
    fireEvent.click(byId("c"));
    expect(onCustomChange.mock.calls[1][2].c).toBe(false);
    expect((await submit()).values.c).toBe(false);
  });

  it("shows its description once when options is undefined", async () => {
    await renderForm([
      {
        fieldId: "c",
        type: "checkbox",
        label: "c",
        description: "I agree",
        options: undefined,
      },
    ]);
    expect(screen.getAllByText("I agree")).toHaveLength(1);
  });
});
