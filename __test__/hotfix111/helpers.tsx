import { DynamicForm } from "@/index";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { expect, vi } from "vitest";

export const schema = (fields: any[], rest: any = {}): any => ({
  formId: "f",
  fields,
  ...rest,
});

export const text = (fieldId: string, rest: any = {}) => ({
  fieldId,
  type: "text",
  label: fieldId,
  ...rest,
});

export const byId = (id: string) => document.getElementById(id) as any;

export const type = (id: string, value: string) =>
  fireEvent.change(byId(id), { target: { value } });

/** Renders a form and waits until every on-demand field type has loaded. */
export const renderForm = async (
  fields: any[],
  { props = {}, strict = false, ...rest }: any = {}
) => {
  const onSubmit = vi.fn();
  const view = render(
    <DynamicForm
      formData={schema(fields, rest)}
      onSubmit={onSubmit}
      {...props}
    />,
    { wrapper: strict ? React.StrictMode : undefined }
  );
  await screen.findByText(rest.options?.submit?.text ?? "Submit");
  const submit = async () => {
    await act(async () => {
      fireEvent.submit(view.container.querySelector("form")!);
    });
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, isValid] = onSubmit.mock.lastCall!;
    onSubmit.mockClear();
    return { values, isValid } as { values: any; isValid: boolean };
  };
  return { ...view, onSubmit, submit };
};

export const json = (body: unknown, init: any = {}) => ({
  ok: true,
  status: 200,
  json: async () => body,
  ...init,
});

export const sleep = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
