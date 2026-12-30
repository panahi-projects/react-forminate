import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { byId, renderForm, sleep, text, type } from "../hotfix111/helpers";
import { button, click, enter, error, focused, showSteps, step } from "./steps";

// jsdom has no scrollIntoView, and these tests leave it like that on purpose.
const scrolling = { options: { scrollOnErrorValidation: true } };

describe("the focus after a failed check", () => {
  const delivery = {
    fieldId: "delivery",
    type: "radio",
    label: "Delivery",
    required: true,
    options: [
      // With a tabIndex it is focusable by two parts of the selector.
      { label: "Pickup", value: "pickup", disabled: true, tabIndex: 0 },
      { label: "Courier", value: "courier" },
    ],
  };

  it("skips a disabled radio option after Next (#62)", async () => {
    await showSteps([step("shipping", [delivery]), step("review", [])]);
    act(() => button("Next").focus());
    await click("Next");
    expect(error("delivery")).toBe("This field is required.");
    expect(focused()).toBe(byId("delivery-item-courier"));
  });

  it("skips a disabled radio option in a form without steps (#62)", async () => {
    await renderForm([delivery], scrolling);
    await enter();
    await sleep(150);
    expect(focused()).toBe(byId("delivery-item-courier"));
  });

  it("reaches a checkbox group where scrollIntoView is missing (#72)", async () => {
    await renderForm(
      [
        text("name"),
        { fieldId: "g", type: "checkbox", required: true, options: ["a", "b"] },
      ],
      scrolling
    );
    await enter();
    await sleep(150);
    expect(focused()).toBe(byId("g-item-a"));
  });
});

describe("a submit button field (#71)", () => {
  const show = async (options = {}) => {
    const onClick = vi.fn();
    const custom = (value: any) =>
      new Promise<boolean>((resolve) =>
        setTimeout(() => resolve(value !== "taken"), 100)
      );
    await renderForm(
      [
        text("a", {
          _defaultValue: "free",
          validation: [{ type: "custom", custom, message: "Taken" }],
        }),
        {
          fieldId: "go",
          type: "button",
          buttonType: "submit",
          text: "Go",
          onClick,
        },
      ],
      { options }
    );
    return () => onClick.mock.calls.map(([, ...rest]) => rest);
  };

  it("passes on the values on screen if they change during the check", async () => {
    const calls = await show();
    await click("Go");
    await sleep(30);
    type("a", "taken");
    await sleep(300);
    expect(calls()).toEqual([[{ a: "taken" }, false]]);
  });

  it("isn't called if the new values disable the submit", async () => {
    const calls = await show({
      submit: {
        disabled: { dependsOn: "a", condition: "equals", value: "taken" },
      },
    });
    await click("Go");
    await sleep(30);
    type("a", "taken");
    await sleep(300);
    expect(calls()).toEqual([]);
  });
});
