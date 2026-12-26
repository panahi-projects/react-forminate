import { DynamicForm, registerField, unregisterField } from "@/index";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byId, renderForm, schema, sleep, text } from "../hotfix111/helpers";

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

// A warning comes once per field and prop, so each case has its own field.
let n = 0;
const newId = () => `field${++n}`;

describe("a style written as text", () => {
  const css = "color: red";
  const cases: [string, any][] = [
    ["style", {}],
    ["styles", {}],
    ["labelStyles", {}],
    ["containerStyles", {}],
    ["errorStyles", { required: true }],
    ["descriptionStyles", { description: "help" }],
    ["style", { type: "textarea" }],
    ["style", { type: "date" }],
    ["style", { type: "select", options: ["x"] }],
    ["style", { type: "checkbox" }],
    ["itemsStyles", { type: "checkbox", options: ["x"] }],
    ["style", { type: "radio", options: ["x"] }],
    ["itemsStyles", { type: "radio", options: ["x"] }],
    ["innerItemsStyles", { type: "radio", options: ["x"] }],
    ["styles", { type: "multiSelect", options: ["x"] }],
    ["styles", { type: "group", fields: [] }],
    ["legendStyles", { type: "group", fields: [] }],
    ["containerStyles", { type: "container", as: "div", fields: [] }],
    ["styles", { type: "content", content: "text" }],
    ["styles", { type: "file" }],
    ["style", { type: "button", text: "press" }],
  ];
  it.each(cases)("%s of %o leaves the form standing", async (name, rest) => {
    const fieldId = newId();
    const { submit } = await renderForm([
      text("other", { _defaultValue: "kept" }),
      { ...text(fieldId, rest), [name]: css },
    ]);
    expect(byId("other")).toBeTruthy();
    expect((await submit()).values.other).toBe("kept");
    expect(byId("other")).toBeTruthy();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(
      `"${name}" of the field "${fieldId}"`
    );
  });

  it("is ignored two levels deep, in an option and in a cell", async () => {
    const deep = newId();
    await renderForm([
      {
        fieldId: "c",
        type: "container",
        as: "div",
        itemsParentAttributes: { g: { style: css } },
        fields: [
          {
            fieldId: "g",
            type: "group",
            label: "g",
            fields: [
              text(deep, { style: css }),
              {
                fieldId: "r",
                type: "radio",
                label: "r",
                options: [{ value: "x", label: "x", style: css }],
              },
            ],
          },
        ],
      },
    ]);
    expect(byId(deep)).toBeTruthy();
    expect(byId("r-item-x")).toBeTruthy();
  });

  it("is ignored on the submit button", async () => {
    await renderForm([text("a")], {
      options: { submit: { styles: css, containerStyles: css } },
    });
    expect(byId("a")).toBeTruthy();
  });

  it("does not warn about a condition that gives no styles", async () => {
    await renderForm([text(newId(), { styles: false, style: "" })]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("still reaches a registered field, which may give it a meaning", async () => {
    const Own = ({ styles }: any) => <b>{styles}</b>;
    registerField("own-styles", Own);
    render(
      <DynamicForm
        formData={schema([
          { fieldId: newId(), type: "own-styles", styles: "compact" },
        ])}
      />
    );
    expect(screen.getByText("compact")).toBeTruthy();
    unregisterField("own-styles");
  });
});

describe("a computed prop that returns a promise", () => {
  const props = [
    ["label", "x"],
    ["placeholder", "x"],
    ["className", "x"],
    ["requiredMessage", "x"],
    ["validation", [{ minLength: 9 }]],
    ["visibility", false],
    ["disabled", true],
  ] as [string, any][];

  it.each(props)("%s counts as not set", async (name, value) => {
    const fieldId = newId();
    const { container, submit } = await renderForm([
      text("other"),
      {
        ...text(fieldId),
        _defaultValue: "v",
        [name]: { fn: async () => value },
      },
    ]);
    await sleep(5);
    expect(byId("other")).toBeTruthy();
    expect(byId(fieldId).disabled).toBe(false);
    expect(container.innerHTML).not.toContain("[object Promise]");
    expect(await submit()).toEqual({
      values: { [fieldId]: "v" },
      isValid: true,
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(
      `"${name}" of the field "${fieldId}"`
    );
  });

  it("uses defaultValue, false and an empty text included", async () => {
    const later = (defaultValue: any) => ({
      fn: async () => "x",
      defaultValue,
    });
    const [a, b, c] = [newId(), newId(), newId()];
    const { submit } = await renderForm([
      text(a, { label: later("Default"), required: later(false) }),
      text(b, { visibility: later(false) }),
      text(c, { disabled: later(true) }),
    ]);
    expect(screen.getByText("Default")).toBeTruthy();
    expect(byId(b)).toBeNull();
    expect(byId(c).disabled).toBe(true);
    expect((await submit()).isValid).toBe(true);
  });

  it("keeps asking for a value when the promise decides on required", async () => {
    const fieldId = newId();
    const { submit } = await renderForm([
      text(fieldId, { required: async () => false }),
    ]);
    expect((await submit()).isValid).toBe(false);
    fireEvent.change(byId(fieldId), { target: { value: "x" } });
    expect((await submit()).isValid).toBe(true);
  });

  it("offers no options, without changing what is stored", async () => {
    const [select, boxes] = [newId(), newId()];
    const options = { fn: async () => ["x"], dependsOn: ["other"] };
    const { submit } = await renderForm([
      text("other"),
      {
        fieldId: select,
        type: "select",
        label: "s",
        options,
        _defaultValue: "x",
      },
      { fieldId: boxes, type: "checkbox", label: "b", options },
    ]);
    // Not a single checkbox, which would store a text instead of a list.
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.change(byId("other"), { target: { value: "y" } });
    expect((await submit()).values).toEqual({ other: "y", [select]: "x" });
  });

  it("does not leave a rejection unhandled", async () => {
    // vitest fails the run for one.
    const fieldId = newId();
    await renderForm([
      text(fieldId, {
        label: async () => {
          throw new Error("no label");
        },
      }),
    ]);
    await sleep(20);
    expect(byId(fieldId)).toBeTruthy();
  });

  it("is ignored two levels deep", async () => {
    const fieldId = newId();
    await renderForm([
      {
        fieldId: "c",
        type: "container",
        as: "div",
        fields: [
          {
            fieldId: "g",
            type: "group",
            label: "g",
            fields: [text(fieldId, { label: async () => "x" })],
          },
        ],
      },
    ]);
    expect(byId(fieldId)).toBeTruthy();
  });
});
