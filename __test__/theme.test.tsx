import { DynamicForm, FormThemeProvider } from "@/index";
import { FormTheme } from "@/types";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React, { useCallback, useState } from "react";
import { describe, expect, it, vi } from "vitest";

const OPTIONS = ["one", "two"];
const ALL_TYPES: any[] = [
  { fieldId: "text", type: "text", label: "Text", required: true },
  { fieldId: "date", type: "date", label: "Date", description: "help" },
  { fieldId: "area", type: "textarea", label: "Area" },
  { fieldId: "select", type: "select", label: "Select", options: OPTIONS },
  { fieldId: "radio", type: "radio", label: "Radio", options: OPTIONS },
  { fieldId: "checks", type: "checkbox", label: "Checks", options: OPTIONS },
  { fieldId: "check", type: "checkbox", label: "Check" },
  {
    fieldId: "multi",
    type: "multiSelect",
    label: "Multi",
    options: OPTIONS,
    showClearAll: true,
    _defaultValue: ["one"],
  },
  { fieldId: "file", type: "file", label: "File", multiple: true },
  {
    fieldId: "grid",
    type: "gridview",
    label: "Grid",
    dynamicOptions: { endpoint: "/x" },
  },
  {
    fieldId: "button",
    type: "button",
    text: "Press",
    variant: "secondary",
    size: "small",
    icon: "i",
  },
  {
    fieldId: "group",
    type: "group",
    label: "Group",
    fields: [{ fieldId: "inGroup", type: "text", label: "In group" }],
  },
];
const form = (theme?: FormTheme, fields = ALL_TYPES, options = {}): any => ({
  formId: "f",
  fields,
  options: { theme, ...options },
});
const byId = (id: string) => document.getElementById(id)!;
const renderAll = async (ui: React.ReactElement) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      json: async () => [{ label: "Item", value: 1, image: "x.png", price: 2 }],
    }))
  );
  const view = render(ui);
  await screen.findByText("Item");
  // Appears once the chunks of all field types have loaded.
  await screen.findByText("Submit");
  return view;
};

describe("theme", () => {
  it("leaves no default class or inline layout in unstyled mode", async () => {
    const { container } = await renderAll(
      <DynamicForm formData={form({ unstyled: true })} />
    );
    expect(
      [...container.querySelectorAll("[class]")].map((el) => el.outerHTML)
    ).toEqual([]);
    expect(byId("radio").getAttribute("style")).toBeNull();
    expect(byId("checks").getAttribute("style")).toBeNull();
  });

  it("puts the class of every part on its element", async () => {
    const parts = [
      "form",
      "fields",
      "submitContainer",
      "submit",
      "container",
      "label",
      "required",
      "description",
      "error",
      "errorPlaceholder",
      "input",
      "inputError",
      "options",
      "option",
      "optionInput",
      "optionLabel",
      "button",
      "group",
      "legend",
      "tag",
      "tagRemove",
      "clearAll",
      "chevron",
      "dropdown",
      "search",
      "searchInput",
      "dropdownOption",
      "grid",
      "gridItem",
      "gridImage",
      "gridLabel",
      "gridPrice",
      "pagination",
      "pageButton",
    ];
    const classNames = Object.fromEntries(parts.map((p) => [p, `t-${p}`]));
    const { container } = await renderAll(
      <DynamicForm formData={form({ classNames })} />
    );
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(parts.filter((p) => !container.querySelector(`.t-${p}`))).toEqual(
      []
    );
    expect(byId("text").className).toContain("form-element form-input t-input");
    expect(byId("text").className).toContain("t-inputError");
    expect(byId("select").className).not.toContain("t-inputError");
  });

  it("lets the most specific theme win and adds a field's own classes", () => {
    render(
      <FormThemeProvider
        theme={{ unstyled: true, classNames: { input: "app", label: "app-l" } }}
      >
        <DynamicForm
          formData={form(
            {
              classNames: { input: "form" },
              fields: { select: { input: "type" } },
            },
            [
              { fieldId: "a", type: "text", label: "A", className: "own" },
              {
                fieldId: "b",
                type: "select",
                options: OPTIONS,
                classNames: { input: "own2" },
              },
            ]
          )}
        />
      </FormThemeProvider>
    );
    expect(byId("a").className).toBe("form own");
    expect(byId("b").className).toBe("type own2");
    expect(screen.getByText("A").parentElement!.className).toBe("app-l");
  });

  it("joins classes with mergeClassNames", () => {
    const mergeClassNames = (...classes: string[]) =>
      classes.reverse().join("|");
    render(
      <DynamicForm
        formData={form(
          { unstyled: true, mergeClassNames, classNames: { input: "a" } },
          [{ fieldId: "x", type: "text", className: "b" }]
        )}
      />
    );
    expect(byId("x").className).toBe("b|a");
  });

  it("renders the theme's components in place of native controls", async () => {
    const onSubmit = vi.fn();
    const Input = (props: any) => <input {...props} data-custom="input" />;
    const Button = (props: any) => <button {...props} data-custom="button" />;
    const Checkbox = ({ checked, onChange, value, id }: any) => (
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        onClick={() => onChange({ target: { checked: !checked, value } })}
      />
    );
    render(
      <DynamicForm
        formData={form(
          { components: { input: Input, button: Button, checkbox: Checkbox } },
          [
            { fieldId: "a", type: "text", label: "A", required: true },
            { fieldId: "c", type: "checkbox", label: "C" },
            { fieldId: "m", type: "checkbox", options: OPTIONS },
          ]
        )}
        onSubmit={onSubmit}
      />
    );
    expect(byId("a").dataset.custom).toBe("input");
    expect(byId("a").className).toBe("");
    const submit = async () =>
      act(async () => {
        fireEvent.click(screen.getByText("Submit"));
      });
    expect(screen.getByText("Submit").dataset.custom).toBe("button");
    await submit();
    expect(byId("a").getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(byId("a"), { target: { value: "v" } });
    fireEvent.click(byId("c"));
    fireEvent.click(byId("m-item-two"));
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith(
      { a: "v", c: "true", m: ["two"] },
      true
    );
  });

  it("follows a merge function that is replaced", () => {
    const formData = form(undefined, [{ fieldId: "a", type: "text" }]);
    const App = ({ suffix }: { suffix: string }) => {
      const merge = useCallback(
        (...c: string[]) => [...c, suffix].join(" "),
        [suffix]
      );
      return (
        <FormThemeProvider theme={{ mergeClassNames: merge }}>
          <DynamicForm formData={formData} />
        </FormThemeProvider>
      );
    };
    const { rerender } = render(<App suffix="one" />);
    expect(byId("a")).toHaveClass("one");
    rerender(<App suffix="two" />);
    expect(byId("a")).toHaveClass("two");
  });

  it("does not re-render fields for a theme that is written inline", () => {
    let renders = 0;
    const Input = (props: any) => {
      renders++;
      return <input {...props} />;
    };
    const Other = (props: any) => <input {...props} data-other />;
    const formData = form(undefined, [{ fieldId: "a", type: "text" }]);
    const merge = (...c: string[]) => c.join(" ");
    const App = () => {
      const [n, setN] = useState(0);
      return (
        <FormThemeProvider
          theme={{
            classNames: { input: "x" },
            mergeClassNames: merge,
            components: { input: n < 2 ? Input : Other },
          }}
        >
          <button onClick={() => setN(n + 1)}>again</button>
          <DynamicForm formData={formData} />
        </FormThemeProvider>
      );
    };
    render(<App />);
    const before = renders;
    fireEvent.click(screen.getByText("again"));
    expect(renders).toBe(before);
    fireEvent.click(screen.getByText("again"));
    expect(byId("a").dataset.other).toBe("true");
  });

  it("gives the layout to the `fields` classes unless the form sets its own", () => {
    const fields = [{ fieldId: "a", type: "text", label: "A" }];
    const theme = { classNames: { fields: "grid grid-cols-2" } };
    const cell = () => byId("a").closest<HTMLElement>("[data-field]")!;
    const first = render(<DynamicForm formData={form(theme, fields)} />);
    expect(cell().style.gridColumn).toBe("");
    expect(cell().parentElement!.getAttribute("style")).toBeNull();
    first.unmount();
    render(
      <FormThemeProvider theme={theme}>
        <DynamicForm
          formData={form(undefined, fields, { layout: { layoutType: "grid" } })}
        />
      </FormThemeProvider>
    );
    expect(cell().style.gridColumn).toBe("span 12");
    expect(cell().parentElement!.style.display).toBe("grid");
  });

  it("keeps disableDefaultStyling to the controls", async () => {
    await renderAll(
      <DynamicForm
        formData={form(undefined, ALL_TYPES, { disableDefaultStyling: true })}
      />
    );
    expect(byId("text").className).toBe("");
    expect(byId("text").closest("[data-field]")!.className).not.toBe("");
    expect(byId("grid").className).toContain("grid-view-container");
    expect(byId("radio").style.display).toBe("flex");
  });
});

describe("accessible names", () => {
  it("shows the description of a single checkbox once", () => {
    render(
      <DynamicForm
        formData={form(undefined, [
          { fieldId: "a", type: "checkbox", description: "I agree" },
        ])}
      />
    );
    expect(screen.getAllByText("I agree")).toHaveLength(1);
    expect(screen.getByLabelText("I agree")).toBe(byId("a"));
  });

  it("describes a control by the ids of its help and error texts", async () => {
    render(
      <DynamicForm
        formData={form(undefined, [
          {
            fieldId: "a",
            type: "text",
            label: "A",
            description: "help",
            required: true,
          },
        ])}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByText("Submit"));
    });
    expect(byId("a").getAttribute("aria-describedby")).toBe(
      "a-description a-error"
    );
  });

  it("names options after themselves, not after the group", () => {
    render(
      <DynamicForm
        formData={form(undefined, [
          { fieldId: "r", type: "radio", label: "R", options: OPTIONS },
          { fieldId: "c", type: "checkbox", label: "C", options: OPTIONS },
        ])}
      />
    );
    expect(screen.getByRole("radiogroup", { name: "R" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "C" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "one" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "two" })).toBeTruthy();
  });
});
