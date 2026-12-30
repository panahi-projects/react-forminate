import { DynamicForm, FormThemeProvider } from "@/index";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React, { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";
import {
  button,
  click,
  enter,
  error,
  focused,
  isShown,
  progress,
  step,
  wizard,
} from "../release140/steps";
import {
  enabled,
  items,
  lockedUnless,
  openStep,
  reset,
  resetField,
  showStepper,
  states,
  stepButton,
  stepper,
} from "./stepper";

afterEach(() => vi.restoreAllMocks());

const four = () => [
  step("one", [text("a", { required: true })]),
  step("two", [text("b", { required: true })]),
  step("three", [text("c")]),
  step("four", [text("d")]),
];

describe("what a stepper shows", () => {
  it("is a labelled list of steps", async () => {
    await showStepper(four());
    const nav = screen.getByRole("navigation", { name: "Steps" });
    expect(nav).toBe(byId("nav"));
    expect(nav).toHaveAttribute("aria-live", "off");
    expect(nav).not.toHaveAttribute("aria-invalid");
    expect(nav.dataset).toMatchObject({
      variant: "numbers",
      orientation: "horizontal",
    });
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(stepButton(1)).toHaveAttribute("aria-current", "step");
    expect(stepButton(1)).toHaveAccessibleName("one");
    expect(stepButton(1).type).toBe("button");
    expect(states()).toEqual([
      "visited current",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
  });

  it("follows Next, Back, errors and a reset", async () => {
    await showStepper(four(), { after: [resetField] });
    await click("Next");
    expect(states()[0]).toBe("error current");
    expect(stepButton(1)).toHaveAccessibleName("one , has errors");
    type("a", "x");
    await click("Next");
    expect(states()).toEqual([
      "done",
      "visited current",
      "upcoming",
      "upcoming",
    ]);
    expect(stepButton(1)).toHaveAccessibleName("one , completed");
    await click("Back");
    expect(states().slice(0, 2)).toEqual(["done current", "visited"]);
    await reset();
    expect(states().slice(0, 2)).toEqual(["visited current", "upcoming"]);
  });

  it("leaves hidden steps out and shows computed labels", async () => {
    await showStepper([
      step("one", [text("a")]),
      step("two", [], {
        visibility: { dependsOn: "a", condition: "equals", value: "1" },
        label: ({ values }: any) => `For ${values.a}`,
      }),
      step("three", []),
    ]);
    expect(items()).toHaveLength(2);
    type("a", "1");
    expect(items()).toHaveLength(3);
    expect(stepButton(2)).toHaveAccessibleName("For 1");
  });

  it("does not take the name of an object method for an error", async () => {
    await showStepper([step("one", [text("constructor")]), step("two", [])]);
    expect(states()[0]).toBe("visited current");
  });

  it("ignores an error of a field that is hidden by now", async () => {
    await showStepper([
      step("one", [
        text("a"),
        text("b", {
          required: true,
          visibility: {
            not: { dependsOn: "a", condition: "equals", value: "1" },
          },
        }),
      ]),
      step("two", []),
    ]);
    await click("Next");
    expect(states()[0]).toBe("error current");
    type("a", "1");
    expect(states()[0]).toBe("visited current");
  });

  it("marks a locked step, in its own words too", async () => {
    await showStepper(
      [step("one", []), step("two", [], { stepLocked: true })],
      { nav: { lockedText: "gesperrt" } }
    );
    expect(states()[1]).toBe("upcoming locked");
    expect(stepButton(2)).toHaveAccessibleName("two , gesperrt");
  });

  it.each([
    ["before", { before: [stepper()] }],
    ["after", { after: [stepper()] }],
  ])("works %s the steps, also in strict mode", async (_, place: any) => {
    const { before = [], after = [] } = place;
    render(
      <StrictMode>
        <DynamicForm formData={schema([...before, wizard(four()), ...after])} />
      </StrictMode>
    );
    await waitFor(() => expect(byId("nav")).toBeTruthy());
    type("a", "x");
    await click("Next");
    expect(states().slice(0, 2)).toEqual(["done", "visited current"]);
    await openStep(1);
    expect(isShown("a")).toBe(true);
  });

  it("works beside the steps, in a container", async () => {
    render(
      <DynamicForm
        formData={schema([
          {
            fieldId: "row",
            type: "container",
            as: "div",
            fields: [stepper({ orientation: "vertical" }), wizard(four())],
          },
        ])}
      />
    );
    await waitFor(() => expect(byId("nav")).toBeTruthy());
    expect(byId("nav").dataset.orientation).toBe("vertical");
    expect(items()).toHaveLength(4);
  });

  it("shows nothing without steps, or for other ones", async () => {
    render(
      <DynamicForm
        formData={schema([
          text("x"),
          stepper(),
          stepper({ fieldId: "other", for: "x" }),
          wizard(four()),
        ])}
      />
    );
    await waitFor(() => expect(byId("nav")).toBeTruthy());
    expect(byId("other")).toBeNull();
  });
});

describe("opening a step", () => {
  it("goes back at once, and to steps that were seen", async () => {
    await showStepper(four());
    expect(enabled()).toEqual([true, false, false, false]);
    await openStep(2);
    expect(progress()).toBe("Step 1 of 4");
    type("a", "x");
    await click("Next");
    type("b", "x");
    await click("Next");
    expect(enabled()).toEqual([true, true, true, false]);
    await openStep(1);
    expect(progress()).toBe("Step 1 of 4");
    expect(focused()?.textContent).toBe("Step 1 of 4");
    await openStep(3);
    expect(progress()).toBe("Step 3 of 4");
  });

  it("checks the current step and those in between on the way", async () => {
    await showStepper(four(), { nav: { allow: "any" } });
    expect(enabled()).toEqual([true, true, true, true]);
    await openStep(4);
    expect(focused()).toBe(byId("a"));
    type("a", "x");
    await openStep(4);
    // It was never shown, and has an error.
    expect(progress()).toBe("Step 2 of 4");
    await waitFor(() => expect(focused()).toBe(byId("b")));
    type("b", "x");
    await openStep(4);
    expect(progress()).toBe("Step 4 of 4");
    expect(states()).toEqual(["done", "done", "done", "visited current"]);
  });

  it("stops at a lock, and not at one that was passed", async () => {
    await showStepper(
      [
        step("one", []),
        step("two", [], { stepLocked: lockedUnless("ok") }),
        step("three", []),
      ],
      { nav: { allow: "any" }, before: [text("ok")] }
    );
    expect(enabled()).toEqual([true, false, false]);
    await openStep(3);
    expect(progress()).toBe("Step 1 of 3");
    type("ok", "yes");
    await openStep(3);
    expect(progress()).toBe("Step 3 of 3");
    type("ok", "");
    expect(enabled()).toEqual([true, false, true]);
    await openStep(2);
    expect(progress()).toBe("Step 3 of 3");
    await openStep(1);
    await openStep(3);
    expect(progress()).toBe("Step 3 of 3");
  });

  it("focuses the current step", async () => {
    await showStepper(four());
    await openStep(1);
    expect(focused()?.textContent).toBe("Step 1 of 4");
    expect(error("a")).toBeUndefined();
  });

  it("does nothing with allow none or disabled", async () => {
    const { unmount } = await showStepper(four(), { nav: { allow: "none" } });
    expect(byId("nav").querySelector("button")).toBeNull();
    expect(items()[0].firstElementChild).toHaveAttribute(
      "aria-current",
      "step"
    );
    unmount();
    await showStepper(four(), { nav: { disabled: true, allow: "any" } });
    expect(enabled()).toEqual([false, false, false, false]);
  });

  describe("during a slow check", () => {
    const slow = () => {
      const finish: ((isValid: boolean) => void)[] = [];
      const custom = vi.fn(
        () => new Promise<boolean>((resolve) => finish.push(resolve))
      );
      return {
        custom,
        finish: (isValid = true) =>
          act(async () => finish.splice(0).forEach((f) => f(isValid))),
        steps: [
          step("one", [
            text("a", { _defaultValue: "x", validation: [{ custom }] }),
          ]),
          step("two", [text("b")]),
          step("three", []),
        ],
      };
    };

    it("does not start it again for a second click", async () => {
      const { custom, finish, steps } = slow();
      await showStepper(steps, { nav: { allow: "any" } });
      await openStep(3);
      await openStep(3);
      expect(custom).toHaveBeenCalledTimes(1);
      await finish();
      expect(progress()).toBe("Step 3 of 3");
      // Once it is over, a click counts again.
      await openStep(1);
      await openStep(3);
      await finish();
      expect(progress()).toBe("Step 3 of 3");
    });

    it("the last request wins", async () => {
      const { finish, steps } = slow();
      await showStepper(steps, { nav: { allow: "any" } });
      await openStep(3);
      await openStep(2);
      await finish();
      expect(progress()).toBe("Step 2 of 3");
      await openStep(1);
      await openStep(3);
      await enter();
      await finish();
      expect(progress()).toBe("Step 2 of 3");
    });

    it("a reset gives it up", async () => {
      const { finish, steps } = slow();
      await showStepper(steps, {
        nav: { allow: "any" },
        after: [resetField],
      });
      await openStep(3);
      await reset();
      await finish();
      expect(progress()).toBe("Step 1 of 3");
    });

    it("counts as Back for a submit that is being checked", async () => {
      const { custom, finish } = slow();
      const { onSubmit } = await showStepper([
        step("one", [text("b")]),
        step("two", [
          text("a", { _defaultValue: "x", validation: [{ custom }] }),
        ]),
      ]);
      await click("Next");
      await click("Submit");
      await openStep(1);
      type("b", "changed");
      await finish();
      await sleep(0);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(progress()).toBe("Step 1 of 2");
    });

    it("waits for a change that is still being debounced", async () => {
      const { finish, steps } = slow();
      await showStepper(steps, {
        nav: { allow: "any" },
        options: { debounce: 300 },
      });
      type("a", "y");
      await openStep(2);
      await finish();
      await waitFor(() => expect(progress()).toBe("Step 2 of 3"));
    });
  });
});

describe("untrusted schemas and styles", () => {
  it("survives malformed properties", async () => {
    const trap = { toString: 1, valueOf: 1 };
    await showStepper([step("one", [], { label: trap }), step("two", [])], {
      nav: {
        variant: trap,
        orientation: "diagonal",
        allow: ["any"],
        doneText: trap,
        ariaLabel: trap,
        onclick: "alert(1)",
        dangerouslySetInnerHTML: { __html: "<b>x</b>" },
      },
    });
    expect(byId("nav").dataset).toMatchObject({
      variant: "numbers",
      orientation: "horizontal",
    });
    expect(byId("nav")).toHaveAttribute("aria-label", "Steps");
    expect(byId("nav")).not.toHaveAttribute("onclick");
    expect(byId("nav").querySelector("b")).toBeNull();
    expect(stepButton(1)).toHaveAccessibleName("1");
    await click("Next");
    expect(states()).toEqual(["done", "visited current"]);
  });

  it("gives its parts the classes of the theme and the field", async () => {
    const theme = {
      unstyled: true,
      fields: { stepper: { stepperItem: "item", stepperMarker: "marker" } },
      components: { button: () => <i>theme</i> },
    };
    render(
      <FormThemeProvider theme={theme}>
        <DynamicForm
          formData={schema([
            stepper({ className: "mine", classNames: { stepperLabel: "l" } }),
            wizard(four()),
          ])}
        />
      </FormThemeProvider>
    );
    await waitFor(() => expect(byId("nav")).toBeTruthy());
    expect(byId("nav").className).toBe("mine");
    expect(items()[0].className).toBe("item");
    expect(items()[0].querySelector(".marker")!.textContent).toBe("1");
    expect(items()[0].querySelector(".l")!.textContent).toBe("one");
    expect(byId("nav").querySelector("ol").hasAttribute("style")).toBe(false);
    // The theme's button component does not replace these.
    expect(stepButton(1).tagName).toBe("BUTTON");
  });

  it("has the default classes, unless they are turned off", async () => {
    const { unmount } = await showStepper(four());
    expect(byId("nav").className).toBe("form-stepper");
    expect(stepButton(1).className).toBe("form-stepper-button");
    unmount();
    await showStepper(four(), { options: { disableDefaultStyling: true } });
    expect(byId("nav").className).toBe("");
  });

  it("always lays a bar out horizontally", async () => {
    await showStepper(four(), {
      nav: { variant: "bar", orientation: "vertical" },
    });
    expect(byId("nav").dataset.orientation).toBe("horizontal");
  });

  it("does not submit the form", async () => {
    const { onSubmit } = await showStepper([step("one", [])]);
    fireEvent.click(stepButton(1));
    await sleep(0);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(button("Submit")).toBeTruthy();
  });
});
