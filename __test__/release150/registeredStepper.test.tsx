import {
  DynamicForm,
  registerField,
  unregisterField,
  validateSchema,
} from "@/index";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { schema, text } from "../hotfix111/helpers";
import { step, wizard } from "../release140/steps";
import { stepper } from "./stepper";

// On its own: unregisterField takes the built-in type away too.
afterEach(() => unregisterField("stepper"));

it("a stepper type that the app registered wins, with its own properties", async () => {
  const seen = vi.fn();
  registerField("stepper", (props: any) => {
    seen(props);
    return <p>mine</p>;
  });
  const own = { variant: "round", for: 3, stepLocked: "x", steps: ["a"] };
  const formData = schema([
    stepper(own),
    wizard([step("one", [text("a")]), step("two", [])]),
  ]);
  render(<DynamicForm formData={formData} />);
  await screen.findByText("mine");
  expect(seen.mock.lastCall![0]).toMatchObject(own);
  expect(document.querySelector("nav")).toBeNull();
  expect(validateSchema(formData)).toEqual([]);
});
