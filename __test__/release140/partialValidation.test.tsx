import { DynamicForm, registerField, unregisterField } from "@/index";
import { useFormActions } from "@/hooks";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";
import { error } from "./steps";

let actions: ReturnType<typeof useFormActions>;
// Settles the check of a field with `slow`, in the order of the checks.
let settle: Record<string, ((isValid: boolean) => void)[]> = {};
const slow = (id: string) =>
  text(id, {
    _defaultValue: "x",
    validation: [
      {
        message: `${id} is wrong`,
        custom: () =>
          new Promise((resolve) => (settle[id] ??= []).push(resolve)),
      },
    ],
  });

const show = async (fields: any[], options = {}) => {
  const formData = schema(
    [...fields, { fieldId: "actions", type: "actions" }],
    {
      options,
    }
  );
  render(<DynamicForm formData={formData} />);
  await act(async () => {});
  return (fieldIds?: string[]) => actions.validateForm(formData, fieldIds);
};
const required = (id: string) => text(id, { required: true });

beforeEach(() => {
  settle = {};
  registerField("actions", () => {
    actions = useFormActions();
    return null;
  });
});
afterEach(() => unregisterField("actions"));

describe("validateForm with a list of fields", () => {
  it("checks only these and leaves the other errors alone", async () => {
    const validate = await show([required("a"), required("b"), required("c")]);
    await act(async () => expect(await validate(["a"])).toBe(false));
    expect(["a", "b", "c"].map((id) => !!error(id))).toEqual([
      true,
      false,
      false,
    ]);
    type("b", "x");
    await act(async () => expect(await validate(["b"])).toBe(true));
    expect(error("a")).toBeTruthy();
    type("a", "x");
    await act(async () => expect(await validate(["a", "b"])).toBe(true));
    expect(error("a")).toBeUndefined();
    await act(async () => expect(await validate()).toBe(false));
    expect(error("c")).toBeTruthy();
  });

  it("finds nested fields, but not those of a hidden group", async () => {
    const group = (id: string, rest = {}) => ({
      fieldId: id,
      type: "group",
      label: id,
      fields: [required(`${id}-field`)],
      ...rest,
    });
    const validate = await show([
      group("shown"),
      group("hidden", { visibility: false }),
    ]);
    await act(async () => expect(await validate(["hidden-field"])).toBe(true));
    await act(async () => expect(await validate(["shown-field"])).toBe(false));
    await act(async () => expect(await validate([])).toBe(true));
  });

  it("does not lose a check of another field that is still running", async () => {
    const validate = await show([slow("a"), required("b")]);
    act(() => actions.validateField("a", "x"));
    // Untouched fields are not checked one by one.
    act(() => actions.setTouched("a", true));
    act(() => actions.validateField("a", "x"));
    await act(async () => expect(await validate(["b"])).toBe(false));
    await act(async () => settle.a[0](false));
    expect(error("a")).toBe("a is wrong");
    expect(error("b")).toBeTruthy();
  });

  it("does not lose a check of the whole form either", async () => {
    const validate = await show([slow("a"), required("b"), slow("c")]);
    const whole = validate();
    const some = validate(["c"]);
    // c is checked first by the shorter one.
    await act(async () => settle.c[0](false));
    expect(await some).toBe(false);
    expect(error("c")).toBe("c is wrong");
    await act(async () => settle.a[0](false));
    // The older check of c must not take the newer result away.
    await act(async () => settle.c[1](true));
    expect(await whole).toBe(false);
    expect([error("a"), !!error("b"), error("c")]).toEqual([
      "a is wrong",
      true,
      "c is wrong",
    ]);
  });

  it("gives way to a newer check, and to a reset", async () => {
    const validate = await show([slow("a")]);
    const first = validate(["a"]);
    const second = validate(["a"]);
    await act(async () => settle.a[1](true));
    await act(async () => settle.a[0](false));
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(error("a")).toBeUndefined();

    const third = validate(["a"]);
    act(() => actions.resetForm());
    await act(async () => settle.a[2](false));
    await third;
    expect(error("a")).toBeUndefined();
  });

  it("does not keep the later checks of its fields from working", async () => {
    const validate = await show([required("a")], {
      validateFieldsOnBlur: false,
      debounce: 0,
    });
    await act(async () => void (await validate(["a"])));
    expect(byId("a")).toHaveAttribute("aria-invalid", "true");
    type("a", "x");
    await sleep(20);
    expect(error("a")).toBeUndefined();
  });
});
