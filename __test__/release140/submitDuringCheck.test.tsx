import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byId, renderForm, sleep, text, type } from "../hotfix111/helpers";
import { click, error, focused, progress, showSteps, step } from "./steps";

// Slower than the 500 ms after which a changed field is checked on its own, so
// that this check starts while the one of the form is still running.
const custom = vi.fn(
  (value: any) =>
    new Promise<boolean>((resolve) =>
      setTimeout(() => resolve(value !== "taken"), 600)
    )
);
const slow = () =>
  text("a", { validation: [{ type: "custom", custom, message: "Taken" }] });
const change = (value: string) => {
  type("a", value);
  fireEvent.blur(byId("a"));
  type("a", `${value} `);
  type("a", value);
};

const scrollIntoView = Element.prototype.scrollIntoView;
beforeEach(() => {
  custom.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
});

describe("a submit right after a change that an async rule rejects", () => {
  it("opens the step with the error and focuses the field", async () => {
    const { onSubmit } = await showSteps([
      step("one", [slow()]),
      step("two", [text("b")]),
    ]);
    await click("Next");
    await waitFor(() => expect(progress()).toBe("Step 2 of 2"));
    change("taken");
    custom.mockClear();
    await click("Submit");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled(), { timeout: 2000 });
    expect(onSubmit.mock.calls).toEqual([[{ a: "taken" }, false]]);
    await waitFor(() => expect(progress()).toBe("Step 1 of 2"), {
      timeout: 300,
    });
    expect(error("a")).toBe("Taken");
    expect(focused()).toBe(byId("a"));
    // The check that the change asks for would only repeat this one.
    expect(custom).toHaveBeenCalledTimes(1);
  });

  it("focuses the field on Next", async () => {
    await showSteps([step("one", [slow()]), step("two", [text("b")])]);
    change("taken");
    await click("Next");
    await sleep(700);
    expect(error("a")).toBe("Taken");
    expect(focused()).toBe(byId("a"));
  });

  it("scrolls to the field in a form without steps", async () => {
    const { onSubmit, submit } = await renderForm([slow(), text("b")], {
      options: { scrollOnErrorValidation: true },
    });
    change("taken");
    act(() => byId("b").focus());
    submit().catch(() => {});
    await waitFor(() => expect(onSubmit).toHaveBeenCalled(), { timeout: 2000 });
    await sleep(150);
    expect(error("a")).toBe("Taken");
    expect(focused()).toBe(byId("a"));
  });

  it("still checks a value that changes while the form is checked", async () => {
    await renderForm([slow(), text("b")]);
    change("taken");
    fireEvent.submit(document.querySelector("form")!);
    await sleep(100);
    type("a", "free");
    await sleep(1300);
    expect(custom).toHaveBeenLastCalledWith("free");
    expect(error("a")).toBeUndefined();
  });
});
