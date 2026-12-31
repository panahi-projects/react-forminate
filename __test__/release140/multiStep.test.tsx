import { registerField, unregisterField } from "@/index";
import { useFormActions } from "@/hooks";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import React, { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { byId, json, sleep, text, type } from "../hotfix111/helpers";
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
  threeSteps,
} from "./steps";

const REQUIRED = "This field is required.";

describe("next and back", () => {
  it("checks the current step only, and focuses its first error", async () => {
    const { onSubmit } = await showSteps(
      [
        step("one", [text("a"), text("b", { required: true })]),
        step("two", [text("c", { required: true })]),
      ],
      { after: [text("outside", { required: true })] }
    );
    await click("Next");
    expect(progress()).toBe("Step 1 of 2");
    expect(error("b")).toBe(REQUIRED);
    expect(error("outside")).toBeUndefined();
    expect(focused()).toBe(byId("b"));

    type("b", "x");
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
    expect(error("c")).toBeUndefined();
    expect(error("b")).toBeUndefined();
    expect(onSubmit).not.toHaveBeenCalled();

    await click("Submit");
    expect(onSubmit).toHaveBeenCalledWith({ b: "x" }, false);
    expect(error("c")).toBe(REQUIRED);
    expect(error("outside")).toBe(REQUIRED);
  });

  it("focuses again when the same error stays", async () => {
    await showSteps();
    await click("Next");
    byId("kind").focus();
    await click("Next");
    expect(focused()).toBe(byId("name"));
  });

  it("focuses an option of a group of checkboxes or radio buttons", async () => {
    const options = ["x", "y"];
    await showSteps([
      step("one", [
        { fieldId: "c", type: "checkbox", required: true, options },
        { fieldId: "r", type: "radio", required: true, options },
      ]),
      step("two", []),
    ]);
    await click("Next");
    expect(focused()).toBe(byId("c-item-x"));
    fireEvent.click(byId("c-item-x"));
    await click("Next");
    expect(focused()).toBe(byId("r-item-x"));
  });

  it("does the same for Enter and requestSubmit", async () => {
    const { onSubmit } = await showSteps();
    await enter();
    expect(error("name")).toBe(REQUIRED);
    type("name", "x");
    await enter();
    expect(progress()).toBe("Step 2 of 2");
    expect(error("terms")).toBeUndefined();
    expect(onSubmit).not.toHaveBeenCalled();
    type("terms", "yes");
    await enter();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    // The step is not among the values.
    expect(onSubmit).toHaveBeenCalledWith({ name: "x", terms: "yes" }, true);
  });

  it("goes back without a check, and keeps values and errors", async () => {
    await showSteps();
    expect(button("Back")).toBeNull();
    type("name", "x");
    await click("Next");
    await click("Submit");
    expect(error("terms")).toBe(REQUIRED);
    type("name", "");
    await click("Back");
    expect(progress()).toBe("Step 1 of 2");
    expect(error("name")).toBeUndefined();
    type("name", "y");
    await click("Next");
    expect(error("terms")).toBe(REQUIRED);
  });

  it("waits for rules that are asynchronous or loaded on demand", async () => {
    const custom = vi.fn(async (value: any) => value === "ok");
    await showSteps([
      step("one", [
        text("a", { validation: [{ type: "custom", custom }] }),
        text("u", { validation: [{ type: "url" }] }),
        text("p", {
          validation: [{ type: "password", requireNumber: true }],
        }),
      ]),
      step("two", []),
    ]);
    for (const id of ["a", "u", "p"]) type(id, "not valid");
    await click("Next");
    await waitFor(() => expect(focused()).toBe(byId("a")));
    for (const id of ["a", "u", "p"]) expect(error(id)).toBeTruthy();
    expect(progress()).toBe("Step 1 of 2");
    type("a", "ok");
    type("u", "https://example.com");
    type("p", "Passw0rd!");
    await click("Next");
    await waitFor(() => expect(progress()).toBe("Step 2 of 2"));
  });

  it("ignores a second Next while the first is being checked", async () => {
    let finish = (_: boolean) => {};
    const custom = vi.fn(() => new Promise<boolean>((r) => (finish = r)));
    await showSteps([
      step("one", [
        text("a", { _defaultValue: "x", validation: [{ custom }] }),
      ]),
      step("two", []),
      step("three", []),
    ]);
    await click("Next");
    await click("Next");
    expect(custom).toHaveBeenCalledTimes(1);
    await act(async () => finish(true));
    expect(progress()).toBe("Step 2 of 3");
  });

  it("ignores the second click of a double click, but not a later one", async () => {
    const { onSubmit } = await showSteps([
      step("one", []),
      step("two", []),
      step("three", []),
    ]);
    await click("Next", { detail: 1 });
    await click("Next", { detail: 2 });
    expect(progress()).toBe("Step 2 of 3");
    await click("Next", { detail: 1 });
    await click("Submit", { detail: 2 });
    expect(onSubmit).not.toHaveBeenCalled();
    await click("Back", { detail: 1 });
    await click("Back", { detail: 2 });
    expect(progress()).toBe("Step 2 of 3");
    await click("Next", { detail: 1 });
    await click("Submit", { detail: 1 });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("gives up a slow Next when the user goes back", async () => {
    const finish: Record<string, (isValid: boolean) => void> = {};
    const slow = (id: string) =>
      text(id, {
        _defaultValue: "x",
        validation: [
          {
            custom: () =>
              new Promise<boolean>((resolve) => (finish[id] = resolve)),
          },
        ],
      });
    await showSteps([
      step("one", [text("a")]),
      step("two", [slow("b")]),
      step("three", []),
    ]);
    await click("Next");
    expect(progress()).toBe("Step 2 of 3");
    await click("Next");
    const first = finish.b;
    await click("Back");
    // The form is free for another Next at once.
    await click("Next");
    expect(progress()).toBe("Step 2 of 3");
    await act(async () => first(true));
    expect(progress()).toBe("Step 2 of 3");
    await click("Next");
    await act(async () => finish.b(true));
    expect(progress()).toBe("Step 3 of 3");
  });
});

describe("steps that come and go", () => {
  it("skips a hidden step and counts the visible ones", async () => {
    const { onSubmit } = await showSteps();
    type("name", "x");
    expect(progress()).toBe("Step 1 of 2");
    type("kind", "company");
    expect(progress()).toBe("Step 1 of 3");
    await click("Next");
    expect(isShown("vat")).toBe(true);
    await click("Next");
    expect(error("vat")).toBe(REQUIRED);
    type("vat", "1");
    await click("Next");
    expect(isShown("terms")).toBe(true);

    // Hidden again: not checked, but its value is sent, as for hidden fields.
    type("vat", "");
    type("kind", "person");
    expect(progress()).toBe("Step 2 of 2");
    expect(isShown("terms")).toBe(true);
    type("terms", "yes");
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledWith(
      { name: "x", kind: "person", vat: "", terms: "yes" },
      true
    );
  });

  it("stays on the step when one appears before it", async () => {
    await showSteps(
      [
        step("one", [text("a")], {
          visibility: { dependsOn: "show", condition: "equals", value: "1" },
        }),
        step("two", [text("b")]),
        step("three", []),
      ],
      { before: [text("show")] }
    );
    expect(isShown("b")).toBe(true);
    type("show", "1");
    expect(isShown("b")).toBe(true);
    expect(progress()).toBe("Step 2 of 3");
  });

  it("moves to the nearest step before one that gets hidden", async () => {
    const onlyIf = (value: string) => ({
      visibility: { not: { dependsOn: "off", condition: "contains", value } },
    });
    await showSteps(
      [
        step("one", [text("a")]),
        step("two", [text("b")], onlyIf("2")),
        step("three", [text("c")], onlyIf("3")),
        step("four", []),
      ],
      { before: [text("off", { _defaultValue: "-" })] }
    );
    await click("Next");
    await click("Next");
    byId("off").focus();
    type("off", "3");
    expect(isShown("b")).toBe(true);
    // The user is somewhere else, and stays there.
    expect(focused()).toBe(byId("off"));
    type("off", "23");
    expect(isShown("a")).toBe(true);
    type("off", "-");
    expect(isShown("a")).toBe(true);
  });

  it("follows a computed visibility and label", async () => {
    await showSteps(
      [
        step("one", [text("a")]),
        step("two", [text("b")], {
          visibility: ({ values }: any) => values.a === "1",
          label: ({ values }: any) => `For ${values.a}`,
        }),
        step("three", []),
      ],
      { field: { progressText: "{{current}}/{{total}} {{label}}" } }
    );
    expect(progress()).toBe("1/2 one");
    type("a", "1");
    await click("Next");
    expect(progress()).toBe("2/3 For 1");
  });

  it("keeps the submit button when no step is visible", async () => {
    const { onSubmit } = await showSteps([
      step("one", [text("a", { required: true })], { visibility: false }),
    ]);
    expect(progress()).toBeUndefined();
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledWith({}, true);
  });

  it("does not check fields that are hidden in the step", async () => {
    await showSteps([
      step("one", [text("a", { required: true, visibility: false })]),
      step("two", []),
    ]);
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
  });
});

describe("the last step", () => {
  it("shows the form's own submit button, and only there", async () => {
    await showSteps(threeSteps(), {
      options: { submit: { text: "Create", className: "mine" } },
    });
    expect(button("Create")).toBeNull();
    type("name", "x");
    await click("Next");
    expect(button("Next")).toBeNull();
    expect(screen.getAllByText("Create")).toHaveLength(1);
    expect(button("Create")).toHaveClass("mine");
  });

  it("opens the first step with an error and focuses the field", async () => {
    const { onSubmit } = await showSteps([
      step("one", [
        text("a"),
        text("copy", {
          validation: [{ type: "equalTo", equalTo: "{{last}}" }],
        }),
      ]),
      step("two", [text("b")]),
      step("three", [text("last"), text("c", { required: true })]),
    ]);
    type("copy", "x");
    await click("Next");
    await waitFor(() => expect(progress()).toBe("Step 2 of 3"));
    await click("Next");
    type("last", "y");
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][1]).toBe(false);
    await waitFor(() => expect(progress()).toBe("Step 1 of 3"));
    expect(focused()).toBe(byId("copy"));
    expect(error("copy")).toBe("Values do not match.");
  });

  it("leaves the step alone when the error is outside of the steps", async () => {
    await showSteps([step("one", []), step("two", [])], {
      after: [text("outside", { required: true })],
    });
    await click("Next");
    await click("Submit");
    expect(error("outside")).toBe(REQUIRED);
    expect(progress()).toBe("Step 2 of 2");
  });

  it("is the only one that submit.disabled blocks", async () => {
    const { onSubmit } = await showSteps(threeSteps(), {
      options: { submit: { disabled: true } },
    });
    expect(button("Next").disabled).toBe(false);
    type("name", "x");
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
    expect(button("Submit").disabled).toBe(true);
    await enter();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(error("terms")).toBeUndefined();
  });
});

describe("what stays between steps", () => {
  it("the fields of a visited step, with their own state", async () => {
    const Counter = () => {
      const [count, setCount] = useState(0);
      return (
        <button type="button" onClick={() => setCount(count + 1)}>
          count {count}
        </button>
      );
    };
    registerField("counter", Counter);
    try {
      await showSteps([
        step("one", [
          { fieldId: "n", type: "counter" },
          { fieldId: "file", type: "file", label: "File" },
        ]),
        step("two", [text("b")]),
      ]);
      expect(byId("b")).toBeNull();
      await click("count 0");
      const input = byId("one").querySelector("input[type=file]");
      await click("Next");
      expect(isShown("one")).toBe(false);
      await click("Back");
      expect(button("count 1")).toBeTruthy();
      expect(byId("one").querySelector("input[type=file]")).toBe(input);
    } finally {
      unregisterField("counter");
    }
  });

  it("nothing after resetForm, which goes back to the first step", async () => {
    let resetForm = () => {};
    const Outside = () => {
      resetForm = useFormActions().resetForm;
      return <button type="button">Outside</button>;
    };
    registerField("outside", Outside);
    try {
      await showSteps(threeSteps(), {
        after: [{ fieldId: "o", type: "outside" }],
      });
      type("name", "x");
      await click("Next");
      act(() => button("Outside").focus());
      act(() => resetForm());
      expect(progress()).toBe("Step 1 of 2");
      expect(byId("name").value).toBe("");
      expect(byId("terms")).toBeNull();
      expect(focused()).toBe(button("Outside"));
    } finally {
      unregisterField("outside");
    }
  });

  it("no re-render of the other fields while typing", async () => {
    const renders: Record<string, number> = {};
    const Counted = React.memo(({ fieldId }: any) => {
      renders[fieldId] = (renders[fieldId] ?? 0) + 1;
      return null;
    });
    registerField("counted", Counted);
    try {
      await showSteps([
        step("one", [text("a"), { fieldId: "x", type: "counted" }]),
        step("two", [text("b"), { fieldId: "y", type: "counted" }]),
      ]);
      await click("Next");
      const before = { ...renders };
      type("b", "1");
      type("b", "12");
      await sleep(600);
      expect(renders).toEqual(before);
    } finally {
      unregisterField("counted");
    }
  });
});

describe("dependent options with a debounce", () => {
  const city = {
    fieldId: "city",
    type: "select",
    label: "city",
    dynamicOptions: {
      endpoint: "/steps-cities/{{country}}",
      dependsOn: ["country"],
    },
  };

  it("are loaded before Next goes on, and a dropped choice is noticed", async () => {
    const fetch = vi.fn(async (url: any) =>
      json(String(url).includes("/A") ? ["a1"] : ["b1"])
    );
    vi.stubGlobal("fetch", fetch);
    try {
      const { onSubmit } = await showSteps(
        [
          step("one", [text("country"), { ...city, required: true }]),
          step("two", [], {
            visibility: { dependsOn: "city", condition: "equals", value: "a1" },
          }),
        ],
        { options: { debounce: 60 } }
      );
      type("country", "A");
      await waitFor(() => expect(byId("city").options.length).toBe(2));
      type("city", "a1");
      await sleep(100);
      expect(button("Next")).toBeTruthy();
      type("country", "B");
      // The choice is dropped, so that there is no second step any more. That
      // must not turn this Next into a submit.
      await click("Next");
      await waitFor(() => expect(progress()).toBe("Step 1 of 1"));
      await sleep(20);
      expect(byId("city").value).toBe("");
      expect(onSubmit).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
