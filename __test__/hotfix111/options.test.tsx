import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DynamicForm,
  FormRegistryProvider,
  useFormActions,
  useFormFieldSchema,
  useFormValues,
  registerField,
} from "@/index";
import React from "react";
import { byId, json, renderForm, schema, sleep, text, type } from "./helpers";

let respond: (url: string) => any;
const fetchMock = vi.fn(async (url: string) => respond(url));
const urls = () => fetchMock.mock.calls.map(([url]) => url);

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const select = (dynamicOptions: any, rest: any = {}) => ({
  fieldId: "s",
  type: "select",
  label: "s",
  dynamicOptions,
  ...rest,
});
const optionsOf = (id: string) =>
  [...byId(id).options].slice(1).map((option: any) => option.value);

describe("dynamicOptions", () => {
  it("does not take an error response for options", async () => {
    respond = () =>
      json([{ value: "x", label: "x" }], { ok: false, status: 500 });
    await renderForm([select({ endpoint: "/s", fetchOnInit: true })]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2)); // one retry
    await sleep(20);
    expect(optionsOf("s")).toEqual([]);
  });

  it.each(["select", "multiSelect", "gridview"])(
    "a %s survives a response that is not a list",
    async (fieldType) => {
      respond = () => json({ message: "nope" });
      await renderForm([
        text("a"),
        select({ endpoint: "/s", fetchOnInit: true }, { type: fieldType }),
      ]);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await sleep(20);
      expect(byId("a")).toBeTruthy();
      expect(byId("s")).toBeTruthy();
    }
  );

  it("prefixes relative endpoints with baseUrl", async () => {
    respond = () => json([]);
    await renderForm(
      [
        select({ endpoint: "/a", fetchOnInit: true }),
        select({ endpoint: "b", fetchOnInit: true }, { fieldId: "t" }),
        select(
          { endpoint: "https://other.test/c", fetchOnInit: true },
          { fieldId: "u" }
        ),
      ],
      { baseUrl: "https://api.test/v1/" }
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(urls().map((url) => url.split("?")[0])).toEqual([
      "https://api.test/v1/a",
      "https://api.test/v1/b",
      "https://other.test/c",
    ]);
  });

  it("encodes the values it puts in the endpoint", async () => {
    respond = () => json([]);
    await renderForm([
      text("q", { _defaultValue: "a&b/../c?d" }),
      text("host", { _defaultValue: "https://api.test/v1" }),
      select({ endpoint: "/s/{{q}}", fetchOnInit: true }),
      select({ endpoint: "{{host}}/t", fetchOnInit: true }, { fieldId: "t" }),
    ]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(urls()[0]).toContain("/s/a%26b%2F..%2Fc%3Fd?");
    expect(urls()[1]).toContain("https://api.test/v1/t?");
  });

  it("drops the old options when the request for new ones fails", async () => {
    respond = (url) =>
      url.includes("country=de")
        ? json(["Berlin"])
        : json({}, { ok: false, status: 500 });
    const { submit } = await renderForm([
      text("country", { _defaultValue: "de" }),
      select({
        endpoint: "/cities",
        params: { country: "country" },
        dependsOn: ["country"],
        fetchOnInit: true,
      }),
    ]);
    await waitFor(() => expect(optionsOf("s")).toEqual(["Berlin"]));
    type("s", "Berlin");
    type("country", "jp");
    await sleep(600);
    expect(optionsOf("s")).toEqual([]);
    expect((await submit()).values.s).toBe("");
    // Not repeated on every later change.
    const count = fetchMock.mock.calls.length;
    type("s", "");
    await sleep(600);
    expect(fetchMock.mock.calls.length).toBe(count);
  });

  it("starts at startPage", async () => {
    respond = () => json([]);
    await renderForm([
      select({
        endpoint: "/s",
        fetchOnInit: true,
        pagination: { startPage: 0 },
      }),
      select(
        {
          endpoint: "/t",
          fetchOnInit: true,
          pagination: { startPage: 0, pageMode: "skip" },
        },
        { fieldId: "t" }
      ),
    ]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(urls()).toEqual(["/s?page=0&limit=10", "/t?skip=0&limit=10"]);
  });
});

describe("gridview", () => {
  const grid = (dynamicOptions: any = {}, rest: any = {}) => ({
    fieldId: "g",
    type: "gridview",
    label: "g",
    dynamicOptions: { endpoint: "/g", ...dynamicOptions },
    ...rest,
  });
  const radios = () => screen.queryAllByRole("radio");
  beforeEach(() => {
    respond = (url) => {
      const kind = new URL(url, "http://x").searchParams.get("kind") ?? "";
      return json(
        [1, 2].map((n) => ({ value: `${kind}${n}`, label: `${kind}${n}` }))
      );
    };
  });

  it("refetches when a value it depends on changes", async () => {
    const { submit } = await renderForm([
      text("kind", { _defaultValue: "a" }),
      grid({ params: { kind: "kind" }, dependsOn: "kind" }),
    ]);
    fireEvent.click(await screen.findByRole("radio", { name: "a1" }));
    fireEvent.click(screen.getByText("Next"));
    await screen.findByText("Page 2");
    type("kind", "b");
    expect(await screen.findByRole("radio", { name: "b1" })).toBeTruthy();
    expect(screen.getByText("Page 1")).toBeTruthy();
    await waitFor(async () => expect((await submit()).values.g).toBe(""));
  });

  it.each([false, true])(
    "keeps a restored choice that is not on the first page (StrictMode: %s)",
    async (strict) => {
      const { submit } = await renderForm(
        [
          text("kind", { _defaultValue: "a" }),
          grid(
            { params: { kind: "kind" }, dependsOn: "kind" },
            { _defaultValue: "a7" }
          ),
          { fieldId: "r", type: "button", text: "reset", buttonType: "reset" },
        ],
        { strict }
      );
      await screen.findByRole("radio", { name: "a1" });
      type("kind", "b");
      await screen.findByRole("radio", { name: "b1" });
      await waitFor(async () => expect((await submit()).values.g).toBe(""));
      fireEvent.click(byId("r"));
      await screen.findByRole("radio", { name: "a1" });
      await sleep(50);
      expect((await submit()).values.g).toBe("a7");
    }
  );

  it("keeps the choice when its dependency is changed back at once", async () => {
    const { submit } = await renderForm([
      text("kind", { _defaultValue: "a" }),
      grid(
        { params: { kind: "kind" }, dependsOn: "kind" },
        { _defaultValue: "a7" }
      ),
    ]);
    await screen.findByRole("radio", { name: "a1" });
    type("kind", "b");
    await sleep(100);
    type("kind", "a");
    await sleep(700);
    expect((await submit()).values.g).toBe("a7");
  });

  it("keeps a choice that is set right after its dependency", async () => {
    registerField("set-b7", () => {
      const { setValue } = useFormActions();
      return (
        <button type="button" onClick={() => setValue("g", "b7")}>
          set b7
        </button>
      );
    });
    const { submit } = await renderForm([
      text("kind", { _defaultValue: "a" }),
      grid({ params: { kind: "kind" }, dependsOn: "kind" }),
      { fieldId: "x", type: "set-b7" },
    ]);
    await screen.findByRole("radio", { name: "a1" });
    type("kind", "b");
    await sleep(100);
    fireEvent.click(screen.getByText("set b7"));
    await screen.findByRole("radio", { name: "b1" });
    await sleep(50);
    expect((await submit()).values.g).toBe("b7");
  });

  it("clears an old item that is chosen before the new ones arrive", async () => {
    const { submit } = await renderForm([
      text("kind", { _defaultValue: "a" }),
      grid({ params: { kind: "kind" }, dependsOn: "kind" }),
    ]);
    await screen.findByRole("radio", { name: "a1" });
    type("kind", "b");
    fireEvent.click(screen.getByRole("radio", { name: "a2" }));
    await screen.findByRole("radio", { name: "b1" });
    await waitFor(async () => expect((await submit()).values.g).toBe(""));
  });

  it("with fetchOnInit: false loads once its dependency changes", async () => {
    await renderForm([
      text("kind"),
      grid({
        params: { kind: "kind" },
        dependsOn: ["kind"],
        fetchOnInit: false,
      }),
    ]);
    await sleep(20);
    expect(fetchMock).not.toHaveBeenCalled();
    type("kind", "b");
    expect(await screen.findByRole("radio", { name: "b1" })).toBeTruthy();
  });

  it("cannot be changed while disabled", async () => {
    const { submit } = await renderForm([grid({}, { disabled: true })]);
    await waitFor(() => expect(radios()).toHaveLength(2));
    fireEvent.click(radios()[0]);
    fireEvent.keyDown(radios()[0], { key: "Enter" });
    expect((await submit()).values.g).toBeUndefined();
    expect(byId("g").getAttribute("aria-disabled")).toBe("true");
    expect(radios()[0].getAttribute("tabindex")).toBe("-1");
  });

  it("calls its change, focus and blur events", async () => {
    const calls: string[] = [];
    const on = (name: string) => (_e: any, id: string, values: any) =>
      calls.push(`${name} ${id} ${values.g}`);
    await renderForm([
      text("a"),
      grid(
        {},
        {
          events: {
            onCustomChange: on("change"),
            onCustomFocus: on("focus"),
            onCustomBlur: on("blur"),
          },
        }
      ),
    ]);
    await waitFor(() => expect(radios()).toHaveLength(2));
    act(() => radios()[0].focus());
    fireEvent.click(radios()[0]);
    act(() => byId("a").focus());
    expect(calls).toEqual(["focus g undefined", "change g 1", "blur g 1"]);
  });

  it("takes a list of strings and a 0-based API", async () => {
    respond = () => json(["red", "blue"]);
    const { submit } = await renderForm([
      grid({ pagination: { startPage: 0 } }),
    ]);
    fireEvent.click(await screen.findByRole("radio", { name: "blue" }));
    expect((await submit()).values.g).toBe("blue");
    expect(urls()).toEqual(["/g?page=0&limit=10"]);
    fireEvent.click(screen.getByText("Next"));
    await waitFor(() => expect(urls()[1]).toBe("/g?page=1&limit=10"));
  });
});

describe("the form", () => {
  it("applies the defaults of fields that arrive later", async () => {
    const onSubmit = vi.fn();
    const form = (fields: any[]) => (
      <DynamicForm formData={schema(fields)} onSubmit={onSubmit} />
    );
    const view = render(form([text("a", { _defaultValue: "1" })]));
    type("a", "typed");
    view.rerender(
      form([
        text("a", { _defaultValue: "1" }),
        text("b", { _defaultValue: "2" }),
      ])
    );
    expect(byId("a").value).toBe("typed");
    expect(byId("b").value).toBe("2");
  });

  it("loads the options of the restored values after resetForm", async () => {
    respond = (url) => json([url.includes("de") ? "Berlin" : "Tokyo"]);
    await renderForm([
      text("country", { _defaultValue: "de" }),
      select({ endpoint: "/{{country}}", dependsOn: ["country"] }),
      { fieldId: "r", type: "button", text: "reset", buttonType: "reset" },
    ]);
    type("country", "jp");
    await waitFor(() => expect(optionsOf("s")).toEqual(["Tokyo"]));
    fireEvent.click(byId("r"));
    await waitFor(() => expect(optionsOf("s")).toEqual(["Berlin"]));
  });

  it("keeps a restored value that the reloaded options don't contain", async () => {
    respond = (url) => json([url.includes("de") ? "Berlin" : "Tokyo"]);
    const { submit } = await renderForm([
      text("country", { _defaultValue: "de" }),
      select(
        { endpoint: "/{{country}}", dependsOn: ["country"] },
        { _defaultValue: "Bonn" }
      ),
      { fieldId: "r", type: "button", text: "reset", buttonType: "reset" },
    ]);
    type("country", "jp");
    await waitFor(() => expect(optionsOf("s")).toEqual(["Tokyo"]));
    fireEvent.click(byId("r"));
    await waitFor(() => expect(optionsOf("s")).toEqual(["Berlin"]));
    await sleep(20);
    expect((await submit()).values.s).toBe("Bonn");
  });

  it("requests nothing for a parent that resetForm emptied", async () => {
    respond = () => json(["Tokyo"]);
    await renderForm([
      text("country"),
      select({ endpoint: "/{{country}}", dependsOn: ["country"] }),
      { fieldId: "r", type: "button", text: "reset", buttonType: "reset" },
    ]);
    type("country", "jp");
    await waitFor(() => expect(optionsOf("s")).toEqual(["Tokyo"]));
    fetchMock.mockClear();
    fireEvent.click(byId("r"));
    await waitFor(() => expect(optionsOf("s")).toEqual([]));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("registers under the formId prop", async () => {
    const Values = () => (
      <output>{JSON.stringify(useFormValues("mine"))}</output>
    );
    render(
      <FormRegistryProvider>
        <DynamicForm
          formId="mine"
          formData={schema([text("a", { _defaultValue: "1" })])}
        />
        <Values />
      </FormRegistryProvider>
    );
    await waitFor(() =>
      expect(screen.getByRole("status", { hidden: true }).textContent).toBe(
        '{"a":"1"}'
      )
    );
  });

  it("useFormFieldSchema returns computed props resolved", async () => {
    registerField("schema111", () => {
      const field: any = useFormFieldSchema("a");
      return <output>{String(field.label)}</output>;
    });
    await renderForm([
      text("a", { label: ({ values }: any) => `label ${values.b ?? ""}` }),
      text("b"),
      { fieldId: "x", type: "schema111" },
    ]);
    type("b", "now");
    expect(document.querySelector("output")!.textContent).toBe("label now");
  });
});
