import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { DynamicForm, FormThemeProvider } from "@/index";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";

const button = () => document.querySelector(".submit-button") as any;
const form = () => document.querySelector("form") as HTMLFormElement;
const send = async () => {
  await act(async () => {
    fireEvent.submit(form());
  });
};
const show = (
  submit: any,
  props: any = {},
  fields = [text("a"), text("b")]
) => {
  const onSubmit = props.onSubmit ?? vi.fn();
  const view = render(
    <DynamicForm
      formData={schema(fields, { options: { submit } })}
      {...props}
      onSubmit={onSubmit}
    />
  );
  return { ...view, onSubmit };
};
const deferred = () => {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

describe("options.submit.disabled", () => {
  const until = { dependsOn: "a", condition: "equals", value: "1" };
  it.each<[string, any]>([
    ["a condition", { not: until }],
    [
      "fn with dependsOn",
      { fn: ({ values }: any) => values.a !== "1", dependsOn: ["a"] },
    ],
    ["fn", { fn: ({ values }: any) => values.a !== "1" }],
    ["a function", ({ values }: any) => values.a !== "1"],
    ["fn that returns a condition", { fn: () => ({ not: until }) }],
  ])(
    "%s disables the button, and Enter and requestSubmit",
    async (_, disabled) => {
      const { onSubmit } = show({ disabled });
      expect(button().disabled).toBe(true);
      expect(button().getAttribute("aria-disabled")).toBe("true");
      await send();
      await act(async () => form().requestSubmit());
      expect(onSubmit).not.toHaveBeenCalled();

      type("a", "1");
      expect(button().disabled).toBe(false);
      await send();
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ a: "1" }, true);
      type("a", "2");
      expect(button().disabled).toBe(true);
      await send();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    }
  );

  it("does not validate either", async () => {
    show({ disabled: true }, {}, [text("a", { required: true })]);
    await send();
    expect(byId("a-error")).toBeNull();
  });

  it("holds without the library's button", async () => {
    const { onSubmit } = show({ disabled: true, visible: false });
    await send();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each<[string, any, boolean]>([
    ["false", false, false],
    ["nothing", undefined, false],
    ["a malformed condition", { and: [] }, true],
    ["a promise", { fn: async () => false }, true],
  ])("%s", async (_, disabled, expected) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { onSubmit } = show({ disabled });
    expect(button().disabled).toBe(expected);
    await send();
    expect(onSubmit).toHaveBeenCalledTimes(expected ? 0 : 1);
  });
});

describe("options.submit.loadingText", () => {
  it("replaces the text for isLoading, for screen readers too", () => {
    show({ loadingText: "در حال ارسال" }, { isLoading: true });
    expect(button().textContent).toBe("در حال ارسال");
    expect(screen.getByRole("status").textContent).toBe("در حال ارسال");
    expect(button().disabled).toBe(true);
  });

  it("without it isLoading says what it always did", () => {
    show({}, { isLoading: true });
    expect(button().textContent).toBe("Submitting...");
    expect(screen.getByRole("status").textContent).toBe(
      "Form is submitting..."
    );
  });

  it("shows a pending promise, and keeps the focus on the button", async () => {
    const request = deferred();
    const onSubmit = vi.fn(() => request.promise);
    show({ loadingText: "Sending" }, { onSubmit });
    button().focus();
    await send();
    expect(button().textContent).toBe("Sending");
    expect(button().getAttribute("aria-disabled")).toBe("true");
    expect(button().disabled).toBe(false);
    expect(document.activeElement).toBe(button());
    await send();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => request.resolve());
    await sleep(5);
    expect(button().textContent).toBe("Submit");
    expect(button().getAttribute("aria-disabled")).toBe("false");
  });

  it("a pending promise shows nothing without it: apps have their own way", async () => {
    show({}, { onSubmit: () => new Promise(() => {}) });
    const before = button().outerHTML;
    await send();
    expect(button().outerHTML).toBe(before);
  });

  it("a reset frees the button for the next entry", async () => {
    show(
      { loadingText: "Sending" },
      { onSubmit: () => new Promise(() => {}) },
      [
        text("a"),
        {
          fieldId: "r",
          type: "button",
          text: "Reset",
          buttonType: "reset",
        } as any,
      ]
    );
    const reset = await screen.findByText("Reset");
    await send();
    expect(button().textContent).toBe("Sending");
    fireEvent.click(reset);
    expect(button().textContent).toBe("Submit");
  });
});

describe("render count", () => {
  it("only the button re-renders for a value it depends on", async () => {
    const forms = vi.fn();
    const buttons = vi.fn();
    const Button = (props: any) => {
      buttons();
      return <button {...props} />;
    };
    const theme = {
      components: { button: Button },
      mergeClassNames: (...names: string[]) => {
        if (names.join(" ").includes("form-content")) forms();
        return names.join(" ");
      },
    };
    render(
      <FormThemeProvider theme={theme}>
        <DynamicForm
          formData={schema([text("a"), text("b")], {
            options: {
              submit: {
                disabled: { dependsOn: "a", condition: "contains", value: "x" },
              },
            },
          })}
        />
      </FormThemeProvider>
    );
    await sleep(5);
    expect(forms).toHaveBeenCalled();
    forms.mockClear();
    buttons.mockClear();
    "hello"
      .split("")
      .forEach((_, i, all) => type("b", all.slice(0, i).join("")));
    await sleep(600);
    expect(buttons).not.toHaveBeenCalled();
    type("a", "x");
    expect(buttons).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Submit")).toBeDisabled();
    await sleep(600);
    expect(forms).not.toHaveBeenCalled();
  });
});
