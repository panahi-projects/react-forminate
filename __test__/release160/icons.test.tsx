import { cleanup, fireEvent, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseSchema, stringifySchema, validateSchema } from "@/index";
import { renderForm, schema, text } from "../hotfix111/helpers";

const Star = () => <svg data-testid="star" />;
const Memo = React.memo(Star);
const multi = (rest: any = {}) => ({
  fieldId: "m",
  type: "multiSelect",
  label: "m",
  options: ["One", "Two"],
  _defaultValue: ["One"],
  classNames: { chevron: "arrow", uploadIcon: "up" },
  ...rest,
});
const file = (rest: any = {}) => ({
  fieldId: "f",
  type: "file",
  label: "f",
  storageFormat: "metadata",
  _defaultValue: { name: "a.txt" },
  classNames: { uploadIcon: "up" },
  ...rest,
});
const chevron = () => document.querySelector(".arrow")!;
const removeTag = () => screen.getByLabelText("Remove One");
const option = () => screen.getByRole("option", { name: /One/, hidden: true });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("icons (#75)", () => {
  it("without them everything looks as before", async () => {
    await renderForm([multi(), file()]);
    expect(chevron()).toHaveTextContent("▼");
    expect(removeTag()).toHaveTextContent("×");
    expect(option().textContent).toBe("One ✓");
    expect(screen.getByLabelText("Remove a.txt").textContent).toBe("Remove");
    expect(document.querySelector(".up")).toBeNull();
  });

  it.each([
    ["an element", <Star />],
    ["a component", Star],
    ["a memo component", Memo],
  ])("%s stands in each place", async (_, icon) => {
    await renderForm([
      multi({ icons: { chevron: icon, remove: icon, check: icon } }),
      file({ icons: { upload: icon, remove: icon } }),
    ]);
    const places = [
      chevron(),
      removeTag(),
      option(),
      document.querySelector(".up")!,
      screen.getByLabelText("Remove a.txt"),
    ];
    for (const place of places)
      expect(place.querySelector("[data-testid=star]")).toBeTruthy();
    expect(chevron()).not.toHaveTextContent("▼");
  });

  it("text works too, and the names for screen readers stay", async () => {
    await renderForm([
      multi({ icons: { remove: "-" } }),
      file({ icons: { upload: "+", remove: "x" } }),
    ]);
    expect(removeTag()).toHaveTextContent("-");
    expect(screen.getByLabelText("Remove a.txt")).toHaveTextContent("x");
    const upload = document.querySelector(".up")!;
    expect(upload).toHaveTextContent("+");
    expect(upload).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(removeTag());
    expect(screen.queryByLabelText("Remove One")).toBeNull();
  });

  it.each([
    ["data", { a: 1 }],
    ["an element from JSON", { type: "b", props: {}, $$typeof: "x" }],
    ["markup, which stays text", "<b>x</b>"],
    ["null", null],
  ])("%s does no harm", async (_, icon) => {
    await renderForm([multi({ icons: { chevron: icon } })]);
    expect(chevron().textContent).toBe(typeof icon === "string" ? icon : "▼");
    expect(chevron().children).toHaveLength(0);
  });

  it.each([null, 7, "x", []])("icons: %j changes nothing", async (icons) => {
    await renderForm([multi({ icons }), file({ icons })]);
    expect(chevron()).toHaveTextContent("▼");
  });
});

describe("icons in a stored schema", () => {
  const icons = { chevron: Star, remove: <Star />, check: undefined };

  it("go by their names and come back", async () => {
    const host = { arrow: icons.chevron, cross: icons.remove };
    const json = stringifySchema(schema([multi({ icons })]) as any, { host });
    expect(JSON.parse(json).fields[0].icons).toEqual({
      chevron: { $host: "arrow" },
      remove: { $host: "cross" },
    });
    await renderForm(parseSchema(json, { host }).fields);
    expect(chevron().querySelector("[data-testid=star]")).toBeTruthy();
    expect(removeTag().querySelector("[data-testid=star]")).toBeTruthy();
  });

  it("can't be stored without a name", () => {
    expect(() => stringifySchema(schema([multi({ icons })]) as any)).toThrow(
      "fields[0].icons.chevron"
    );
  });

  it("an unknown name and a function are reported, and the built-in icon stays", async () => {
    const onProblem = vi.fn();
    const { fields } = parseSchema(
      schema([
        multi({
          icons: { chevron: { $host: "no" }, remove: { $fn: "() => 1" } },
        }),
      ]),
      { onProblem }
    );
    expect(onProblem.mock.calls.map(([path]) => path)).toEqual([
      "fields[0].icons.chevron.$host",
      "fields[0].icons.remove",
    ]);
    await renderForm(fields);
    expect(chevron()).toHaveTextContent("▼");
    expect(removeTag()).toHaveTextContent("×");
  });

  it("say so if nobody called parseSchema", async () => {
    await renderForm([multi({ icons: { chevron: { $host: "arrow" } } })]);
    expect(chevron()).toHaveTextContent("▼");
    expect(warn.mock.calls.flat().join()).toContain(
      '"icons.chevron" of the field "m" needs parseSchema'
    );
  });
});

describe("validateSchema and icons", () => {
  const issuesOf = (field: any, options?: any) =>
    validateSchema(schema([field]), options).map(
      ({ severity, path }) => `${severity} ${path.replace("fields[0].", "")}`
    );

  it.each<[any, string[]]>([
    [multi({ icons: { chevron: "x", remove: Star, check: <Star /> } }), []],
    [file({ icons: { upload: "x", remove: "y" } }), []],
    [file({ icons: { chevron: "x" } }), ["warning icons.chevron"]],
    [multi({ icons: { chevron: { a: 1 } } }), ["error icons.chevron"]],
    [multi({ icons: "x" }), ["error icons"]],
    [text("t", { icons: { upload: "x" } }), ["warning icons"]],
  ])("case %#", (field, expected) => {
    expect(issuesOf(field)).toEqual(expected);
  });

  it("checks the names of the app", () => {
    const field = multi({ icons: { chevron: { $host: "arrow" } } });
    expect(issuesOf(field, { hostNames: ["arrow"] })).toEqual([]);
    expect(issuesOf(field, { hostNames: [] })).toEqual([
      "error icons.chevron.$host",
    ]);
  });
});
