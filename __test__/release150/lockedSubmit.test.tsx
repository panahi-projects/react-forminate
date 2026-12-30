import { DynamicForm } from "@/index";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";
import {
  button,
  click,
  enter,
  error,
  focused,
  form,
  isShown,
  progress,
  showSteps,
  step,
  wizard,
} from "../release140/steps";
import {
  enabled,
  openStep,
  reset,
  resetField,
  showStepper,
  states,
} from "./stepper";

const LOCKED = "You can't continue yet: a step is locked.";
const lockText = () => byId("wizard-locked")?.textContent;
const isDimmed = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true";

/** Locked while the text field `field` holds "x". */
const lockedBy = (field: string) => ({
  stepLocked: { dependsOn: field, condition: "equals", value: "x" },
});
const go = (rest: any = {}) => ({
  fieldId: "go",
  type: "button",
  buttonType: "submit",
  text: "Go",
  ...rest,
});
/** Enter in a field: the browser clicks the first submit button of the form. */
const pressEnter = () =>
  act(async () => {
    const first = form().querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    )!;
    if (!first.disabled) fireEvent.click(first, { detail: 0 });
  });

describe("a submit button field before a lock", () => {
  const steps = (stepLocked: any = true) => [
    step("one", [text("a", { required: true })]),
    step("two", [text("b", { required: true })]),
    step("three", [text("c")], { stepLocked }),
    step("four", [text("d")]),
  ];

  it.each<[string, () => Promise<void>, string]>([
    ["after the steps", () => click("Go"), "after"],
    ["before the steps", () => click("Go"), "before"],
    ["before the steps, by Enter", pressEnter, "before"],
  ])("only acts as Next, %s", async (_, press, place) => {
    const onClick = vi.fn();
    const { onSubmit } = await showSteps(steps(), {
      [place]: [go({ onClick })],
    });
    await press();
    expect(error("a")).toBe("This field is required.");
    type("a", "1");
    // Two steps before the lock, then right before it.
    await press();
    expect(progress()).toBe("Step 2 of 4");
    type("b", "1");
    await press();
    expect(progress()).toBe("Step 2 of 4");
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("calls onClick from a middle step as before if no lock is ahead", async () => {
    const onClick = vi.fn();
    await showSteps(steps(false), { after: [go({ onClick })] });
    type("a", "1");
    await click("Next");
    type("b", "1");
    await click("Go");
    expect(progress()).toBe("Step 3 of 4");
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.lastCall!.slice(1)).toEqual([{ a: "1", b: "1" }, true]);
  });

  it("calls onClick once the lock is passed", async () => {
    const onClick = vi.fn();
    const { onSubmit } = await showSteps(
      steps({ dependsOn: "lock", condition: "equals", value: "x" }),
      { before: [text("lock")], after: [go({ onClick })] }
    );
    type("a", "1");
    await click("Next");
    type("b", "1");
    await click("Next");
    await click("Next");
    type("lock", "x");
    await click("Go");
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("the current step, once it is locked", () => {
  const showLast = async (options: any = {}) => {
    const { onSubmit } = await showSteps(
      [
        step("one", [text("a")]),
        step("two", [text("d"), text("e", { required: true })], lockedBy("d")),
      ],
      options
    );
    await click("Next");
    type("e", "1");
    type("d", "x");
    return onSubmit;
  };

  it.each<[string, () => Promise<void>]>([
    ["Submit", () => click("Submit")],
    ["Enter", pressEnter],
    ["requestSubmit", enter],
    ["a submit button field", () => click("Go")],
  ])("keeps the last step from being submitted by %s", async (_, press) => {
    const onClick = vi.fn();
    const onSubmit = await showLast({ after: [go({ onClick })] });
    await press();
    // It still checks the step.
    type("e", "");
    await press();
    expect(error("e")).toBe("This field is required.");
    expect(focused()).toBe(byId("e"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    expect(progress()).toBe("Step 2 of 2");

    type("e", "1");
    type("d", "y");
    await press();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ d: "y", e: "1" }, true);
  });

  it("keeps the submit button and its focus, and says why", async () => {
    await showLast();
    type("d", "y");
    const submit = button("Submit");
    submit.focus();
    expect(isDimmed("Submit")).toBe(false);
    expect(lockText()).toBeUndefined();
    const live = byId("wizard").querySelector("[aria-live=polite]");
    expect(live).toBeTruthy();

    type("d", "x");
    expect(button("Submit")).toBe(submit);
    expect(focused()).toBe(submit);
    expect(submit.disabled).toBe(false);
    expect(isDimmed("Submit")).toBe(true);
    expect(submit).toHaveAttribute("aria-describedby", "wizard-locked");
    expect(live).toHaveTextContent(LOCKED);
    expect(button("Next")).toBeNull();
  });

  it("says why without a submit button, or beside one of the app", async () => {
    const { unmount } = await showSteps(
      [step("one", [], { stepLocked: true })],
      { options: { submit: { visible: false } } }
    );
    expect(lockText()).toBe(LOCKED);
    unmount();
    const component = <button type="submit">Mine</button>;
    const { onSubmit } = await showSteps(
      [step("one", [], { stepLocked: true })],
      { options: { submit: { component } } }
    );
    expect(lockText()).toBe(LOCKED);
    await click("Mine");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("stops Next and the stepper, but not Back or a change", async () => {
    await showStepper(
      [
        step("one", [text("a")]),
        step("two", [text("b")], lockedBy("b")),
        step("three", [text("c")]),
      ],
      { nav: { allow: "any" } }
    );
    await click("Next");
    type("b", "x");
    expect(states()).toEqual(["done", "visited current locked", "upcoming"]);
    expect(enabled()).toEqual([true, false, false]);
    expect(isDimmed("Next")).toBe(true);
    expect(lockText()).toBe(LOCKED);
    await click("Next");
    await enter();
    await openStep(3);
    expect(progress()).toBe("Step 2 of 3");

    type("b", "y");
    expect(lockText()).toBeUndefined();
    await openStep(3);
    expect(progress()).toBe("Step 3 of 3");
    await click("Back");
    type("b", "x");
    // A later step was shown, so the lock is passed.
    expect(isDimmed("Next")).toBe(false);
    await click("Next");
    expect(progress()).toBe("Step 3 of 3");
    await openStep(1);
    expect(isShown("a")).toBe(true);
  });
});

describe("a lock that turns on during the check of the submit", () => {
  const rule = () =>
    new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 60));
  const slow = text("d", {
    _defaultValue: "1",
    validation: [{ custom: rule }],
  });

  it.each(["Submit", "Go"])("by a value, after %s", async (name) => {
    const onClick = vi.fn();
    const { onSubmit } = await showSteps(
      [step("one", []), step("two", [slow, text("e")], lockedBy("e"))],
      { after: [go({ onClick })] }
    );
    await click("Next");
    await click(name);
    type("e", "x");
    await sleep(300);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it.each(["Submit", "Go"])("by the app's state, after %s", async (name) => {
    const onClick = vi.fn();
    const onSubmit = vi.fn();
    let lock = (_: boolean) => {};
    const App = () => {
      const [isLocked, setLocked] = useState(false);
      lock = setLocked;
      const steps = [
        step("one", []),
        step("two", [slow], { stepLocked: () => isLocked }),
      ];
      return (
        <DynamicForm
          formData={schema([wizard(steps), go({ onClick })])}
          onSubmit={onSubmit}
        />
      );
    };
    render(<App />);
    await waitFor(() => expect(button("Next")).toBeTruthy());
    await click("Next");
    await click(name);
    act(() => lock(true));
    await sleep(200);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    act(() => lock(false));
    await click(name);
    await sleep(200);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("does not lose a submit after which the app resets the form", async () => {
    const lock = { not: { dependsOn: "a", condition: "equals", value: "yes" } };
    const { onSubmit } = await showSteps(
      [step("one", [text("a")]), step("two", [slow], { stepLocked: lock })],
      { after: [resetField] }
    );
    type("a", "yes");
    await click("Next");
    await click("Submit");
    await reset();
    await sleep(200);
    expect(lockText()).toBe(LOCKED);
    expect(onSubmit.mock.calls).toEqual([[{ a: "yes", d: "1" }, true]]);
  });
});
