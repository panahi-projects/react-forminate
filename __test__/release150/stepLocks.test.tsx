import { DynamicForm } from "@/index";
import { act, render, waitFor } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { byId, schema, text, type } from "../hotfix111/helpers";
import {
  button,
  click,
  enter,
  error,
  focused,
  isShown,
  progress,
  showSteps,
  step,
  wizard,
} from "../release140/steps";
import { lockedUnless, reset, resetField } from "./stepper";

afterEach(() => vi.restoreAllMocks());

const isBlocked = () =>
  button("Next")?.getAttribute("aria-disabled") === "true";
const lockText = () => byId("wizard-locked")?.textContent;

const lockable = (id: string) =>
  step(id, [text(`${id}-field`)], {
    stepLocked: { dependsOn: "locks", condition: "contains", value: `(${id})` },
  });
const hideable = (id: string) =>
  step(id, [], {
    visibility: {
      not: { dependsOn: "locks", condition: "contains", value: "hide" },
    },
  });
const locks = (value: string) => text("locks", { _defaultValue: value });
/** The steps a, b, c...; the field `locks` outside them holds "(b)(c)". */
const showLockable = (ids: string, value = "-", options: any = {}) =>
  showSteps([...ids].map(lockable), { before: [locks(value)], ...options });

describe("a locked step", () => {
  it("stops Next, which says why and still checks the step", async () => {
    await showSteps(
      [
        step("one", [text("a", { required: true })]),
        step("two", [], { stepLocked: lockedUnless("approved") }),
      ],
      { before: [text("approved")] }
    );
    expect(isBlocked()).toBe(true);
    expect(button("Next").disabled).toBe(false);
    expect(lockText()).toBe("The next step is locked.");
    expect(button("Next")).toHaveAttribute("aria-describedby", "wizard-locked");
    // It is counted, unlike a hidden one.
    expect(progress()).toBe("Step 1 of 2");

    await click("Next");
    expect(error("a")).toBe("This field is required.");
    expect(focused()).toBe(byId("a"));
    type("a", "x");
    await click("Next");
    await enter();
    expect(progress()).toBe("Step 1 of 2");

    type("approved", "yes");
    expect(isBlocked()).toBe(false);
    expect(lockText()).toBeUndefined();
    expect(button("Next")).not.toHaveAttribute("aria-describedby");
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
  });

  it("never offers the submit button in front of a lock", async () => {
    const { onSubmit } = await showLockable("ab", "(b)", {
      field: { lockedText: "Wait for approval" },
    });
    expect(lockText()).toBe("Wait for approval");
    expect(button("Submit")).toBeNull();
    await enter();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not let anyone pass to the steps behind it", async () => {
    await showLockable("abc", "(b)");
    await click("Next");
    expect(isShown("a-field")).toBe(true);
  });

  it("is passed over once a later step was shown", async () => {
    const { onSubmit } = await showLockable("abcd");
    await click("Next");
    await click("Next");
    expect(progress()).toBe("Step 3 of 4");
    type("locks", "(b)");
    await click("Back");
    expect(progress()).toBe("Step 1 of 4");
    expect(isBlocked()).toBe(false);
    await click("Next");
    expect(progress()).toBe("Step 3 of 4");
    await click("Next");
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("is a gate again for who has seen it, but no later one", async () => {
    await showLockable("abc");
    await click("Next");
    await click("Back");
    type("locks", "(b)");
    expect(isBlocked()).toBe(true);
    // The last one too: a submit would pass the lock as well.
    type("locks", "-");
    await click("Next");
    await click("Next");
    await click("Back");
    type("locks", "(c)");
    expect(isBlocked()).toBe(true);
    expect(button("Submit")).toBeNull();
  });

  it("does not move the user on it, who can leave both ways", async () => {
    await showLockable("abc");
    await click("Next");
    type("locks", "(b)");
    expect(progress()).toBe("Step 2 of 3");
    expect(isBlocked()).toBe(false);
    await click("Next");
    expect(progress()).toBe("Step 3 of 3");
    type("locks", "(c)");
    expect(button("Submit")).toBeTruthy();
    await click("Back");
    expect(progress()).toBe("Step 2 of 3");
  });

  it("leaves a submit button if the last step is locked and passed", async () => {
    // The step behind the locked one was shown, and is hidden by now.
    const { onSubmit } = await showSteps(
      [lockable("a"), lockable("b"), hideable("c")],
      { before: [locks("-")] }
    );
    await click("Next");
    await click("Next");
    await click("Back");
    await click("Back");
    type("locks", "(b) hide");
    expect(progress()).toBe("Step 1 of 2");
    expect(button("Next")).toBeNull();
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledWith({ locks: "(b) hide" }, true);
  });

  it("has no Back if every step before is locked", async () => {
    await showLockable("abc", "(a)(b)");
    expect(progress()).toBe("Step 3 of 3");
    expect(button("Back")).toBeNull();
  });

  it("opens all the same for an error in it", async () => {
    const { onSubmit } = await showSteps([
      step("one", [text("a", { required: true })], {
        stepLocked: { dependsOn: "b", condition: "equals", value: "1" },
      }),
      step("two", [text("b")]),
    ]);
    type("a", "x");
    await click("Next");
    type("b", "1");
    type("a", "");
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledWith({ a: "", b: "1" }, false);
    expect(isShown("a")).toBe(true);
    expect(focused()).toBe(byId("a"));
    type("a", "y");
    await click("Next");
    expect(isShown("b")).toBe(true);
  });

  it("that opens during a slow check lets this Next through", async () => {
    let finish = (_: boolean) => {};
    const custom = () => new Promise<boolean>((r) => (finish = r));
    await showSteps(
      [
        step("one", [
          text("a", { _defaultValue: "x", validation: [{ custom }] }),
        ]),
        step("two", [], { stepLocked: lockedUnless("approved") }),
      ],
      { before: [text("approved")] }
    );
    await click("Next");
    type("approved", "yes");
    await act(async () => finish(true));
    // The value changed, so the check runs a second time.
    await act(async () => finish(true));
    await waitFor(() => expect(progress()).toBe("Step 2 of 2"));
  });

  it("is no substitute for a step that gets hidden", async () => {
    await showSteps([lockable("a"), lockable("b"), hideable("c")], {
      before: [locks("-")],
    });
    await click("Next");
    await click("Next");
    type("locks", "(b) hide");
    expect(isShown("a-field")).toBe(true);
  });

  it("is a gate again after a reset", async () => {
    await showLockable("abc", "-", { after: [resetField] });
    await click("Next");
    await click("Next");
    await reset();
    type("locks", "(b)");
    expect(progress()).toBe("Step 1 of 3");
    expect(isBlocked()).toBe(true);
  });
});

describe("what a lock can be", () => {
  const withLock = (stepLocked: any) =>
    showSteps([step("one", [text("a")]), step("two", [], { stepLocked })]);

  it.each<[any, boolean]>([
    [true, true],
    [false, false],
    [undefined, false],
    [null, false],
    [() => true, true],
    [{ fn: () => false }, false],
    [{ fn: () => ({ dependsOn: "a", condition: "equals", value: 1 }) }, false],
    // What can't be told counts as locked.
    ["text", true],
    [{}, true],
    [{ not: { dependsOn: "a" } }, true],
    [{ dependsOn: "a", condition: "is", value: "b" }, true],
    [{ dependsOn: { toString: 1 }, condition: "equals", value: "b" }, true],
  ])("%j", async (lock, expected) => {
    await withLock(lock);
    expect(isBlocked()).toBe(expected);
  });

  it("is locked if its function throws or returns a promise", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { unmount } = await withLock(() => {
      throw new Error("no");
    });
    expect(isBlocked()).toBe(true);
    unmount();
    await withLock({ fn: async () => false });
    expect(isBlocked()).toBe(true);
  });

  it("follows the values a function reads", async () => {
    await withLock(({ values }: any) => values.a !== "open");
    expect(isBlocked()).toBe(true);
    type("a", "open");
    expect(isBlocked()).toBe(false);
  });

  it("follows the app's own state in an inline schema", async () => {
    let approve = () => {};
    const App = () => {
      const [isApproved, setApproved] = useState(false);
      approve = () => setApproved(true);
      const second = step("two", [], { stepLocked: () => !isApproved });
      return (
        <DynamicForm formData={schema([wizard([step("one", []), second])])} />
      );
    };
    render(<App />);
    await waitFor(() => expect(isBlocked()).toBe(true));
    act(approve);
    expect(isBlocked()).toBe(false);
  });

  it("does not reach a component in `as`", async () => {
    const seen = vi.fn();
    const Panel = ({ children, ...props }: any) => {
      seen(Object.keys(props));
      return <div>{children}</div>;
    };
    await showSteps([
      step("one", [text("a")], {
        type: "container",
        as: Panel,
        stepLocked: false,
      }),
      step("two", []),
    ]);
    expect(seen).toHaveBeenCalled();
    expect(seen.mock.calls.flat(2)).not.toContain("stepLocked");
  });
});

describe("initialStep", () => {
  it("is shown first, and again after a reset", async () => {
    const onStepChange = vi.fn();
    await showLockable("abc", "-", {
      field: { initialStep: "b", onStepChange },
      after: [resetField],
    });
    expect(progress()).toBe("Step 2 of 3");
    expect(focused()).toBe(document.body);
    expect(onStepChange.mock.calls).toEqual([
      [{ stepId: "b", current: 2, total: 3 }],
    ]);
    await click("Back");
    expect(progress()).toBe("Step 1 of 3");
    await reset();
    expect(progress()).toBe("Step 2 of 3");
  });

  it.each<[string, any, string, string]>([
    ["locked", "d", "(a)(d)", "b"],
    ["unknown", "nope", "-", "a"],
    ["malformed", { toString: 1 }, "-", "a"],
    ["locked like all the others", "b", "(a)(b)(c)(d)", "a"],
  ])("falls back if it is %s", async (_, initialStep, value, shown) => {
    await showLockable("abcd", value, { field: { initialStep } });
    expect(isShown(`${shown}-field`)).toBe(true);
  });

  it("is the nearest one before if it is hidden", async () => {
    await showSteps(
      [
        step("one", [text("a")]),
        step("two", [text("b")]),
        step("three", [], { visibility: false }),
        step("four", []),
      ],
      { field: { initialStep: "three" } }
    );
    expect(isShown("b")).toBe(true);
  });

  it("opens an earlier step with an error on submit", async () => {
    await showSteps(
      [step("one", [text("a", { required: true })]), step("two", [])],
      { field: { initialStep: "two" } }
    );
    await click("Submit");
    expect(focused()).toBe(byId("a"));
  });
});
