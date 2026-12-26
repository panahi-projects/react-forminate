import { DynamicForm, useFormActions } from "@/index";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  byId,
  renderForm,
  schema,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

const deferred = () => {
  let resolve!: (value?: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const theForm = () => document.querySelector("form")!;
const submits: [string, () => void][] = [
  ["a click", () => fireEvent.click(screen.getByText("Submit"))],
  // What the browser does for Enter: a click on the default button.
  [
    "Enter",
    () => {
      fireEvent.keyDown(byId("a"), { key: "Enter" });
      theForm().querySelector<HTMLButtonElement>("[type=submit]")!.click();
    },
  ],
  ["requestSubmit", () => act(() => theForm().requestSubmit())],
];
const submit = async (how = submits[0][1]) => {
  how();
  await sleep(5);
};

afterEach(() => vi.restoreAllMocks());

describe("submitting twice", () => {
  it.each(submits)("ignores %s while onSubmit is pending", async (_, how) => {
    const request = deferred();
    const onSubmit = vi.fn(() => request.promise);
    await renderForm([text("a")], { props: { onSubmit } });
    await submit(how);
    await submit(how);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    request.resolve();
    await sleep(5);
    await submit(how);
    await submit(how);
    expect(onSubmit).toHaveBeenCalledTimes(3);
  });

  it.each(submits)("ignores %s while a rule is running", async (_, how) => {
    const rule = deferred();
    const custom = vi.fn(() => rule.promise);
    const { onSubmit } = await renderForm([
      text("a", { validation: [{ custom }], _defaultValue: "x" }),
    ]);
    await submit(how);
    await submit(how);
    expect(custom).toHaveBeenCalledTimes(1);
    rule.resolve(true);
    await sleep(5);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ a: "x" }, true);
    await submit(how);
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("lets a rejection through and accepts the next submit", async () => {
    const seen: unknown[] = [];
    const others = process.listeners("unhandledRejection");
    process.removeAllListeners("unhandledRejection");
    process.on("unhandledRejection", (reason) => seen.push(reason));
    try {
      const error = new Error("server down");
      const onSubmit = vi
        .fn()
        .mockImplementationOnce(async () => {
          throw error;
        })
        .mockImplementationOnce(() => {
          throw error;
        });
      await renderForm([text("a")], { props: { onSubmit } });
      await submit();
      expect(seen).toEqual([error]);
      await submit();
      expect(seen).toEqual([error, error]);
      await submit();
      expect(onSubmit).toHaveBeenCalledTimes(3);
      expect(seen).toHaveLength(2);
    } finally {
      process.removeAllListeners("unhandledRejection");
      others.forEach((other) => process.on("unhandledRejection", other as any));
    }
  });

  it("calls a synchronous onSubmit every time", async () => {
    const { submit, onSubmit } = await renderForm([text("a")]);
    await submit();
    await submit();
    fireEvent.click(screen.getByText("Submit"));
    await sleep(5);
    expect(onSubmit).toHaveBeenCalledTimes(1); // cleared by submit()
  });

  it("accepts a new entry after resetForm, and is not freed by the old one", async () => {
    const requests = [deferred(), deferred()];
    const onSubmit = vi
      .fn()
      .mockReturnValueOnce(requests[0].promise)
      .mockReturnValueOnce(requests[1].promise);
    await renderForm(
      [
        text("a", { _defaultValue: "1" }),
        { fieldId: "r", type: "button", text: "Reset", buttonType: "reset" },
      ],
      { props: { onSubmit } }
    );
    await submit();
    fireEvent.click(screen.getByText("Reset"));
    type("a", "2");
    await submit();
    expect(onSubmit.mock.calls).toEqual([
      [{ a: "1" }, true],
      [{ a: "2" }, true],
    ]);
    requests[0].resolve();
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(2);
    requests[1].resolve();
    await sleep(5);
    await submit();
    expect(onSubmit).toHaveBeenCalledTimes(3);
  });

  it("does not block the next form that takes its place", async () => {
    const first = vi.fn(() => new Promise(() => {}));
    const second = vi.fn();
    const step = (formId: string, onSubmit: any) => (
      <DynamicForm
        formData={{ ...schema([text("a")]), formId }}
        onSubmit={onSubmit}
      />
    );
    const { rerender } = render(step("one", first));
    await submit();
    rerender(step("two", second));
    await submit();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("can be unmounted while a submit is pending", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const rule = deferred();
    const { onSubmit, unmount } = await renderForm([
      text("a", {
        validation: [{ custom: () => rule.promise }],
        _defaultValue: "x",
      }),
    ]);
    await submit();
    unmount();
    rule.resolve(true);
    await sleep(5);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("scrolls to an error for a submit only, not while onSubmit is pending", async () => {
    const scroll = (Element.prototype.scrollIntoView = vi.fn());
    const SetError = () => {
      const { validateField } = useFormActions();
      return <i onClick={() => validateField("b", "")}>check b</i>;
    };
    await renderForm(
      [
        text("a", { required: true }),
        text("b", { required: true }),
        { fieldId: "c", type: "content", content: <SetError /> },
      ],
      {
        props: { onSubmit: () => new Promise(() => {}) },
        options: { scrollOnErrorValidation: true },
      }
    );
    await submit();
    await sleep(150);
    expect(scroll).toHaveBeenCalledTimes(1);
    type("a", "x");
    await sleep(700); // the error of a goes
    expect(byId("a-error")).toBeNull();
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});

// #44: a form with errors lost all of them, and its height, at each submit.
describe("submitting an invalid form again", () => {
  it.each([
    ["at once", undefined],
    ["after a slow rule", 50],
  ])("keeps the errors on screen when they come %s", async (_, delay) => {
    const custom = () => new Promise((r) => setTimeout(() => r(false), delay));
    const { container, submit } = await renderForm([
      text("a", { required: true }),
      text("b", {
        required: true,
        ...(delay && { _defaultValue: "x", validation: [{ custom }] }),
      }),
    ]);
    await submit();
    const counts: number[] = [];
    const count = () =>
      counts.push(container.querySelectorAll('[role="alert"]').length);
    const observer = new MutationObserver(count);
    observer.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    count();
    await submit();
    await sleep(20);
    count();
    observer.disconnect();
    expect(Math.min(...counts)).toBe(2);
  });
});
