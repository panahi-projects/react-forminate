import { act, fireEvent, render } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { DynamicForm, FormProvider } from "@/index";
import { byId, schema, text, type } from "../hotfix111/helpers";

const until = { not: { dependsOn: "a", condition: "equals", value: "1" } };
const fieldOf = (buttonType: string, rest: any = {}) => ({
  fieldId: buttonType,
  type: "button",
  text: buttonType,
  buttonType,
  ...rest,
});
const show = async (
  disabled: any = until,
  rest: any = {},
  options: any = {}
) => {
  const handlers = {
    submit: vi.fn(),
    reset: vi.fn(),
    button: vi.fn(),
    onSubmit: vi.fn(),
  };
  const view = render(
    <DynamicForm
      formData={schema(
        [
          text("a"),
          text("b", { required: true }),
          fieldOf("submit", { onClick: handlers.submit, ...rest }),
          fieldOf("reset", { onClick: handlers.reset }),
          fieldOf("button", { onClick: handlers.button }),
        ],
        { options: { submit: { disabled, visible: false }, ...options } }
      )}
      onSubmit={handlers.onSubmit}
    />
  );
  await vi.waitFor(() => expect(byId("submit")).toBeTruthy());
  return { ...view, ...handlers };
};
const form = () => document.querySelector("form") as HTMLFormElement;
const hasError = () => !!byId("b-error");
const click = (id: string) =>
  act(async () => {
    byId(id).click();
  });

describe("a submit button field while options.submit.disabled holds", () => {
  it("neither validates nor calls onClick, and is disabled", async () => {
    const { submit, onSubmit } = await show();
    const button = byId("submit");
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-disabled")).toBe("true");

    await click("submit");
    // Enter in a field clicks the form's first submit button, unless that is
    // disabled; requestSubmit clicks nothing.
    await act(async () => form().requestSubmit());
    await act(async () => {
      fireEvent.submit(form());
    });
    expect(submit).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(hasError()).toBe(false);
  });

  it("works again as soon as it does not hold", async () => {
    const { submit, onSubmit } = await show();
    type("a", "1");
    expect(byId("submit").disabled).toBe(false);
    expect(byId("submit").getAttribute("aria-disabled")).not.toBe("true");
    await click("submit");
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0].slice(1)).toEqual([{ a: "1" }, false]);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(hasError()).toBe(true);
    type("a", "2");
    expect(byId("submit").disabled).toBe(true);
    await click("submit");
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("asks at the click for what it could not see change", async () => {
    let isClosed = false;
    const onCustomClick = vi.fn();
    const { submit } = await show(() => isClosed, {
      events: { onCustomClick },
    });
    isClosed = true;
    // A new evaluation, as for the submit of the form itself.
    type("a", "x");
    await click("submit");
    expect(submit).not.toHaveBeenCalled();
    expect(onCustomClick).not.toHaveBeenCalled();
    expect(hasError()).toBe(false);
  });

  it("leaves reset and plain buttons alone", async () => {
    const { reset, button } = await show(true);
    for (const id of ["reset", "button"]) {
      expect(byId(id).disabled).toBe(false);
      expect(byId(id).getAttribute("aria-disabled")).not.toBe("true");
      await click(id);
    }
    expect(reset).toHaveBeenCalledTimes(1);
    expect(button).toHaveBeenCalledTimes(1);
  });

  it("follows the DynamicForm it is in, not the provider around it", async () => {
    const onClick = vi.fn();
    const fields = (id: string) => [
      fieldOf("submit", { fieldId: id, onClick }),
    ];
    render(
      <FormProvider
        formSchema={schema([...fields("one"), ...fields("two")], {
          options: { submit: { disabled: true } },
        })}
      >
        <DynamicForm formData={schema(fields("one"))} />
        <DynamicForm
          formData={schema(fields("two"), {
            options: { submit: { disabled: true } },
          })}
        />
      </FormProvider>
    );
    await vi.waitFor(() => expect(byId("two")).toBeTruthy());
    expect(byId("one").disabled).toBe(false);
    expect(byId("two").disabled).toBe(true);
    await click("one");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("two levels deep", async () => {
    render(
      <DynamicForm
        formData={schema(
          [
            text("a"),
            {
              fieldId: "c",
              type: "container",
              as: "div",
              fields: [
                {
                  fieldId: "g",
                  type: "group",
                  as: "div",
                  label: "g",
                  fields: [fieldOf("submit")],
                },
              ],
            },
          ],
          { options: { submit: { disabled: until } } }
        )}
      />
    );
    await vi.waitFor(() => expect(byId("submit")).toBeTruthy());
    expect(byId("submit").disabled).toBe(true);
    type("a", "1");
    expect(byId("submit").disabled).toBe(false);
  });
});
