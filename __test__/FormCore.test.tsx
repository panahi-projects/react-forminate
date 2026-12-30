import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DynamicForm } from "../src/components";
import { FormDataCollectionType } from "../src/types";
import { scrollToFirstError } from "../src/utils/fieldUtils";

// FormProvider preloads field chunks with requestIdleCallback, which jsdom lacks.
globalThis.requestIdleCallback ??= ((cb: IdleRequestCallback) =>
  setTimeout(() => cb({} as IdleDeadline), 0)) as any;

// Validation is debounced by 500 ms in FormProvider.
const SETTLE = { timeout: 2000 };

const renderForm = (formData: FormDataCollectionType, onSubmit = vi.fn()) =>
  render(
    <DynamicForm
      formId={formData.formId}
      formData={formData}
      onSubmit={onSubmit}
    />
  );

const typeInto = (input: HTMLElement, value: string) => {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
};

afterEach(() => vi.restoreAllMocks());

describe("<form> element", () => {
  it("disables native browser validation", async () => {
    renderForm({
      formId: "novalidate",
      fields: [{ fieldId: "email", type: "email", label: "Email" }],
    });
    expect(await screen.findByRole("form")).toHaveAttribute("novalidate");
  });
});

describe("submit button options", () => {
  it("applies submit.className and submit.styles to the default button", async () => {
    renderForm({
      formId: "submit-opts",
      options: {
        submit: {
          text: "Go",
          className: "my-submit",
          styles: { color: "red" },
        },
      },
      fields: [{ fieldId: "name", type: "text", label: "Name" }],
    });
    const button = await screen.findByRole("button", { name: "Go" });
    expect(button).toHaveClass("submit-button", "my-submit");
    expect(button).toHaveStyle({ color: "rgb(255, 0, 0)" });
  });

  it("form-level disableDefaultStyling drops the default classes, field value wins", async () => {
    renderForm({
      formId: "unstyled",
      options: { disableDefaultStyling: true, submit: { text: "Go" } },
      fields: [
        { fieldId: "plain", type: "text", label: "Plain" },
        {
          fieldId: "styled",
          type: "text",
          label: "Styled",
          disableDefaultStyling: false,
        },
      ],
    });
    expect(await screen.findByRole("button", { name: "Go" })).not.toHaveClass(
      "submit-button"
    );
    expect(await screen.findByLabelText(/Plain/)).not.toHaveClass("form-input");
    expect(await screen.findByLabelText(/Styled/)).toHaveClass("form-input");
  });

  it("an unstyled select passes no unknown props to the DOM", async () => {
    const consoleError = vi.spyOn(console, "error");
    renderForm({
      formId: "unstyled-select",
      options: { disableDefaultStyling: true },
      fields: [
        {
          fieldId: "pick",
          type: "select",
          label: "Pick",
          required: true,
          options: ["a", "b"],
        },
      ],
    });
    const select = await screen.findByLabelText(/Pick/);
    fireEvent.focus(select);
    fireEvent.blur(select);
    await screen.findByText("This field is required.");
    expect(
      consoleError.mock.calls.filter((args) =>
        args.some((a) => String(a).includes("hasError"))
      )
    ).toEqual([]);
  });
});

describe("equalTo", () => {
  it("re-validates the confirm field when the referenced field changes", async () => {
    renderForm({
      formId: "equal-to",
      fields: [
        { fieldId: "password", type: "password", label: "Password" },
        {
          fieldId: "confirm",
          type: "password",
          label: "Confirm",
          validation: [
            {
              type: "equalTo",
              equalTo: "{{password}}",
              message: "Passwords differ.",
            },
          ],
        },
      ],
    });
    const password = await screen.findByLabelText(/^Password/);
    const confirm = await screen.findByLabelText(/^Confirm/);

    typeInto(password, "secret1");
    fireEvent.blur(password);
    typeInto(confirm, "secret1");
    fireEvent.blur(confirm);
    await new Promise((r) => setTimeout(r, 600));
    expect(screen.queryByText("Passwords differ.")).not.toBeInTheDocument();

    typeInto(password, "secret2");
    await waitFor(
      () => expect(screen.getByText("Passwords differ.")).toBeInTheDocument(),
      SETTLE
    );

    typeInto(password, "secret1");
    await waitFor(
      () =>
        expect(screen.queryByText("Passwords differ.")).not.toBeInTheDocument(),
      SETTLE
    );
  });

  it("does not validate a confirm field the user has not reached yet", async () => {
    renderForm({
      formId: "equal-to-untouched",
      fields: [
        { fieldId: "password", type: "password", label: "Password" },
        {
          fieldId: "confirm",
          type: "password",
          label: "Confirm",
          required: true,
          validation: [{ type: "equalTo", equalTo: "{{password}}" }],
        },
      ],
    });
    const password = await screen.findByLabelText(/^Password/);
    typeInto(password, "secret");
    fireEvent.blur(password);
    await new Promise((r) => setTimeout(r, 700));
    expect(
      screen.queryByText("This field is required.")
    ).not.toBeInTheDocument();
  });
});

describe("cascading dynamic options", () => {
  it("clears a dependent value that is not among the re-fetched options", async () => {
    const cities: Record<string, string[]> = {
      fr: ["Paris", "Lyon"],
      de: ["Berlin", "Munich"],
      be: ["Brussels", "Paris"],
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const code = String(input).match(/countries\/(\w+)\/cities/)?.[1] ?? "";
      return new Response(JSON.stringify(cities[code] ?? []));
    });
    const onSubmit = vi.fn();
    renderForm(
      {
        formId: "cascade",
        fields: [
          {
            fieldId: "country",
            type: "select",
            label: "Country",
            options: [
              { value: "fr", label: "France" },
              { value: "de", label: "Germany" },
              { value: "be", label: "Belgium" },
            ],
          },
          {
            fieldId: "city",
            type: "select",
            label: "City",
            dynamicOptions: {
              endpoint: "/api/countries/{{country}}/cities",
              dependsOn: ["country"],
            },
          },
        ],
      },
      onSubmit
    );
    const country = await screen.findByLabelText(/Country/);
    const city = (await screen.findByLabelText(/City/)) as HTMLSelectElement;

    fireEvent.change(country, { target: { value: "fr" } });
    await screen.findByRole("option", { name: "Paris" }, SETTLE);
    fireEvent.change(city, { target: { value: "Paris" } });

    // Paris is also a Belgian option here, so it is kept.
    fireEvent.change(country, { target: { value: "be" } });
    await screen.findByRole("option", { name: "Brussels" }, SETTLE);
    await new Promise((r) => setTimeout(r, 100));
    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
      country: "be",
      city: "Paris",
    });

    fireEvent.change(country, { target: { value: "de" } });
    await screen.findByRole("option", { name: "Berlin" }, SETTLE);
    await waitFor(() => expect(city.value).toBe(""));
    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() =>
      expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
        country: "de",
        city: "",
      })
    );
  });
});

describe("computed content", () => {
  const contentField = {
    fieldId: "summary",
    type: "content",
    content: {
      fn: ({ values }: { values: Record<string, unknown> }) =>
        `Hello ${String(values.name || "nobody")}`,
      dependsOn: ["name"],
    },
  } as const;

  it.each([
    ["at top level", [contentField]],
    [
      "inside a container",
      [{ fieldId: "box", type: "container", fields: [contentField] }],
    ],
    [
      "inside a group",
      [{ fieldId: "grp", type: "group", label: "G", fields: [contentField] }],
    ],
  ])("recomputes %s", async (_, wrapped) => {
    renderForm({
      formId: "content",
      fields: [
        { fieldId: "name", type: "text", label: "Name" },
        ...(wrapped as any[]),
      ],
    });
    expect(await screen.findByText("Hello nobody")).toBeInTheDocument();
    typeInto(await screen.findByLabelText(/Name/), "Ada");
    expect(await screen.findByText("Hello Ada")).toBeInTheDocument();
  });

  const wrap = (type: "container" | "group", id: string, fields: any[]) => ({
    fieldId: id,
    type,
    label: id,
    fields,
  });

  it.each([
    ["container > group", ["container", "group"]],
    ["group > container", ["group", "container"]],
    ["container > container", ["container", "container"]],
    ["group > group", ["group", "group"]],
    ["container > group > container", ["container", "group", "container"]],
  ] as const)("recomputes JSX content nested %s", async (_, types) => {
    const jsxContent = {
      fieldId: "deep",
      type: "content",
      content: {
        fn: ({ values }: { values: Record<string, unknown> }) => (
          <p>{`X:${String(values.name ?? "")}`}</p>
        ),
        dependsOn: ["name"],
      },
    };
    const nested = [...types]
      .reverse()
      .reduce<any>(
        (inner, type, i) => wrap(type, `w${i}`, [inner]),
        jsxContent
      );
    renderForm({
      formId: `deep-${types.join("-")}`,
      fields: [{ fieldId: "name", type: "text", label: "Name" }, nested],
    });
    expect(await screen.findByText("X:")).toBeInTheDocument();
    typeInto(await screen.findByLabelText(/Name/), "hello");
    expect(await screen.findByText("X:hello")).toBeInTheDocument();
  });

  it("does not recompute nested content when an unrelated field changes", async () => {
    const fn = vi.fn(
      ({ values }: { values: Record<string, unknown> }) =>
        `Y:${String(values.name ?? "")}`
    );
    renderForm({
      formId: "deep-unrelated",
      fields: [
        { fieldId: "name", type: "text", label: "Name" },
        { fieldId: "other", type: "text", label: "Other" },
        wrap("container", "c", [
          wrap("group", "g", [
            {
              fieldId: "deep2",
              type: "content",
              content: { fn, dependsOn: ["name"] },
            },
          ]),
        ]),
      ],
    });
    await screen.findByText("Y:");
    const calls = fn.mock.calls.length;
    const other = await screen.findByLabelText(/Other/);
    for (const value of ["a", "ab", "abc"]) typeInto(other, value);
    await new Promise((r) => setTimeout(r, 700));
    expect(fn.mock.calls.length).toBe(calls);
    typeInto(await screen.findByLabelText(/Name/), "z");
    expect(await screen.findByText("Y:z")).toBeInTheDocument();
  });
});

describe("scrollToFirstError", () => {
  it("focuses the element itself when it is the focusable control", () => {
    document.body.innerHTML = `<label>Email <input id="email" /></label>`;
    const input = document.getElementById("email")!;
    input.scrollIntoView = vi.fn();
    const focus = vi.spyOn(input, "focus");

    scrollToFirstError({ email: "Required" });

    expect(input.scrollIntoView).toHaveBeenCalled();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(input);
  });

  it("focuses the first focusable descendant of a wrapper", () => {
    document.body.innerHTML = `<div id="choice"><input type="radio" name="c" /><input type="radio" name="c" /></div>`;
    const wrapper = document.getElementById("choice")!;
    wrapper.scrollIntoView = vi.fn();

    scrollToFirstError({ choice: "Required" });

    expect(document.activeElement).toBe(wrapper.querySelector("input"));
  });

  it("does nothing without errors, whatever ids there are", () => {
    document.body.innerHTML = `<input id="undefined" />`;
    const input = document.getElementById("undefined")!;
    input.scrollIntoView = vi.fn();
    scrollToFirstError({});
    expect(input.scrollIntoView).not.toHaveBeenCalled();
  });
});
