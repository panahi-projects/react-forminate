import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { byId, renderForm, sleep, text, type } from "../hotfix111/helpers";
import { click, enter, focused, progress, showSteps, step } from "./steps";

const resetButton = {
  fieldId: "r",
  type: "button",
  text: "Reset",
  buttonType: "reset",
};

describe("a submit started by a button field (#76)", () => {
  const custom = () =>
    new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 100));
  const slow = () =>
    text("a", {
      _defaultValue: "free",
      validation: [{ type: "custom", custom }],
    });
  const go = (rest: any = {}) => ({
    fieldId: "go",
    type: "button",
    buttonType: "submit",
    text: "Go",
    ...rest,
  });
  const showLastStep = async (rest?: any) => {
    const { onSubmit } = await showSteps([
      step("one", [text("x")]),
      step("two", [slow(), go(rest)]),
    ]);
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
    return onSubmit;
  };

  it.each(["", "new"])("is given up by Back, x changed to '%s'", async (x) => {
    const onClick = vi.fn();
    const onSubmit = await showLastStep({ onClick });
    await click("Go");
    await click("Back");
    if (x) type("x", x);
    await sleep(350);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(progress()).toBe("Step 1 of 2");
    // The next one is not affected.
    await click("Next");
    await click("Go");
    await sleep(150);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("is given up by Back without an onClick too", async () => {
    const onSubmit = await showLastStep();
    await click("Go");
    await click("Back");
    await sleep(150);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("is given up by a reset, unlike the form's own submit", async () => {
    const onClick = vi.fn();
    const { onSubmit } = await renderForm([
      slow(),
      go({ onClick }),
      resetButton,
    ]);
    type("a", "mine");
    await click("Go");
    await click("Reset");
    await sleep(150);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    type("a", "mine");
    await click("Submit");
    await click("Reset");
    await sleep(150);
    expect(onSubmit.mock.calls).toEqual([[{ a: "mine" }, true]]);
  });

  it("still reaches onSubmit if onClick resets the form", async () => {
    const { onSubmit } = await renderForm([
      slow(),
      go({ onClick: () => byId("r").click() }),
      resetButton,
    ]);
    type("a", "mine");
    await click("Go");
    await sleep(150);
    expect(onSubmit.mock.calls).toEqual([[{ a: "mine" }, true]]);
    expect(byId("a").value).toBe("free");
  });

  it("still reaches onClick if onSubmit, called first, resets the form", async () => {
    // The check of the button field, which runs first, takes longer.
    let delay = 200;
    const rule = () =>
      new Promise<boolean>((resolve) => {
        setTimeout(() => resolve(true), delay);
        delay = 50;
      });
    const onClick = vi.fn();
    const onSubmit = vi.fn(() => byId("r").click());
    await renderForm(
      [
        text("a", { validation: [{ type: "custom", custom: rule }] }),
        go({ onClick }),
        resetButton,
      ],
      { props: { onSubmit } }
    );
    type("a", "mine");
    await click("Go");
    await sleep(100);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
    await sleep(200);
    expect(onClick.mock.calls.map(([, ...rest]) => rest)).toEqual([
      [{ a: "mine" }, true],
    ]);
  });
});

describe("a disabled option of a checkbox group (#77)", () => {
  const group = (rest: any = {}) => ({
    fieldId: "g",
    type: "checkbox",
    options: [
      { label: "A", value: "a", disabled: true },
      { label: "B", value: "b" },
    ],
    ...rest,
  });

  it("can't be ticked and is skipped by the focus on an error", async () => {
    await renderForm([group({ required: true })], {
      options: { scrollOnErrorValidation: true },
    });
    expect(byId("g-item-a").disabled).toBe(true);
    expect(byId("g-item-b").disabled).toBe(false);
    act(() => byId("g-item-a").click());
    expect(byId("g-item-a").checked).toBe(false);
    await enter();
    await sleep(150);
    expect(focused()).toBe(byId("g-item-b"));
  });

  // As the default value of a radio group on a disabled option does.
  it("keeps its place in the value if it is chosen by default", async () => {
    const { submit } = await renderForm([group({ _defaultValue: ["a"] })]);
    expect(byId("g-item-a").checked).toBe(true);
    act(() => byId("g-item-b").click());
    expect((await submit()).values).toEqual({ g: ["a", "b"] });
    act(() => byId("g-item-b").click());
    expect((await submit()).values).toEqual({ g: ["a"] });
  });

  it("does not enable a disabled group with disabled: false", async () => {
    await renderForm([
      group({
        disabled: true,
        options: [{ label: "A", value: "a", disabled: false }],
      }),
    ]);
    expect(byId("g-item-a").disabled).toBe(true);
  });
});
