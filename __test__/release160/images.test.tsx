import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DynamicForm,
  FormProvider,
  parseSchema,
  stringifySchema,
  validateSchema,
} from "@/index";
import { renderForm, schema, text } from "../hotfix111/helpers";
import { button, click, eventForm, server } from "./eventHelpers";

const PIXEL = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
const image = (rest: any = {}) => ({
  fieldId: "plane",
  type: "content",
  src: "/plane.svg",
  alt: "",
  ...rest,
});
const show = async (rest: any = {}, props: any = {}) =>
  (await renderForm([image(rest)], { props })).container.querySelector("img");

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("an image in a content field (#73)", () => {
  it("is the element itself, with its size, class and styles", async () => {
    const img = (await show({
      alt: "A paper plane",
      width: 96,
      height: "50%",
      className: "art",
      styles: { opacity: 0.5 },
    }))!;
    expect(img.outerHTML).toBe(
      '<img alt="A paper plane" width="96" height="50%" class="art" style="opacity: 0.5;" src="/plane.svg">'
    );
    expect(img.closest("[data-field]")).toHaveAttribute(
      "data-field",
      "content"
    );
  });

  it("isn't stretched by the field, and no inline style wins over its classes", async () => {
    const img = (await show({ className: "art" }))!;
    // The place of the field is a flex column, which would stretch it.
    expect(img.parentElement!.style.display).toBe("grid");
    expect(img).not.toHaveAttribute("style");
  });

  it("stands before the content, in the element of the field", async () => {
    const { container } = await renderForm([
      image({ content: "Contact us", as: "header", className: "head" }),
    ]);
    expect(container.querySelector("header.head")!.innerHTML).toBe(
      '<img alt="" src="/plane.svg">Contact us'
    );
  });

  it("is decorative with an empty alt, and named by any other", async () => {
    await renderForm([image(), image({ fieldId: "b", alt: "A plane" })]);
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByRole("img", { name: "A plane" })).toBeTruthy();
  });

  it.each([
    "https://any.test/a.png",
    "//any.test/a.png",
    "a.png",
    "?a",
    PIXEL,
    "blob:http://localhost/1",
    "/a.png?q={{name}}", // as it is written
  ])("loads %s", async (src) => {
    expect((await show({ src }))!.getAttribute("src")).toBe(src);
  });

  it.each([
    "javascript:alert(1)",
    " java\nscript:alert(1)",
    "data:text/html,<p>",
    "ftp://any.test/a.png",
    "https://",
    { fn: () => "/a.png" },
    { $fn: "() => '/a.png'" },
    { toString: 1, valueOf: 1 },
    ["/a.png"],
    7,
  ])("doesn't load %j", async (src) => {
    expect(await show({ src })).toBeNull();
  });

  it("survives data where text belongs", async () => {
    const odd = { toString: 1, valueOf: 1 };
    const img = (await show({ alt: odd, width: odd, height: odd }))!;
    expect(img.getAttributeNames()).toEqual(["src"]);
  });
});

describe("the sites for images", () => {
  const cdn = { allowedOrigins: ["https://cdn.test"] };

  it.each<[string, any, boolean]>([
    ["https://cdn.test/a.png", cdn, true],
    ["/a.png", cdn, true],
    [PIXEL, cdn, true],
    ["https://other.test/a.png", cdn, false],
    ["//other.test/a.png", cdn, false],
    ["/\\other.test/a.png", cdn, false],
    ["https://cdn.test@other.test/a.png", cdn, false],
    ["https://cdn.test.other.test/a.png", cdn, false],
    ["https://cdn.test/a.png", { allowedEndpoints: ["/api/"] }, false],
    [
      "https://cdn.test/a.png",
      { allowedEndpoints: ["https://cdn.test/x/"] },
      true,
    ],
    ["https://cdn.test/a.png", { onRequest: () => ({}) }, false],
  ])("%s with %j: %s", async (src, props, isShown) => {
    expect(!!(await show({ src }, props))).toBe(isShown);
  });

  it("says why it is not shown", async () => {
    await show({ fieldId: "why", src: "https://other.test/a.png" }, cdn);
    expect(warn.mock.calls.flat().join()).toContain(
      'the image of the field "why" is not shown: its site is not in allowedOrigins'
    );
  });

  it("are those of the FormProvider around the form, too", async () => {
    const formData = schema([image({ src: "https://other.test/a.png" })]);
    const { container } = render(
      <FormProvider formSchema={formData} {...cdn}>
        <DynamicForm formData={formData} />
      </FormProvider>
    );
    await screen.findByText("Submit");
    expect(container.querySelector("img")).toBeNull();
  });

  it("no answer gets into an address", async () => {
    const sent = server();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const src = "https://cdn.test/{{plane}}{{x}}{{$response.iban}}.png";
    const { container } = await eventForm(
      [
        image({ src }),
        text("plane"),
        text("x"),
        button({
          request: { endpoint: "/api/me" },
          onSuccess: {
            set: { plane: "{{$response.iban}}", x: "{{$response.iban}}" },
          },
        }),
      ],
      { props: cdn }
    );
    await click();
    await sent[0].answer({ iban: "PRIVATE" });
    expect(container.querySelector("img")!.getAttribute("src")).toBe(src);
  });
});

describe("storing images", () => {
  it("keeps an address, but not one that ends with the page", () => {
    const json = stringifySchema(schema([image({ src: PIXEL })]));
    expect((parseSchema(json).fields[0] as any).src).toBe(PIXEL);
    expect(() =>
      stringifySchema(schema([image({ src: "blob:http://localhost/1" })]))
    ).toThrow("fields[0].src: a blob: address is gone");
  });
});

describe("validateSchema and images", () => {
  const issuesOf = (rest: any) =>
    validateSchema(schema([image(rest)])).map(
      ({ severity, path }) => `${severity} ${path.replace("fields[0].", "")}`
    );

  it.each([
    [{}, []],
    [{ src: PIXEL, alt: "x", width: 1.5, height: "50%" }, []],
    [{ src: "//cdn.test/a:b.png" }, []],
    [{ src: undefined, alt: undefined }, []],
    [{ as: "hr" }, ["error as"]],
    [{ alt: undefined }, ["warning alt"]],
    [{ alt: 3 }, ["error alt"]],
    [{ src: "" }, ["error src"]],
    [{ src: () => "/a.png" }, ["error src"]],
    [{ src: "/a?{{name}}" }, ["error src"]],
    [{ src: " java\nscript:alert(1)" }, ["error src"]],
    [{ src: "data:text/html,x" }, ["error src"]],
    [{ width: "10rem", height: {} }, ["warning width", "warning height"]],
  ])("%j: %j", (rest, expected) => {
    expect(issuesOf(rest)).toEqual(expected);
  });

  it("reports a stored function as the address", () => {
    expect(issuesOf({ src: { $fn: "() => '/a.png'" } })).toContain("error src");
  });
});
