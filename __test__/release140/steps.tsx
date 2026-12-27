import { DynamicForm } from "@/index";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { vi } from "vitest";
import { byId, schema, text } from "../hotfix111/helpers";

export const step = (fieldId: string, fields: any[], rest: any = {}) => ({
  fieldId,
  type: "group",
  label: fieldId,
  fields,
  ...rest,
});

export const wizard = (steps: any[], rest: any = {}) => ({
  fieldId: "wizard",
  type: "multiStep",
  fields: steps,
  ...rest,
});

/** Three steps; the second one is there only while `kind` is "company". */
export const threeSteps = () => [
  step("one", [text("name", { required: true }), text("kind")]),
  step("two", [text("vat", { required: true })], {
    visibility: { dependsOn: "kind", condition: "equals", value: "company" },
  }),
  step("three", [text("terms", { required: true })]),
];

export const showSteps = async (
  steps: any[] = threeSteps(),
  { field = {}, before = [], after = [], ...rest }: any = {},
  props: any = {}
) => {
  const onSubmit = vi.fn();
  const view = render(
    <DynamicForm
      formData={schema([...before, wizard(steps, field), ...after], rest)}
      onSubmit={onSubmit}
      {...props}
    />
  );
  await waitFor(() => {
    // Other field types can still be loading when the steps are there.
    if (!byId("wizard") || form().getAttribute("aria-busy") !== "false")
      throw new Error("not loaded");
  });
  return { ...view, onSubmit };
};

export const form = () => document.querySelector("form") as HTMLFormElement;
export const button = (name: string) =>
  screen.queryByRole("button", { name }) as HTMLButtonElement;
export const click = (name: string, init?: any) =>
  act(async () => {
    fireEvent.click(button(name), init);
  });
/** What Enter does in a field. */
export const enter = () => act(async () => form().requestSubmit());
export const progress = () =>
  byId("wizard").querySelector("p")?.textContent as string | undefined;
export const isShown = (id: string) =>
  !!byId(id) && !byId(id).closest("[hidden]");
export const error = (id: string) =>
  byId(`${id}-error`)?.textContent as string | undefined;
export const focused = () => document.activeElement;
