import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ButtonField from "../../src/components/Fields/ButtonField";
import GridViewField from "../../src/components/Fields/GridViewField";
import MultiSelectField from "../../src/components/Fields/MultiSelectField";
import RadioField from "../../src/components/Fields/RadioField";
import SpacerField from "../../src/components/Fields/SpacerField";
import { FormProvider } from "../../src/context";

// FormProvider preloads field chunks with requestIdleCallback, which jsdom lacks.
globalThis.requestIdleCallback ??= ((cb: IdleRequestCallback) =>
  setTimeout(() => cb({} as IdleDeadline), 0)) as any;

const renderInForm = (Field: React.ComponentType<any>, field: any) =>
  render(
    <FormProvider formSchema={{ formId: "test-form", fields: [field] } as any}>
      <Field {...field} />
    </FormProvider>
  );

describe("MultiSelectField", () => {
  const field = {
    fieldId: "skills",
    type: "multiSelect",
    options: ["Alpha", { value: "b", label: "Beta" }, "Gamma"],
  };

  const stringField = { ...field, options: ["Alpha", "Beta", "Gamma"] };

  it("renders a mix of string and {value,label} options", () => {
    renderInForm(MultiSelectField, field);
    const labels = screen
      .getAllByRole("option", { hidden: true })
      .map((o) => o.textContent);
    expect(labels).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("renders object options even when the first option is a string", () => {
    renderInForm(MultiSelectField, {
      ...field,
      options: [{ value: "x", label: "Ex" }, "Why"],
    });
    expect(
      screen.getAllByRole("option", { hidden: true }).map((o) => o.textContent)
    ).toEqual(["Ex", "Why"]);
  });

  it("closes on an outside mousedown when given a ref, as DynamicFormField does", () => {
    render(
      <FormProvider
        formSchema={{ formId: "test-form", fields: [stringField] } as any}
      >
        <MultiSelectField {...(stringField as any)} ref={React.createRef()} />
      </FormProvider>
    );
    const combobox = screen.getByRole("combobox");
    fireEvent.click(combobox.querySelector(".multiselect-input-container")!);
    expect(combobox).toHaveAttribute("aria-expanded", "true");

    fireEvent.mouseDown(document.body);
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on Escape from the search input and returns focus to the control", () => {
    renderInForm(MultiSelectField, stringField);
    const combobox = screen.getByRole("combobox");
    const control = combobox.querySelector<HTMLElement>(
      ".multiselect-input-container"
    )!;
    fireEvent.click(control);
    const search = screen.getByLabelText("Search options");
    search.focus();

    fireEvent.keyDown(search, { key: "Escape" });
    expect(combobox).toHaveAttribute("aria-expanded", "false");
    expect(control).toHaveFocus();
  });

  it("keeps its wrapper class next to a schema className", () => {
    renderInForm(MultiSelectField, { ...stringField, className: "custom" });
    expect(screen.getByRole("combobox")).toHaveClass(
      "multiselect-wrapper",
      "custom"
    );
  });

  it("closes on Escape from the control", () => {
    renderInForm(MultiSelectField, stringField);
    const combobox = screen.getByRole("combobox");
    const control = combobox.querySelector<HTMLElement>(
      ".multiselect-input-container"
    )!;
    fireEvent.keyDown(control, { key: "Enter" });
    expect(combobox).toHaveAttribute("aria-expanded", "true");
    control.focus();

    fireEvent.keyDown(control, { key: "Escape" });
    expect(combobox).toHaveAttribute("aria-expanded", "false");
  });
});

describe("RadioField innerItems props", () => {
  const base = {
    fieldId: "size",
    type: "radio",
    options: ["Small", { value: "l", label: "Large" }],
    innerItemsClassName: "inner",
    innerItemsStyles: { color: "red" },
  };

  it.each([
    ["default styling", {}],
    ["disableDefaultStyling", { disableDefaultStyling: true }],
  ])("applies them to the option label text with %s", (_name, extra) => {
    renderInForm(RadioField, { ...base, ...extra });
    for (const text of ["Small", "Large"]) {
      const label = screen.getByText(text);
      expect(label).toHaveClass("inner");
      expect(label).toHaveStyle({ color: "rgb(255, 0, 0)" });
    }
  });
});

describe("SpacerField", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does not pass schema props to the DOM element", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SpacerField
        {...({
          fieldId: "gap",
          type: "spacer",
          as: "section",
          height: 24,
          gridColumn: 6,
          gridRow: 1,
          label: "ignored",
          title: "kept",
          "data-x": "kept",
        } as any)}
      />
    );
    const el = screen.getByTestId("spacer-field");
    expect(el.tagName).toBe("SECTION");
    expect(el).toHaveAttribute("title", "kept");
    expect(el).toHaveAttribute("data-x", "kept");
    for (const attr of ["gridcolumn", "gridColumn", "gridrow", "type", "label"])
      expect(el).not.toHaveAttribute(attr);
    expect(error).not.toHaveBeenCalled();
  });
});

describe("ButtonField", () => {
  const base = { fieldId: "go", type: "button", text: "Save" };

  it("adds variant and size modifier classes and renders the icon first", () => {
    renderInForm(ButtonField, {
      ...base,
      variant: "secondary",
      size: "small",
      icon: "★",
      onClick: vi.fn(),
    });
    const button = screen.getByRole("button", { name: /Save/ });
    expect(button).toHaveClass(
      "form-button",
      "form-button-secondary",
      "form-button-small"
    );
    expect(button).not.toHaveAttribute("size");
    expect(button.firstElementChild).toHaveClass("form-button-icon");
    expect(button.firstElementChild).toHaveTextContent("★");
    expect(button).not.toBeDisabled();
  });

  it("disables the button and sets aria-busy while loading", () => {
    const onClick = vi.fn();
    renderInForm(ButtonField, { ...base, loading: true, onClick });
    const button = screen.getByRole("button", { name: /Save/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveClass("form-button-loading");
    expect(button.querySelector(".form-button-spinner")).toBeInTheDocument();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps the modifier classes without the default styling", () => {
    renderInForm(ButtonField, {
      ...base,
      disableDefaultStyling: true,
      variant: "link",
      size: "large",
      loading: true,
      onClick: vi.fn(),
    });
    const button = screen.getByRole("button", { name: /Save/ });
    expect(button).not.toHaveClass("form-button");
    expect(button).toHaveClass(
      "form-button-link",
      "form-button-large",
      "form-button-loading"
    );
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });
});

describe("GridViewField", () => {
  const products = [
    { id: 1, name: "One" },
    { id: 2, name: "Two" },
  ];
  const dynamicOptions = (extra = {}) => ({
    endpoint: "/api/products",
    resultPath: "data",
    pagination: { limit: 4, maxPage: 3 },
    transformResponse: (res: { id: number; name: string }[]) =>
      res.map((p) => ({ value: p.id, label: p.name })),
    ...extra,
  });
  const grid = (extra = {}) => ({
    fieldId: "grid",
    type: "gridview",
    label: "Products",
    dynamicOptions: dynamicOptions(extra),
  });
  // Nested in a container, where a top-level-only schema lookup misses it.
  const renderNested = (field: any, onSubmit = vi.fn()) =>
    render(
      <FormProvider
        formSchema={
          {
            formId: "test-form",
            fields: [{ fieldId: "box", type: "container", fields: [field] }],
          } as any
        }
      >
        <form onSubmit={onSubmit}>
          <GridViewField {...field} />
        </form>
      </FormProvider>
    );

  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn(async () => ({ json: async () => ({ data: products }) }));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("uses its own pagination when nested in a container", async () => {
    renderNested(grid());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/products?page=1&limit=4");
  });

  it("honours fetchOnInit: false when nested in a container", async () => {
    renderNested(grid({ fetchOnInit: false }));
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("pages without submitting the form", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    renderNested(grid(), onSubmit);
    await screen.findByRole("radio", { name: "One" });
    for (const name of ["Previous", "Next"])
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "type",
        "button"
      );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        "/api/products?page=2&limit=4",
        expect.anything()
      )
    );
  });

  it("exposes items as keyboard-operable radios", async () => {
    renderNested(grid());
    expect(
      await screen.findByRole("radiogroup", { name: "Products" })
    ).toBeInTheDocument();
    const one = await screen.findByRole("radio", { name: "One" });
    const two = screen.getByRole("radio", { name: "Two" });
    expect(one).toHaveAttribute("tabindex", "0");
    expect(one).toHaveAttribute("aria-checked", "false");

    fireEvent.keyDown(one, { key: "Enter" });
    await waitFor(() => expect(one).toHaveAttribute("aria-checked", "true"));

    fireEvent.keyDown(two, { key: " " });
    await waitFor(() => expect(two).toHaveAttribute("aria-checked", "true"));
    expect(one).toHaveAttribute("aria-checked", "false");
  });
});
