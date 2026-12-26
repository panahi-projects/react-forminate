import { act, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DynamicForm, FormProvider, useFormActions } from "@/index";
import {
  byId,
  renderForm,
  schema,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

// Warnings are logged once per field and prop, so each test needs its own ids.
let count = 0;
const newId = () => `throws${++count}`;
const broken = ({ values }: any) => {
  if (values.a !== "ok") throw new Error("broken");
  return values.a;
};
const forms: [string, (fn: any) => any][] = [
  ["fn with dependsOn", (fn) => ({ fn, dependsOn: ["a"] })],
  ["fn", (fn) => ({ fn })],
  ["a function", (fn) => fn],
];
let warn: any;
const warnings = (fieldId: string) =>
  warn.mock.calls.filter(([message]: any) => message.includes(`"${fieldId}"`));

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe.each(forms)("a computed prop that throws, as %s", (_, computed) => {
  it.each([
    "label",
    "required",
    "disabled",
    "visibility",
    "className",
    "placeholder",
    "validation",
    "requiredMessage",
    "description",
    "labelClassName",
    "options",
    "content",
    "text",
  ])("%s takes nothing down and is reported once", async (prop) => {
    const fieldId = newId();
    const fieldType =
      { options: "select", content: "content", text: "button" }[prop] ?? "text";
    const { submit } = await renderForm([
      text("a"),
      {
        fieldId,
        type: fieldType,
        label: "l",
        [prop]: computed(broken),
        ...(prop !== "required" && { _defaultValue: "x" }),
      },
    ]);
    type("a", "1");
    type("a", "12");
    expect(byId("a").value).toBe("12");
    const { values, isValid } = await submit();
    expect(values.a).toBe("12");
    expect(isValid).toBe(prop !== "required");
    expect(warnings(fieldId)).toEqual([
      [
        expect.stringContaining(`"${prop}" of the field "${fieldId}"`),
        expect.objectContaining({ message: "broken" }),
      ],
    ]);
  });

  it("falls back as for a promise, and recovers", async () => {
    const [label, required, disabled, hidden, options] = Array.from(
      { length: 5 },
      newId
    );
    const when = (result: any) =>
      computed((context: any) => broken(context) && result);
    const { submit } = await renderForm([
      text("a"),
      text(label, { label: when("Computed") }),
      text(required, { required: when(false) }),
      text(disabled, { disabled: when(true) }),
      text(hidden, { visibility: when(false) }),
      {
        fieldId: options,
        type: "select",
        label: "o",
        options: when(["y"]),
        _defaultValue: "y",
      },
    ]);
    const optionTexts = () =>
      [...byId(options).options].map((option: any) => option.value);
    const expectBroken = async () => {
      expect(screen.queryByText("Computed")).toBeNull();
      expect(byId(required).getAttribute("aria-required")).toBe("true");
      expect(byId(disabled).disabled).toBe(false);
      expect(byId(hidden)).toBeTruthy();
      expect(optionTexts()).not.toContain("y");
      expect((await submit()).isValid).toBe(false);
      expect(byId(`${required}-error`)).toBeTruthy();
    };
    await expectBroken();

    type("a", "ok");
    expect(screen.getByText("Computed")).toBeTruthy();
    expect(byId(required).getAttribute("aria-required")).not.toBe("true");
    expect(byId(disabled).disabled).toBe(true);
    expect(byId(hidden)).toBeNull();
    expect(optionTexts()).toContain("y");
    // A choice from before is still there: nothing said it is not offered.
    expect(await submit()).toMatchObject({
      isValid: true,
      values: { [options]: "y" },
    });

    type("a", "again");
    await expectBroken();
  });

  it("works two levels deep", async () => {
    const [group, inner] = [newId(), newId()];
    const { submit } = await renderForm([
      text("a"),
      {
        fieldId: "c",
        type: "container",
        as: "div",
        fields: [
          {
            fieldId: group,
            type: "group",
            as: "div",
            label: "g",
            visibility: computed(broken),
            fields: [text(inner, { label: computed(broken) })],
          },
        ],
      },
    ]);
    expect(byId(inner)).toBeTruthy();
    expect((await submit()).isValid).toBe(true);
    type("a", "ok");
    expect(screen.getByText("ok")).toBeTruthy();
  });
});

describe("a computed prop that throws", () => {
  it("recovers through a value that dependsOn does not name", async () => {
    const fieldId = newId();
    await renderForm([
      text("a"),
      text(fieldId, { label: { fn: broken, dependsOn: ["b"] } }),
    ]);
    type("a", "ok");
    expect(screen.getByText("ok")).toBeTruthy();
  });

  it("uses defaultValue, also for visibility and disabled", async () => {
    const [disabled, hidden] = [newId(), newId()];
    await renderForm([
      text(disabled, { disabled: { fn: broken, defaultValue: true } }),
      text(hidden, { visibility: { fn: broken, defaultValue: false } }),
    ]);
    expect(byId(disabled).disabled).toBe(true);
    expect(byId(hidden)).toBeNull();
  });

  it.each(forms)("in the public shouldShowField, as %s", (_, computed) => {
    const [first, second] = [newId(), newId()];
    let shouldShow: any;
    const Reader = () => {
      ({ shouldShowField: shouldShow } = useFormActions());
      return null;
    };
    render(
      <FormProvider formSchema={schema([text("a")])}>
        <Reader />
      </FormProvider>
    );
    expect(shouldShow(text(first, { visibility: computed(broken) }))).toBe(
      true
    );
    const hides = computed(() => false);
    expect(shouldShow(text(second, { visibility: hides }))).toBe(false);
  });

  it("is safe while typing validates another field", async () => {
    const fieldId = newId();
    await renderForm(
      [
        text("a"),
        text(fieldId, {
          _defaultValue: "abc",
          validation: { fn: broken, dependsOn: ["a"] },
          required: ({ values }: any) => values.a.length > 1,
        }),
      ],
      { options: { validateFieldsOnBlur: false, debounce: 5 } }
    );
    type(fieldId, "");
    await sleep(20);
    expect(byId(`${fieldId}-error`)).toBeTruthy();
    type("a", "1");
    await sleep(20);
    expect(byId(`${fieldId}-error`)).toBeNull();
  });
});

describe("options.submit.disabled that throws", () => {
  const button = () => document.querySelector(".submit-button") as any;
  it.each(forms)(
    "keeps the form from submitting, as %s",
    async (_, computed) => {
      const onSubmit = vi.fn();
      const { container } = render(
        <DynamicForm
          formData={schema([text("a")], {
            options: {
              submit: { disabled: computed((c: any) => !broken(c)) },
            },
          })}
          onSubmit={onSubmit}
        />
      );
      const send = () =>
        act(async () => {
          fireEvent.submit(container.querySelector("form")!);
        });
      expect(button().disabled).toBe(true);
      await send();
      expect(onSubmit).not.toHaveBeenCalled();
      type("a", "ok");
      expect(button().disabled).toBe(false);
      await send();
      expect(onSubmit).toHaveBeenCalledTimes(1);
      type("a", "no");
      expect(button().disabled).toBe(true);
    }
  );

  it("uses defaultValue", async () => {
    const disabled = { fn: broken, defaultValue: false };
    const { submit } = await renderForm([text("a")], {
      options: { submit: { disabled } },
    });
    expect(button().disabled).toBe(false);
    expect((await submit()).isValid).toBe(true);
  });
});
