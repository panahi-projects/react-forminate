import { act, fireEvent, render, waitFor } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";
import { button, click, enter, form, step, wizard } from "../release140/steps";
import { lockedUnless } from "./stepper";

const STEPS = "@/components/Fields/MultiStepField";
let lib: typeof import("@/index");
let finish: (error?: Error) => Promise<void>;

/** A library that has loaded nothing yet, but for the steps, held until `finish`. */
beforeEach(async () => {
  vi.resetModules();
  let settle = (_?: Error) => {};
  const held = new Promise<Error | undefined>((resolve) => (settle = resolve));
  vi.doMock(STEPS, async () => {
    const error = await held;
    if (error) throw error;
    return vi.importActual(STEPS);
  });
  lib = await import("@/index");
  finish = async (error) => {
    settle(error);
    await sleep(50);
  };
});

const go = (rest: any = {}) => ({
  fieldId: "go",
  type: "button",
  buttonType: "submit",
  text: "Go",
  ...rest,
});
const twoSteps = (lock?: any) => [
  step("one", [text("a", { required: true, _defaultValue: "1" })]),
  step("two", [text("b")], lock && { stepLocked: lock }),
];
const start = async (fields: any[], options?: any, Around: any = "div") => {
  const onSubmit = vi.fn();
  const formData = schema([text("q"), ...fields], { options });
  const ui = (data = formData, submit = onSubmit) => (
    <Around>
      <lib.DynamicForm formData={data} onSubmit={submit} />
    </Around>
  );
  const view = render(ui());
  // The other chunks are there, the one of the steps is not.
  await sleep(50);
  expect(form().getAttribute("aria-busy")).toBe("true");
  return {
    onSubmit,
    formData,
    unmount: view.unmount,
    show: (data: any, submit?: any) => view.rerender(ui(data, submit)),
  };
};
const progress = () => byId("wizard")?.querySelector("p")?.textContent;
const submitEvent = () => act(async () => void fireEvent.submit(form()));
const pressGo = () => click("Go");

describe("a submit while a field type is loading (#81)", () => {
  it.each<[string, () => Promise<void>, any]>([
    ["a submit event", submitEvent, undefined],
    ["requestSubmit", enter, undefined],
    ["a button field", pressGo, undefined],
    [
      "a button field without an overlay",
      pressGo,
      { loading: { visible: false } },
    ],
    ["a button field, unstyled", pressGo, { theme: { unstyled: true } }],
  ])("waits and acts as Next once, by %s", async (_, press, options) => {
    const onClick = vi.fn();
    const { onSubmit } = await start(
      [go({ onClick }), wizard(twoSteps())],
      options
    );
    await press();
    await press();
    await sleep(50);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    await finish();
    expect(progress()).toBe("Step 2 of 2");
    expect(onSubmit).not.toHaveBeenCalled();
    // As with a click in a middle step after loading.
    expect(onClick).toHaveBeenCalledTimes(press === pressGo ? 1 : 0);
    // Nothing is left pending.
    await click("Submit");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("does not get past a lock", async () => {
    const onClick = vi.fn();
    const { onSubmit } = await start([
      go({ onClick }),
      wizard(twoSteps(lockedUnless("q"))),
    ]);
    await pressGo();
    await finish();
    expect(progress()).toBe("Step 1 of 2");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("submits a form without steps once, with the values by then", async () => {
    const onClick = vi.fn();
    const hidden = wizard(twoSteps(), { visibility: false });
    const { onSubmit } = await start([go({ onClick }), hidden]);
    await enter();
    await pressGo();
    await pressGo();
    type("q", "late");
    await finish();
    for (const calls of [onSubmit.mock.calls, onClick.mock.calls]) {
      expect(calls).toHaveLength(1);
      expect(calls[0].slice(-2)).toEqual([{ q: "late", a: "1" }, true]);
    }
  });

  it("does not submit if the app prevents the submit of the click", async () => {
    const onClick = vi.fn();
    const custom = vi.fn((event: any) => event.preventDefault());
    const { onSubmit } = await start([
      go({ onClick, events: { onCustomClick: custom } }),
      wizard(twoSteps(), { visibility: false }),
    ]);
    await pressGo();
    await finish();
    expect(custom).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for options.submit.disabled after the loading", async () => {
    const disabled = lockedUnless("q");
    const { onSubmit } = await start(
      [wizard(twoSteps(), { visibility: false })],
      { submit: { disabled } }
    );
    await enter();
    await finish();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("acts as Next even if the submit is disabled", async () => {
    await start([wizard(twoSteps())], { submit: { disabled: true } });
    await enter();
    await finish();
    expect(progress()).toBe("Step 2 of 2");
  });

  it.each(["reset", "another form", "unmount"])(
    "is given up by: %s",
    async (what) => {
      const onClick = vi.fn();
      const fields = [
        go({ onClick }),
        { fieldId: "r", type: "button", buttonType: "reset", text: "Reset" },
        wizard(twoSteps(), { visibility: false }),
      ];
      const { onSubmit, formData, show, unmount } = await start(fields);
      await pressGo();
      if (what === "reset") await click("Reset");
      else if (what === "unmount") unmount();
      else show({ ...formData, formId: "other" });
      await finish();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(onClick).not.toHaveBeenCalled();
      if (what === "unmount") return;
      await click("Submit");
      expect(onSubmit).toHaveBeenCalledTimes(1);
    }
  );

  it("survives new props of the same form, and calls the new handlers", async () => {
    const [oldClick, newClick, newSubmit] = [vi.fn(), vi.fn(), vi.fn()];
    const fields = (onClick: any) => [
      text("q"),
      go({ onClick }),
      wizard(twoSteps(), { visibility: false }),
    ];
    const { onSubmit, show } = await start(fields(oldClick).slice(1));
    await pressGo();
    show(schema(fields(newClick)), newSubmit);
    await finish();
    for (const old of [onSubmit, oldClick]) expect(old).not.toHaveBeenCalled();
    for (const fn of [newSubmit, newClick]) expect(fn).toHaveBeenCalledTimes(1);
  });

  it("submits nothing if the chunk fails to load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    class Boundary extends React.Component<any> {
      state = { failed: false };
      static getDerivedStateFromError = () => ({ failed: true });
      render = () => (this.state.failed ? "failed" : this.props.children);
    }
    const onClick = vi.fn();
    const { onSubmit } = await start(
      [go({ onClick }), wizard(twoSteps())],
      undefined,
      Boundary
    );
    await pressGo();
    await finish(new Error("offline"));
    await waitFor(() => expect(document.body).toHaveTextContent("failed"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("does not wait if everything is loaded", async () => {
    const onSubmit = vi.fn();
    render(
      <lib.DynamicForm formData={schema([text("q")])} onSubmit={onSubmit} />
    );
    fireEvent.submit(form());
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(button("Submit")).toBeTruthy();
  });
});
