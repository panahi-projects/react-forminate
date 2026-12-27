import { DynamicForm } from "@/index";
import { validateSchema } from "@/validateSchema";
import { render, waitFor } from "@testing-library/react";
import React, { StrictMode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { schema, text, type } from "../hotfix111/helpers";
import {
  button,
  click,
  progress,
  showSteps,
  step,
  threeSteps,
  wizard,
} from "./steps";

const at = (stepId: string, current: number, total: number) => ({
  stepId,
  current,
  total,
});

const watched = async (steps = threeSteps(), options: any = {}) => {
  const onStepChange = vi.fn();
  await showSteps(steps, { ...options, field: { onStepChange } });
  return {
    onStepChange,
    calls: () => onStepChange.mock.calls.map((c) => c[0]),
  };
};

describe("onStepChange", () => {
  it("is called for the first step, Next and Back", async () => {
    const { calls } = await watched();
    expect(calls()).toEqual([at("one", 1, 2)]);

    type("name", "Ada");
    await click("Next");
    await click("Back");
    expect(calls()).toEqual([
      at("one", 1, 2),
      at("three", 2, 2),
      at("one", 1, 2),
    ]);
  });

  it("is not called when Next fails", async () => {
    const { calls } = await watched();
    await click("Next");
    expect(calls()).toEqual([at("one", 1, 2)]);
  });

  it("is called when only the number of steps changes", async () => {
    const { calls } = await watched();
    type("kind", "company");
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(calls()[1]).toEqual(at("one", 1, 3));
  });

  it("is called when a final submit goes back to an earlier step", async () => {
    const { calls } = await watched([
      step("one", [text("a", { required: true })]),
      step("two", [text("b")]),
    ]);
    type("a", "x");
    await click("Next");
    type("a", "");
    await click("Submit");
    await waitFor(() => expect(progress()).toBe("Step 1 of 2"));
    expect(calls()).toEqual([
      at("one", 1, 2),
      at("two", 2, 2),
      at("one", 1, 2),
    ]);
  });

  it("can update a header outside an inline schema", async () => {
    const onStepChange = vi.fn();
    const App = () => {
      const [header, setHeader] = useState("");
      return (
        <>
          <h1>{header}</h1>
          <DynamicForm
            formData={schema([
              wizard([step("one", [text("a")]), step("two", [text("b")])], {
                onStepChange: (now: any) => {
                  onStepChange(now);
                  setHeader(`${now.current}/${now.total}`);
                },
              }),
            ])}
          />
        </>
      );
    };
    render(
      <StrictMode>
        <App />
      </StrictMode>
    );
    const header = () => document.querySelector("h1")?.textContent;
    await waitFor(() => expect(header()).toBe("1/2"));
    type("a", "kept");
    await waitFor(() => expect(button("Next")).toBeTruthy());
    await click("Next");
    expect(header()).toBe("2/2");
    await click("Back");
    expect((document.getElementById("a") as HTMLInputElement).value).toBe(
      "kept"
    );
    expect(onStepChange).toHaveBeenCalledTimes(3);
  });

  it("is not put on an element", async () => {
    const spy = vi.spyOn(console, "error");
    await watched();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("is accepted by validateSchema, and text in its place is not", () => {
    const steps = [step("one", [text("a")])];
    const check = (onStepChange: unknown) =>
      JSON.stringify(validateSchema(schema([wizard(steps, { onStepChange })])));
    expect(check(() => {})).not.toContain("onStepChange");
    expect(check("alert(1)")).toContain("onStepChange");
  });
});
