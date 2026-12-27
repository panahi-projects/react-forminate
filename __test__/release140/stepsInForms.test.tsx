import {
  DynamicForm,
  FormActionsContext,
  FormProvider,
  FormThemeProvider,
} from "@/index";
import { act, render, screen, waitFor } from "@testing-library/react";
import React, { useContext } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { byId, schema, text, type } from "../hotfix111/helpers";
import {
  button,
  click,
  enter,
  error,
  focused,
  progress,
  showSteps,
  step,
  threeSteps,
  wizard,
} from "./steps";

afterEach(() => vi.restoreAllMocks());

describe("accessibility", () => {
  it("moves the focus to the progress line, but not at first", async () => {
    await showSteps();
    expect(focused()).toBe(document.body);
    type("name", "x");
    await click("Next");
    expect(focused()?.textContent).toBe("Step 2 of 2");
    await click("Back");
    expect(focused()?.textContent).toBe("Step 1 of 2");
  });

  it("moves it to the step if there is no such line", async () => {
    await showSteps([step("one", []), step("two", [text("b")])], {
      field: { progressText: "" },
    });
    expect(progress()).toBeUndefined();
    await click("Next");
    expect(focused()).not.toBe(document.body);
    expect(focused()!.contains(byId("b"))).toBe(true);
    expect(focused()!.contains(button("Submit"))).toBe(false);
  });

  it("is a labelled group that is no live region", async () => {
    await showSteps(threeSteps(), { field: { label: "Sign up" } });
    const group = screen.getByRole("group", { name: "Sign up" });
    expect(group).toBe(byId("wizard"));
    expect(group).toHaveAttribute("aria-live", "off");
    expect(button("Next").type).toBe("submit");
    type("name", "x");
    await click("Next");
    expect(button("Back").type).toBe("button");
  });
});

describe("texts and styles", () => {
  it("uses the texts of the schema and ignores malformed ones", async () => {
    await showSteps([step("$& one", []), step("two", [])], {
      field: {
        nextText: "Weiter",
        backText: "Zurück",
        progressText: "{{label}}: {{current}} / {{total}} {{other}}",
      },
    });
    expect(progress()).toBe("$& one: 1 / 2 {{other}}");
    await click("Weiter");
    expect(button("Zurück")).toBeTruthy();
  });

  it("survives objects where text belongs", async () => {
    const trap = { toString: 1, valueOf: 1 };
    await showSteps([step("one", [], { label: trap }), step("two", [])], {
      field: {
        nextText: trap,
        backText: trap,
        progressText: trap,
        styles: "color: red",
      },
    });
    expect(progress()).toBe("Step 1 of 2");
    await click("Next");
    expect(button("Back")).toBeTruthy();
  });

  it("gives its parts the classes of the theme", async () => {
    const Button = ({ children, ...props }: any) => (
      <button {...props} data-mine>
        {children}
      </button>
    );
    const theme = {
      unstyled: true,
      classNames: { stepProgress: "progress", stepNav: "nav", submit: "go" },
      fields: { button: { button: "back" } },
      components: { button: Button },
    };
    render(
      <FormThemeProvider theme={theme}>
        <DynamicForm
          formData={schema([wizard([step("one", []), step("two", [])])])}
        />
      </FormThemeProvider>
    );
    await waitFor(() => expect(button("Next")).toBeTruthy());
    expect(screen.getByText("Step 1 of 2").className).toBe("progress");
    expect(button("Next").className).toBe("go");
    expect(button("Next")).toHaveAttribute("data-mine");
    expect(button("Next").parentElement!.className).toBe("nav");
    expect(button("Next").parentElement).not.toHaveAttribute("style");
    await click("Next");
    expect(button("Back").className).toBe("back");
  });

  it("prefers the button classes of the type itself", async () => {
    await showSteps([step("one", []), step("two", [])], {
      options: {
        theme: {
          fields: {
            button: { button: "all" },
            multiStep: { button: "steps" },
          },
        },
      },
    });
    await click("Next");
    expect(button("Back")).toHaveClass("form-button", "steps");
    expect(button("Back")).not.toHaveClass("all");
  });
});

describe("the form around the steps", () => {
  it("gets its submit button back when the steps go away", async () => {
    await showSteps(threeSteps(), {
      before: [text("off")],
      field: {
        visibility: ({ values }: any) => values.off !== "1",
      },
    });
    expect(button("Submit")).toBeNull();
    type("off", "1");
    expect(byId("wizard")).toBeNull();
    expect(button("Submit")).toBeTruthy();
    type("off", "0");
    expect(button("Submit")).toBeNull();
    expect(button("Next")).toBeTruthy();
  });

  it("can hold the steps two levels deep, and steps with nested groups", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        onSubmit={onSubmit}
        formData={schema([
          {
            fieldId: "c",
            type: "container",
            as: "div",
            fields: [
              step("g", [
                wizard([
                  step("one", [step("inner", [text("a", { required: true })])]),
                  step("two", [text("b")]),
                ]),
              ]),
            ],
          },
        ])}
      />
    );
    await waitFor(() => expect(button("Next")).toBeTruthy());
    await click("Next");
    expect(error("a")).toBeTruthy();
    expect(focused()).toBe(byId("a"));
    type("a", "x");
    await click("Next");
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledWith({ a: "x" }, true);
  });

  it("is only the one the steps are in", async () => {
    const onSubmit = vi.fn();
    const steps = [wizard([step("one", [text("a")]), step("two", [])])];
    render(
      <FormProvider formSchema={schema([...steps, text("other")])}>
        <DynamicForm formData={schema(steps, { formId: "f1" })} />
        <DynamicForm
          formData={schema([text("other")], { formId: "f2" })}
          onSubmit={onSubmit}
        />
      </FormProvider>
    );
    await waitFor(() => expect(button("Next")).toBeTruthy());
    expect(progress()).toBe("Step 1 of 2");
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(progress()).toBe("Step 1 of 2");
  });

  it("works in strict mode", async () => {
    const onSubmit = vi.fn();
    render(
      <React.StrictMode>
        <DynamicForm
          formData={schema([wizard([step("one", []), step("two", [])])])}
          onSubmit={onSubmit}
        />
      </React.StrictMode>
    );
    await waitFor(() => expect(button("Next")).toBeTruthy());
    expect(button("Submit")).toBeNull();
    await enter();
    expect(progress()).toBe("Step 2 of 2");
    expect(onSubmit).not.toHaveBeenCalled();
    await enter();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("can have a provider that overrides the actions", async () => {
    const validateForm = vi.fn();
    const Override = ({ children }: any) => {
      const actions = useContext(FormActionsContext)!;
      validateForm.mockImplementation(actions.validateForm);
      return (
        <FormActionsContext.Provider value={{ ...actions, validateForm }}>
          {children}
        </FormActionsContext.Provider>
      );
    };
    const Provider = ({ children, ...props }: any) => (
      <FormProvider {...props}>
        <Override>{children}</Override>
      </FormProvider>
    );
    const { onSubmit } = await showSteps(
      threeSteps(),
      {},
      {
        customProvider: Provider,
      }
    );
    await click("Next");
    expect(validateForm.mock.lastCall![1]).toEqual(["one", "name", "kind"]);
    expect(error("name")).toBeTruthy();
    expect(focused()).toBe(byId("name"));
    type("name", "x");
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
    type("name", "");
    await click("Submit");
    expect(validateForm.mock.lastCall![1]).toBeUndefined();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(progress()).toBe("Step 1 of 2"));
    expect(focused()).toBe(byId("name"));
  });

  it("can come from a server", async () => {
    const formData = schema([wizard(threeSteps())]);
    const html = renderToString(<DynamicForm formData={formData} />);
    const container = document.createElement("div");
    document.body.append(container);
    container.innerHTML = html;
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <DynamicForm formData={formData} />, {
        onRecoverableError,
      });
    });
    await waitFor(() => expect(button("Next")).toBeTruthy());
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });
});
