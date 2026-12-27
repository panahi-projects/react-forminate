import { DynamicForm, registerField, unregisterField } from "@/index";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { schema } from "../hotfix111/helpers";
import { button, click, threeSteps, wizard } from "./steps";

// On its own: unregisterField takes the built-in type away too.
afterEach(() => unregisterField("multiStep"));

it("a registered multiStep field keeps the submit button of its form", async () => {
  registerField("multiStep", () => <p>mine</p>);
  const onSubmit = vi.fn();
  render(
    <DynamicForm
      formData={schema([wizard(threeSteps())])}
      onSubmit={onSubmit}
    />
  );
  await screen.findByText("Submit");
  expect(screen.getByText("mine")).toBeTruthy();
  expect(button("Next")).toBeNull();
  await click("Submit");
  expect(onSubmit).toHaveBeenCalledTimes(1);
});
