import { act, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { byId, renderForm, sleep, text } from "../hotfix111/helpers";

const MIN = "Array must contain minimum 2 items.";
const error = (id = "c") => byId(`${id}-error`)?.textContent;
const option = (value: string, id = "c") => byId(`${id}-item-${value}`);
const labelOf = (value: string) => option(value).closest("label");
const boxes = (rest: any = {}) => ({
  fieldId: "c",
  type: "checkbox",
  label: "c",
  options: ["a", "b", "d", "e"],
  validation: [{ minItems: 2 }],
  ...rest,
});
const focus = (element: HTMLElement) => act(() => element.focus());
const blur = () => act(() => (document.activeElement as HTMLElement).blur());
/** A click as the browser does it when the option takes the focus. */
const click = (value: string) => {
  fireEvent.mouseDown(option(value));
  focus(option(value));
  fireEvent.click(option(value));
};
// Longer than the 500 ms after which a changed value is checked.
const settle = () => sleep(600);

// #35
describe("min and max number of ticked boxes", () => {
  it.each([
    [[{ minItems: 2 }], ["a"], MIN],
    [[{ minItems: 2 }], ["a", "b"], undefined],
    [[{ maxItems: 2 }], ["a", "b", "d"], "Array must contain maximum 2 items."],
    [[{ maxItems: 2 }], ["a", "b"], undefined],
    [[{ minItems: 2, maxItems: 3 }], ["a"], "between"],
    [[{ minItems: 2, maxItems: 3 }], ["a", "b", "d", "e"], "between"],
    [[{ minItems: 2, maxItems: 3 }], ["a", "b", "d"], undefined],
    [
      [{ minItems: 2 }, { maxItems: 3, message: "hi" }],
      ["a", "b", "d", "e"],
      "hi",
    ],
  ])("%j with %j ticked", async (validation, ticked, expected) => {
    const message = expected === "between" ? "between" : undefined;
    const rules = validation.map((rule) => ({
      ...rule,
      ...(message && { message }),
    }));
    const { submit } = await renderForm([boxes({ validation: rules })]);
    ticked.forEach((value) => fireEvent.click(option(value)));
    const { values, isValid } = await submit();
    expect(values.c).toEqual(ticked);
    expect(isValid).toBe(!expected);
    expect(error()).toBe(expected);
  });
});

describe("leaving a group of options", () => {
  it("is not moving to another option with a click", async () => {
    await renderForm([boxes(), text("next")]);
    click("a");
    await settle();
    expect(error()).toBeUndefined();
    click("b");
    await settle();
    expect(error()).toBeUndefined();
    click("b"); // one left
    await settle();
    expect(error()).toBeUndefined();
    focus(byId("next"));
    await sleep(5);
    expect(error()).toBe(MIN);
  });

  it("is not moving to another option with Tab", async () => {
    await renderForm([boxes(), text("next")]);
    focus(option("a"));
    fireEvent.click(option("a")); // Space
    focus(option("b"));
    await settle();
    expect(error()).toBeUndefined();
    focus(byId("next"));
    await sleep(5);
    expect(error()).toBe(MIN);
  });

  it("is not clicking the label of another option", async () => {
    await renderForm([boxes(), text("next")]);
    click("a");
    await sleep(5);
    // Recorded in Chrome: the focus first goes nowhere.
    fireEvent.mouseDown(labelOf("b"));
    blur();
    await sleep(5);
    expect(error()).toBeUndefined();
    focus(option("b"));
    await settle();
    expect(error()).toBeUndefined();
    focus(byId("next"));
    await sleep(5);
    expect(error()).toBe(MIN);
  });

  it("works where a click takes the focus away but gives none", async () => {
    await renderForm([boxes()]);
    focus(option("a")); // Tab
    fireEvent.click(option("a"));
    fireEvent.mouseDown(option("b"));
    blur();
    fireEvent.click(option("b"));
    fireEvent.mouseDown(option("b"));
    fireEvent.click(option("b"));
    await settle();
    expect(error()).toBeUndefined();
    fireEvent.mouseDown(document.body);
    await sleep(5);
    expect(error()).toBe(MIN);
  });

  it.each([
    ["a press", () => fireEvent.mouseDown(document.body)],
    ["the focus", () => focus(byId("next"))],
  ])("is noticed by %s elsewhere if there never was a focus", async (_, go) => {
    await renderForm([boxes(), text("next")]);
    fireEvent.click(option("a"));
    await settle();
    expect(error()).toBeUndefined();
    go();
    await sleep(5);
    expect(error()).toBe(MIN);
  });

  it("checks once for a press elsewhere", async () => {
    const custom = vi.fn(() => false);
    await renderForm([boxes({ validation: [{ custom }] })]);
    click("a");
    await sleep(5);
    fireEvent.mouseDown(document.body);
    blur();
    fireEvent.mouseDown(document.body);
    await sleep(5);
    expect(custom).toHaveBeenCalledTimes(1);
  });

  it("is a blur that goes nowhere, e.g. out of the page", async () => {
    await renderForm([boxes()]);
    click("a");
    await sleep(5);
    blur();
    await sleep(5);
    expect(error()).toBe(MIN);
  });

  it("does not stop onCustomBlur and onCustomFocus of an option", async () => {
    const onCustomFocus = vi.fn();
    const onCustomBlur = vi.fn();
    await renderForm([boxes({ events: { onCustomFocus, onCustomBlur } })]);
    focus(option("a"));
    focus(option("b"));
    expect(onCustomFocus).toHaveBeenCalledTimes(2);
    expect(onCustomBlur).toHaveBeenCalledTimes(1);
  });

  it("checks nothing after the form is gone", async () => {
    const custom = vi.fn(() => false);
    const { unmount } = await renderForm([boxes({ validation: [{ custom }] })]);
    fireEvent.click(option("a"));
    unmount();
    fireEvent.mouseDown(document.body);
    await sleep(5);
    expect(custom).not.toHaveBeenCalled();
  });

  it("works the same for radio buttons, inside a group", async () => {
    await renderForm([
      {
        fieldId: "g",
        type: "group",
        label: "g",
        fields: [
          {
            fieldId: "r",
            type: "radio",
            label: "r",
            options: ["x", "y"],
            required: true,
          },
          { fieldId: "one", type: "checkbox", label: "one", required: true },
          text("next"),
        ],
      },
    ]);
    focus(option("x", "r"));
    focus(option("y", "r"));
    await sleep(5);
    expect(error("r")).toBeUndefined();
    focus(byId("one"));
    await sleep(5);
    expect(error("r")).toBe("This field is required.");
    // A single checkbox is no group, although one is around it.
    focus(byId("next"));
    await sleep(5);
    expect(error("one")).toBe("This field is required.");
  });
});
