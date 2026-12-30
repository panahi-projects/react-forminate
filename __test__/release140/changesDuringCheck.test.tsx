import { registerField, unregisterField, useFormActions } from "@/index";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byId, renderForm, sleep, text, type } from "../hotfix111/helpers";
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
} from "./steps";

let delay = 100;
const custom = vi.fn(
  (value: any) =>
    new Promise<boolean>((resolve) =>
      setTimeout(() => resolve(value !== "taken"), delay)
    )
);
const slow = (id = "a", rest: any = {}) =>
  text(id, {
    _defaultValue: "free",
    validation: [{ type: "custom", custom, message: "Taken" }],
    ...rest,
  });

let setValue: (id: string, value: any) => void;
const actions = { fieldId: "actions", type: "actions" };
let stopTimer = () => {};
/** Changes a value all the time, as a clock or a countdown does. */
const keepChanging = (id: string, value: (n: number) => unknown, ms = 10) => {
  let n = 0;
  const timer = setInterval(() => act(() => setValue(id, value(n++))), ms);
  stopTimer = () => clearInterval(timer);
};

const scrollIntoView = Element.prototype.scrollIntoView;
beforeEach(() => {
  delay = 100;
  custom.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
  registerField("actions", () => {
    setValue = useFormActions()!.setValue as any;
    return null;
  });
});
afterEach(() => {
  stopTimer();
  stopTimer = () => {};
  unregisterField("actions");
  Element.prototype.scrollIntoView = scrollIntoView;
});

describe("a value that changes while a submit is checked", () => {
  it.each(["blurred", "never blurred"])(
    "is checked before onSubmit, in a field that was %s",
    async (how) => {
      const { onSubmit } = await renderForm([slow(), text("b")], {
        options: { scrollOnErrorValidation: true },
      });
      if (how === "blurred") {
        act(() => byId("a").focus());
        act(() => byId("b").focus());
      }
      await enter();
      await sleep(30);
      type("a", "taken");
      await sleep(100);
      expect(onSubmit).not.toHaveBeenCalled();
      await sleep(250);
      expect(onSubmit.mock.calls).toEqual([[{ a: "taken" }, false]]);
      expect(error("a")).toBe("Taken");
      expect(focused()).toBe(byId("a"));
      await sleep(600); // the debounced check of the change
      expect(onSubmit).toHaveBeenCalledTimes(1);
    }
  );

  it("is submitted if it is valid, without the error of the old one", async () => {
    const { onSubmit } = await renderForm([slow(), text("b")], {
      options: { scrollOnErrorValidation: true },
    });
    type("a", "taken");
    await enter();
    await sleep(30);
    type("a", "other");
    act(() => byId("b").focus());
    await sleep(400);
    expect(onSubmit.mock.calls).toEqual([[{ a: "other" }, true]]);
    expect(error("a")).toBeUndefined();
    expect(focused()).toBe(byId("b"));
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("counts in another field too, and the late error is not lost", async () => {
    delay = 600; // longer than the debounce
    const { onSubmit } = await renderForm([slow(), text("b")], {
      options: { scrollOnErrorValidation: true },
    });
    type("a", "taken");
    fireEvent.blur(byId("a"));
    type("a", "take");
    type("a", "taken");
    await enter();
    await sleep(100);
    type("b", "x");
    await waitFor(() => expect(onSubmit).toHaveBeenCalled(), { timeout: 3000 });
    expect(onSubmit.mock.calls).toEqual([[{ a: "taken", b: "x" }, false]]);
    expect(error("a")).toBe("Taken");
    await sleep(150);
    expect(focused()).toBe(byId("a"));
  });

  it("does not submit what options.submit.disabled now blocks", async () => {
    const { onSubmit } = await renderForm([slow(), text("b")], {
      options: {
        submit: {
          disabled: { dependsOn: "b", condition: "equals", value: "stop" },
        },
      },
    });
    await enter();
    type("b", "stop");
    await sleep(250);
    expect(onSubmit).not.toHaveBeenCalled();
    type("b", "go");
    await enter();
    await sleep(250);
    expect(onSubmit.mock.calls).toEqual([[{ a: "free", b: "go" }, true]]);
  });

  it("keeps ignoring a second submit, also while onSubmit is pending", async () => {
    let finish = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((r) => (finish = r)));
    await renderForm([slow(), text("b")], { props: { onSubmit } });
    await enter();
    type("b", "x");
    await sleep(150); // the check of the new values
    await enter();
    await sleep(150);
    await enter();
    expect(onSubmit.mock.calls).toEqual([[{ a: "free", b: "x" }, true]]);
    await act(async () => finish());
    await enter();
    await sleep(150);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("submits what was checked if the form is reset meanwhile", async () => {
    const { onSubmit } = await renderForm([
      slow("a", { _defaultValue: undefined }),
      { fieldId: "r", type: "button", text: "Reset", buttonType: "reset" },
    ]);
    type("a", "mine");
    await enter();
    await click("Reset");
    await sleep(250);
    expect(onSubmit.mock.calls).toEqual([[{ a: "mine" }, true]]);
    expect(byId("a").value).toBe("");
  });

  it("asks a rule again for each new submit", async () => {
    const { onSubmit } = await renderForm([slow(), text("b")]);
    await enter();
    type("b", "1");
    await sleep(130);
    type("b", "2");
    await sleep(130);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    custom.mockClear();
    await enter();
    await sleep(130);
    expect(custom).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});

describe("values that never stop changing", () => {
  it("a clock next to a slow rule does not hold up the submit", async () => {
    const { onSubmit } = await renderForm([slow(), text("clock"), actions]);
    keepChanging("clock", String);
    await enter();
    await sleep(500);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.lastCall![1]).toBe(true);
    expect(custom).toHaveBeenCalledTimes(2);
    // Not the time of the submit.
    expect(+onSubmit.mock.lastCall![0].clock).toBeGreaterThan(5);
  });

  it("a slow field that changes itself is submitted as last checked", async () => {
    delay = 20;
    const { onSubmit } = await renderForm([slow(), actions]);
    keepChanging("a", (n) => `v${n}`, 5);
    await enter();
    await sleep(700);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const [{ a }, isValid] = onSubmit.mock.lastCall!;
    expect(isValid).toBe(true);
    expect(custom).toHaveBeenCalledWith(a);
    expect(custom.mock.calls.length).toBeLessThanOrEqual(12);
  });

  it("a rule that changes a value each time does not loop", async () => {
    let n = 0;
    const { onSubmit } = await renderForm([
      text("a", {
        _defaultValue: "x",
        validation: [
          {
            custom: () => {
              setValue("count", ++n);
              return true;
            },
          },
        ],
      }),
      text("count"),
      actions,
    ]);
    await enter();
    await sleep(50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(n).toBeLessThanOrEqual(10);
  });
});

describe("a value that changes while Next is checked", () => {
  const steps = () => [
    step("one", [slow(), text("b")]),
    step("two", [text("c")]),
  ];

  it("keeps the step and focuses the field if the new value is wrong", async () => {
    const { onSubmit } = await showSteps(steps());
    await click("Next");
    type("a", "taken");
    await sleep(130);
    expect(progress()).toBe("Step 1 of 2");
    await sleep(130);
    expect(progress()).toBe("Step 1 of 2");
    expect(error("a")).toBe("Taken");
    expect(focused()).toBe(byId("a"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("goes on if the new value is right", async () => {
    await showSteps(steps());
    type("a", "taken");
    await enter();
    type("a", "other");
    await sleep(250);
    expect(progress()).toBe("Step 2 of 2");
    expect(error("a")).toBeUndefined();
  });

  it("stops for Back during the second check", async () => {
    await showSteps([step("zero", [text("z")]), ...steps()]);
    await click("Next");
    await click("Next");
    type("b", "x");
    await sleep(130);
    await click("Back");
    await sleep(250);
    expect(progress()).toBe("Step 1 of 3");
    await click("Next");
    expect(progress()).toBe("Step 2 of 3");
  });

  it("opens the step with the error on a submit of the last step", async () => {
    const { onSubmit } = await showSteps(
      [step("one", [text("x")]), step("two", [slow()])],
      { before: [text("out", { validation: slow().validation })] }
    );
    await click("Next");
    await click("Submit");
    type("out", "taken");
    await sleep(500);
    expect(onSubmit.mock.calls).toEqual([[{ a: "free", out: "taken" }, false]]);
    expect(error("out")).toBe("Taken");
  });

  it("gives up a submit that the user left with Back to change a value", async () => {
    const { onSubmit } = await showSteps([
      step("one", [text("x")]),
      step("two", [slow()]),
    ]);
    await click("Next");
    await click("Submit");
    await click("Back");
    type("x", "new");
    await sleep(350);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(progress()).toBe("Step 1 of 2");
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
    await click("Submit");
    await sleep(130);
    expect(onSubmit.mock.calls).toEqual([[{ a: "free", x: "new" }, true]]);
  });

  // An earlier "Back" says nothing about the submit that runs now.
  it.each(["Back", "Back and a reset"])(
    "is a Next for a new step, even after an earlier %s",
    async (how) => {
      const { onSubmit } = await showSteps(
        [
          step("one", [text("b"), slow()]),
          step("two", [text("c")], {
            visibility: { dependsOn: "b", condition: "equals", value: "more" },
          }),
        ],
        {
          after: [
            {
              fieldId: "r",
              type: "button",
              text: "Reset",
              buttonType: "reset",
            },
          ],
        }
      );
      type("b", "more");
      await click("Next");
      await sleep(130);
      await click("Back");
      if (how === "Back") type("b", "");
      else await click("Reset");
      await click("Submit");
      type("b", "more");
      await sleep(350);
      expect(progress()).toBe("Step 2 of 2");
      expect(onSubmit).not.toHaveBeenCalled();
    }
  );

  it("does not submit from an earlier step that became the last one", async () => {
    const { onSubmit } = await showSteps([
      step("one", [text("b", { _defaultValue: "more" })]),
      step("two", [slow()], {
        visibility: { dependsOn: "b", condition: "equals", value: "more" },
      }),
    ]);
    await click("Next");
    await click("Submit");
    await click("Back");
    type("b", "");
    await sleep(350);
    expect(onSubmit).not.toHaveBeenCalled();
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("is a Next if a further step appears during the submit", async () => {
    const { onSubmit } = await showSteps([
      step("one", [slow(), text("kind")]),
      step("two", [text("vat")], {
        visibility: { dependsOn: "kind", condition: "equals", value: "x" },
      }),
    ]);
    expect(button("Submit")).toBeTruthy();
    await click("Submit");
    type("kind", "x");
    await sleep(350);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(isShown("vat")).toBe(true);
  });
});
