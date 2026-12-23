import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DynamicForm } from "@/index";
import React from "react";
import { byId, renderForm, schema, text, type } from "./helpers";

afterEach(() => vi.restoreAllMocks());

const inside = (parent: any) => [
  text("lock"),
  {
    fieldId: "box",
    label: "box",
    ...parent,
    fields: [
      text("a"),
      { fieldId: "s", type: "select", label: "s", options: ["x"] },
      {
        fieldId: "inner",
        type: "container",
        fields: [
          { fieldId: "m", type: "multiSelect", label: "m", options: ["x"] },
        ],
      },
    ],
  },
];

describe("a disabled parent", () => {
  it.each([
    ["container", { type: "container" }],
    ["group", { type: "group" }],
    ["group as div", { type: "group", as: "div" }],
  ])("disables every field inside a %s", async (_name, parent) => {
    await renderForm(
      inside({ ...parent, disabled: ({ values }: any) => values.lock === "1" })
    );
    expect(byId("a").disabled).toBe(false);
    type("lock", "1");
    expect(byId("a").disabled).toBe(true);
    expect(byId("s").disabled).toBe(true);
    expect(byId("m").getAttribute("aria-disabled")).toBe("true");
    type("lock", "0");
    expect(byId("a").disabled).toBe(false);
    expect(byId("m").getAttribute("aria-disabled")).not.toBe("true");
  });
});

describe("what reaches the DOM", () => {
  it("groups and containers pass on no schema props", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const parentProps = {
      containerClassName: "c",
      containerStyles: { color: "red" },
      required: true,
      visibility: true,
      gridColumn: 6,
      descriptionClassName: "d",
      _defaultValue: "",
      meta: {},
      title: "tip",
      "data-x": "1",
    };
    await renderForm([
      {
        ...parentProps,
        fieldId: "g",
        type: "group",
        label: "g",
        fields: [text("a")],
      },
      {
        ...parentProps,
        fieldId: "c",
        type: "container",
        className: "the-container",
        fields: [text("b")],
      },
    ]);
    expect(error.mock.calls.map((call) => call.slice(0, 2).join(" "))).toEqual(
      []
    );
    for (const element of [
      byId("g"),
      document.querySelector(".the-container")!,
    ]) {
      expect(element.getAttribute("title")).toBe("tip");
      expect(element.getAttribute("data-x")).toBe("1");
      expect(element.getAttribute("type")).toBeNull();
    }
  });

  it("styles reaches the controls, and style wins over it", async () => {
    const styles = { color: "rgb(1, 2, 3)" };
    await renderForm([
      text("a", { styles }),
      text("b", { styles, style: { color: "rgb(4, 5, 6)" } }),
      { fieldId: "t", type: "textarea", label: "t", styles },
      { fieldId: "d", type: "date", label: "d", styles },
      { fieldId: "s", type: "select", label: "s", options: ["x"], styles },
      { fieldId: "x", type: "button", text: "x", styles },
    ]);
    for (const id of ["a", "t", "d", "s", "x"])
      expect(byId(id).style.color).toBe("rgb(1, 2, 3)");
    expect(byId("b").style.color).toBe("rgb(4, 5, 6)");
  });

  it("keeps the aria attributes the schema sets", async () => {
    await renderForm([
      text("a", {
        "aria-label": "own",
        ariaRequired: true,
        ariaLive: "polite",
        ariaLabelledby: "heading",
      }),
      text("b"),
    ]);
    expect(byId("a").getAttribute("aria-label")).toBe("own");
    expect(byId("a").getAttribute("aria-required")).toBe("true");
    expect(byId("a").getAttribute("aria-live")).toBe("polite");
    expect(byId("a").getAttribute("aria-labelledby")).toBe("heading");
    expect(byId("b").getAttribute("aria-label")).toBe("b");
  });

  it("content takes className and styles", async () => {
    await renderForm([
      {
        fieldId: "c",
        type: "content",
        as: "p",
        content: "hello",
        className: "note",
        styles: { color: "rgb(1, 2, 3)" },
      },
    ]);
    const element = screen.getByText("hello");
    expect(element.className).toBe("note");
    expect(element.style.color).toBe("rgb(1, 2, 3)");
  });
});

describe("button", () => {
  it("puts the icon on the right", async () => {
    await renderForm([
      {
        fieldId: "x",
        type: "button",
        text: "Go",
        icon: "→",
        iconPosition: "right",
      },
      { fieldId: "y", type: "button", text: "Go", icon: "→" },
    ]);
    expect(byId("x").textContent).toBe("Go→");
    expect(byId("y").textContent).toBe("→Go");
  });

  it("applies the icon's size and colours", async () => {
    await renderForm([
      {
        fieldId: "x",
        type: "button",
        text: "Go",
        icon: "→",
        iconSize: 20,
        iconColor: "rgb(1, 2, 3)",
        iconBackgroundColor: "rgb(4, 5, 6)",
      },
    ]);
    const { style } = byId("x").querySelector(".form-button-icon");
    expect(style.fontSize).toBe("20px");
    expect(style.color).toBe("rgb(1, 2, 3)");
    expect(style.backgroundColor).toBe("rgb(4, 5, 6)");
  });

  it("computes its text and calls its events", async () => {
    const onCustomClick = vi.fn();
    const onClick = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await renderForm([
      text("a"),
      {
        fieldId: "x",
        type: "button",
        text: { fn: ({ values }: any) => `Save ${values.a ?? ""}` },
        onClick,
        events: { onCustomClick },
      },
    ]);
    type("a", "me");
    expect(byId("x").textContent).toBe("Save me");
    fireEvent.click(byId("x"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onCustomClick).toHaveBeenCalledTimes(1);
  });
});

describe("skeletons", () => {
  it("take the place of their field in the grid", () => {
    const { container } = render(
      <DynamicForm
        formData={schema(
          [
            { fieldId: "a", type: "loading111", label: "a", gridColumn: 6 },
            { fieldId: "b", type: "loading111", label: "b" },
          ],
          { options: { layout: { layoutType: "grid" } } }
        )}
      />
    );
    const cells = [
      ...container.querySelectorAll<HTMLElement>("[data-grid-column]"),
    ];
    expect(cells.map((cell) => cell.style.gridColumn)).toEqual([
      "span 6",
      "span 12",
    ]);
  });
});

vi.mock("@/components/DynamicFormField/fieldRegistry", async (original) => {
  const actual: any = await original();
  return {
    ...actual,
    useFieldComponents: (types: string[]) =>
      actual.useFieldComponents(types) && !types.includes("loading111"),
  };
});
