import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import React, { useState } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  DynamicForm,
  FormContext,
  FormProvider,
  registerField,
  unregisterField,
  useField,
  useForm,
} from "@/index";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";
import {
  button,
  click,
  eventForm,
  Sent,
  server,
  settle,
  statusOf,
} from "./eventHelpers";

let sent: Sent[];
let error: ReturnType<typeof vi.spyOn>;
const errors = () =>
  error.mock.calls.map((call: any[]) => call.map(String).join(" "));

// On a busy machine, the first event would wait longer for it than `settle`.
beforeAll(async () => void (await import("@/eventActions")));
beforeEach(() => {
  sent = server();
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const url = (path: string) => new URL(path, location.origin).href;
const get = (endpoint = "/api/a", rest: any = {}) => ({
  request: { endpoint, ...rest },
});

describe("the request", () => {
  it("fills in values of fields, which keep their type in the body", async () => {
    await eventForm([
      { fieldId: "qty", type: "number", label: "qty", _defaultValue: 3 },
      text("name", { _defaultValue: "A&B/é" }),
      {
        fieldId: "tags",
        type: "multiSelect",
        options: ["a"],
        _defaultValue: ["a", "b"],
      },
      text("empty"),
      button({
        request: {
          method: "post",
          endpoint: "/api/{{name}}/x?n={{ name }}",
          query: { q: "{{qty}}", t: "{{tags}}", none: "{{empty}}", gone: null },
          headers: { "Accept-Language": "fa" },
          body: {
            qty: "{{qty}}",
            tags: "{{tags}}",
            none: "{{nobody}}",
            text: "{{qty}} of {{name}} {{tags}}",
            deep: [{ qty: "{{qty}}" }, 5, null, true],
            literal: "{{ }} {qty}",
          },
        },
      }),
    ]);
    await click();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe(
      url("/api/A%26B%2F%C3%A9/x?n=A%26B%2F%C3%A9&q=3&t=a&t=b&none=").replace(
        "&none=",
        ""
      )
    );
    expect(sent[0].init.method).toBe("POST");
    expect(sent[0].init.credentials).toBe("same-origin");
    expect(sent[0].init.redirect).toBe("error");
    expect(Object.fromEntries(sent[0].init.headers)).toEqual({
      "accept-language": "fa",
      "content-type": "application/json",
    });
    expect(sent[0].body).toEqual({
      qty: 3,
      tags: ["a", "b"],
      text: "3 of A&B/é a,b",
      deep: [{ qty: 3 }, 5, null, true],
      literal: " {qty}",
    });
  });

  it("uses the baseUrl of the schema", async () => {
    await eventForm([button(get("a/b"))], { baseUrl: "/api/v1/" });
    await click();
    expect(sent[0].url).toBe(url("/api/v1/a/b"));
  });

  it.each<[string, any, string]>([
    ["without allowedEndpoints", get(), "does not set allowedEndpoints"],
    ["to an address that is not listed", get("/other"), 'add "/other"'],
    [
      "with a body in a GET",
      get("/api/a", { body: {} }),
      "GET request has no body",
    ],
    ["with another method", get("/api/a", { method: "TRACE" }), "method"],
    ["with a cookie", get("/api/a", { headers: { Cookie: "a=b" } }), "Cookie"],
    ["without an endpoint", { request: {} }, "no endpoint"],
  ])(
    "is refused %s, with a reason in the console",
    async (name, action, why) => {
      await eventForm([button(action)], {
        props: {
          allowedEndpoints: name.includes("without allowed")
            ? undefined
            : ["/api/"],
        },
      });
      await click();
      expect(sent).toHaveLength(0);
      expect(errors().join()).toContain(why);
      expect(errors().join()).toContain('onCustomClick of "go"');
      expect(statusOf()).toHaveTextContent(
        "The request failed. Please try again."
      );
      expect(statusOf()).toHaveAttribute("data-tone", "error");
    }
  );

  it("holds no files and nothing else that is no data", async () => {
    const file = new File(["x"], "x.txt");
    await eventForm([
      text("f", { _defaultValue: file }),
      text("e", { _defaultValue: <b>x</b> }),
      button({
        request: { method: "POST", endpoint: "/api/a", body: "{{f}}" },
      }),
      button(
        { request: { method: "POST", endpoint: "/api/a", body: ["{{e}}"] } },
        { fieldId: "go2", text: "Go2" }
      ),
    ]);
    await click();
    await click("go2");
    expect(sent).toHaveLength(0);
    expect(errors().filter((e) => e.includes("can be used"))).toHaveLength(2);
  });

  it("waits for `delay`, and starts over with each event", async () => {
    await eventForm([
      text("a", {
        events: { onCustomChange: get("/api/{{a}}", { delay: 80 }) },
      }),
    ]);
    type("a", "1");
    await sleep(40);
    type("a", "12");
    await sleep(40);
    type("a", "123");
    expect(sent).toHaveLength(0);
    await sleep(150);
    expect(sent.map((s) => s.url)).toEqual([url("/api/123")]);
  });

  it("ends after `timeout`, also if nothing heeds the signal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {}))
    );
    await eventForm([
      button({
        ...get("/api/a", { timeout: 30 }),
        onError: { message: "Too slow: {{$status}}" },
      }),
    ]);
    await click();
    await sleep(60);
    expect(statusOf()).toHaveTextContent("Too slow:");
    expect(errors().join()).toContain("no answer in time");
  });
});

describe("onRequest", () => {
  it("adds headers, which win over those of the schema however they are written", async () => {
    const onRequest = vi.fn(async (_url: string, init: RequestInit) => ({
      headers: { ...init.headers, Authorization: "t", Accept: "app" },
    }));
    await eventForm(
      [
        button({
          request: {
            endpoint: "/api/a",
            method: "POST",
            body: 1,
            headers: { accept: "schema" },
          },
        }),
      ],
      { props: { onRequest } }
    );
    await click();
    expect(onRequest.mock.calls[0][0]).toBe(url("/api/a"));
    expect(Object.fromEntries(sent[0].init.headers)).toEqual({
      accept: "app",
      authorization: "t",
      "content-type": "application/json",
    });
    expect(sent[0].body).toBe(1);
  });

  it("can't turn redirects on, nor change the address", async () => {
    await eventForm([button(get())], {
      props: { onRequest: () => ({ redirect: "follow", url: "/evil" }) },
    });
    await click();
    expect(sent[0].url).toBe(url("/api/a"));
    expect(sent[0].init.redirect).toBe("error");
  });

  it("refuses with false, or by an error", async () => {
    for (const onRequest of [
      () => false,
      () => {
        throw new Error("no token");
      },
    ]) {
      await eventForm([button(get())], { props: { onRequest } });
      await click();
      expect(sent).toHaveLength(0);
      expect(statusOf()).toHaveAttribute("data-tone", "error");
      cleanup();
    }
    expect(errors().join()).toContain("onRequest refused it");
    expect(errors().join()).toContain("no token");
  });

  it("never sees an address that is refused", async () => {
    const onRequest = vi.fn();
    await eventForm([button(get("/other"))], { props: { onRequest } });
    await click();
    expect(onRequest).not.toHaveBeenCalled();
  });
});

describe("the answer", () => {
  const all = {
    ...get(),
    onSuccess: {
      message: "yes {{$status}} {{$response.a.0.b}}",
      tone: "success",
    },
    onError: { message: "no {{$status}} {{$response.why}}", tone: "error" },
  };

  it.each<[string, (s: Sent) => Promise<void>, string]>([
    ["JSON", (s) => s.answer({ a: [{ b: 7 }] }), "yes 200 7"],
    ["201", (s) => s.answer({}, 201), "yes 201"],
    ["nothing", (s) => s.answer(undefined, 204), "yes 204"],
    ["an empty text", (s) => s.answer(""), "yes 200"],
    ["404 with JSON", (s) => s.answer({ why: "gone" }, 404), "no 404 gone"],
    ["500 with HTML", (s) => s.answer("<h1>x</h1>", 500), "no 500"],
    ["HTML", (s) => s.answer("<h1>x</h1>"), "no 200"],
    ["a network error", (s) => s.fail(), "no"],
  ])("%s", async (_, reply, expected) => {
    await eventForm([button(all)]);
    await click();
    await reply(sent[0]);
    expect(statusOf().textContent!.trim()).toBe(expected);
    expect(statusOf()).toHaveAttribute("role", "status");
  });

  it("is explained in the console if it is no JSON, but not a status with onError", async () => {
    await eventForm([button(all)]);
    await click();
    await sent[0].answer({ why: "gone" }, 404);
    expect(errors()).toEqual([]);
    await click();
    await sent[1].answer("<h1>x</h1>");
    expect(errors().join()).toContain("The answer is not JSON.");
  });

  it("that followed a redirect is refused", async () => {
    await eventForm([button(all)]);
    const answer = new Response("{}");
    Object.defineProperty(answer, "redirected", { value: true });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer)
    );
    await click();
    expect(statusOf().textContent!.trim()).toBe("no");
  });

  it("decides what comes next, down to another request", async () => {
    await eventForm([
      text("name"),
      { fieldId: "city", type: "select", label: "city", options: [] },
      button({
        ...get("/api/customer"),
        onSuccess: [
          {
            if: {
              dependsOn: "$response.found",
              condition: "equals",
              value: true,
            },
            then: [
              {
                set: { name: "{{$response.name}}", city: "B" },
                setOptions: { city: "{{$response.cities}}" },
              },
              {
                request: {
                  method: "POST",
                  endpoint: "/api/{{$response.id}}/log",
                  body: { city: "{{city}}", id: "{{$response.id}}" },
                },
                onSuccess: { message: "done {{$response.n}}" },
              },
            ],
            else: { message: "No such customer", tone: "error" },
          },
        ],
      }),
    ]);
    await click();
    await sent[0].answer({
      found: true,
      name: "Ann",
      id: 9,
      cities: ["A", { value: "B", label: "Bee" }],
    });
    expect(byId("name").value).toBe("Ann");
    expect(byId("city").value).toBe("B");
    expect([...byId("city").options].map((o: any) => o.text)).toContain("Bee");
    expect(sent[1].url).toBe(url("/api/9/log"));
    expect(sent[1].body).toEqual({ city: "B", id: 9 });
    await sent[1].answer({ n: 1 });
    expect(statusOf()).toHaveTextContent("done 1");

    await click();
    await sent[2].answer({ found: false });
    expect(statusOf()).toHaveTextContent("No such customer");
  });

  it("stops at an `if` that is no condition", async () => {
    await eventForm([
      button([
        {
          if: { dependsOn: "a" },
          then: { message: "x" },
          else: { message: "y" },
        },
        { message: "z" },
      ]),
    ]);
    await click();
    expect(statusOf()).toBeEmptyDOMElement();
    expect(errors().join()).toContain('"if" holds no condition');
  });

  it("ends a run with more than 10 requests", async () => {
    let action: any = { message: "end" };
    for (let i = 0; i < 12; i++)
      action = { ...get(`/api/${i}`), onSuccess: action };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}"))
    );
    await eventForm([button(action)]);
    await click();
    await settle();
    expect(fetch).toHaveBeenCalledTimes(10);
    expect(errors().join()).toContain("more than 10 requests");
  });
});

describe("what an answer can't do", () => {
  it("set anything but fields, or keys such as __proto__", async () => {
    const { submit } = await eventForm([
      text("a"),
      button({
        ...get(),
        onSuccess: [
          JSON.parse(
            '{"set":{"__proto__":{"x":1},"constructor":"y","nobody":1,"a":"{{$response.__proto__}}"}}'
          ),
          { run: ({ response }: any) => ({ set: response }) },
        ],
      }),
    ]);
    await click();
    await sent[0].answer('{"__proto__":{"x":2},"toString":"z","a":"ok"}');
    const { values } = await submit();
    expect(Object.keys(values).sort()).toEqual(["a"]);
    expect(values.a).toBe("ok");
    expect(values.x).toBeUndefined();
    expect(({} as any).x).toBeUndefined();
    expect(errors().join()).toContain(
      '"nobody" stays as it is: there is no such field'
    );
  });

  it("take the form down, or show elements", async () => {
    const bad = { toString: 1, valueOf: 1 };
    const element = { $$typeof: "Symbol(react.element)", type: "b", props: {} };
    await eventForm([
      text("a", { _defaultValue: "before" }),
      {
        fieldId: "boxes",
        type: "checkbox",
        label: "boxes",
        options: ["a", "b"],
      },
      { fieldId: "list", type: "select", label: "list", options: ["x"] },
      { fieldId: "file", type: "file", label: "file" },
      button({
        ...get(),
        onSuccess: [
          { set: { a: "{{$response.bad}}" } },
          { set: { a: ["{{$response.bad}}"] } },
          { set: { a: "{{$response.element}}" } },
          { set: { boxes: "a", file: "x" } },
          { set: { boxes: ["{{$response.bad}}"] } },
          { setOptions: { list: "{{$response.bad}}" } },
          { setOptions: { list: ["{{$response.element}}"] } },
          {
            setOptions: { list: [{ value: "x", label: "{{$response.bad}}" }] },
          },
          { setOptions: { a: ["x"] } },
          { message: "{{$response.html}}" },
          { message: "{{$response.element}}" },
        ],
      }),
    ]);
    await click();
    await sent[0].answer({
      bad,
      element,
      html: "<img src=x onerror=alert(1)>",
    });
    expect(byId("a").value).toBe("before");
    expect(byId("list").options.length).toBeGreaterThan(0);
    expect(statusOf().textContent).toBe("<img src=x onerror=alert(1)>");
    expect(statusOf().children).toHaveLength(0);
    expect(
      errors().filter((e) => e.includes("stays as it is")).length
    ).toBeGreaterThanOrEqual(9);
  });

  it("give an option anything but value, label and disabled", async () => {
    await eventForm([
      { fieldId: "r", type: "radio", label: "r", options: ["x"] },
      button({ ...get(), onSuccess: { setOptions: { r: "{{$response}}" } } }),
    ]);
    await click();
    await sent[0].answer([
      {
        value: 1,
        label: "One",
        disabled: true,
        style: { color: "red" },
        onclick: "x",
        formAction: "x",
      },
      2,
      "three",
    ]);
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.map((r) => r.value)).toEqual(["1", "2", "three"]);
    expect(radios[0]).toBeDisabled();
    expect(radios[0].getAttribute("style")).toBeNull();
    expect(radios[0].hasAttribute("formaction")).toBe(false);
  });

  it("have its placeholders filled in", async () => {
    await eventForm([
      text("secret", { _defaultValue: "42" }),
      text("a"),
      button({
        ...get("/api/1"),
        onSuccess: [
          { set: { a: "{{$response.echo}}" } },
          { message: "{{$response.echo}}!" },
          {
            run: ({ response }: any) => ({
              request: {
                method: "POST",
                endpoint: "/api/2",
                body: { x: response.echo, all: response },
              },
              onSuccess: { message: "{{$response.n}} {{secret}}" },
            }),
          },
        ],
      }),
    ]);
    await click();
    await sent[0].answer({ echo: "{{secret}}" });
    expect(byId("a").value).toBe("{{secret}}");
    expect(statusOf().textContent).toBe("{{secret}}!");
    expect(JSON.stringify(sent[1].body)).not.toContain("42");
    expect(errors().join()).toContain('not filled in in what "run" gives back');
    await sent[1].answer({ n: 5 });
    expect(statusOf().textContent).toBe("5 ");
  });
});

describe("passwords", () => {
  const pw = {
    fieldId: "pw",
    type: "password",
    label: "pw",
    _defaultValue: "s3cret",
  };
  const noLeak = () => {
    for (const { url, init } of sent) {
      expect(url).not.toContain("s3cret");
      expect(JSON.stringify(init.body ?? "")).not.toContain("s3cret");
    }
    expect(errors().join()).not.toContain("s3cret");
  };

  it("are left out everywhere", async () => {
    const seen: any[] = [];
    const run = (context: any) => {
      seen.push(context);
      return { set: { copy: context.values.pw ?? "none" } };
    };
    await eventForm([
      { ...pw, events: { onCustomBlur: { run } } },
      text("copy"),
      { fieldId: "g", type: "group", fields: [{ ...pw, fieldId: "deep" }] },
      button([
        { set: { copy: "{{pw}}" } },
        { set: { copy: "x{{ pw }}{{deep}}" } },
        { run },
        {
          if: { dependsOn: "pw", condition: "contains", value: "s3" },
          then: { set: { copy: "leak" } },
        },
        {
          if: { dependsOn: ["pw"], condition: "contains", value: "s3" },
          then: { set: { copy: "leak" } },
        },
        {
          run: () => ({
            if: { dependsOn: "pw", condition: "contains", value: "s3" },
            then: { set: { copy: "leak" } },
          }),
        },
        {
          request: {
            method: "POST",
            endpoint: "/api/{{pw}}?a={{pw}}",
            query: { a: "{{pw}}" },
            body: {
              a: "{{pw}}",
              b: "{{copy}}",
              c: ["{{deep}}"],
              d: "{{$response.pw}}",
            },
          },
        },
      ]),
    ]);
    await click();
    expect(sent).toHaveLength(1);
    expect(sent[0].body).toEqual({ b: "none", c: [null] });
    fireEvent.focus(byId("pw"));
    fireEvent.blur(byId("pw"));
    await settle();
    expect(
      seen.map((c) => [c.value, "pw" in c.values, "deep" in c.values])
    ).toEqual([
      [undefined, false, false],
      [undefined, false, false],
    ]);
    noLeak();
    expect(errors().join()).toContain('The password "pw" is never used');
  });

  it("of another form with the same provider too, also after it is gone", async () => {
    const other = schema([pw], { formId: "other" });
    const mine = schema([
      button({
        request: { method: "POST", endpoint: "/api/a", body: { a: "{{pw}}" } },
      }),
    ]);
    const App = () => {
      const [first, setFirst] = useState(true);
      return (
        <FormProvider formSchema={schema([])} allowedEndpoints={["/api/"]}>
          {first && <DynamicForm formData={other} />}
          <DynamicForm formData={mine} />
          <button onClick={() => setFirst(false)}>next</button>
        </FormProvider>
      );
    };
    render(<App />);
    await screen.findByText("Go");
    await settle();
    fireEvent.change(byId("pw"), { target: { value: "s3cret" } });
    await act(async () => fireEvent.click(screen.getByText("next")));
    expect(byId("pw")).toBeNull();
    await click();
    expect(sent).toHaveLength(1);
    noLeak();
  });
});

describe("run", () => {
  it("gets the answer and decides what comes next, also later", async () => {
    const run = vi.fn(async ({ response }: any) => [
      { set: { a: response.n + 1 } },
      { message: "ok" },
    ]);
    await eventForm([
      text("a", { _defaultValue: "x" }),
      button({ ...get(), onSuccess: { run } }),
    ]);
    await click();
    await sent[0].answer({ n: 1 });
    expect(run.mock.calls[0][0]).toMatchObject({
      fieldId: "go",
      response: { n: 1 },
      status: 200,
    });
    expect((run.mock.calls[0][0] as any).values.a).toBe("x");
    expect((run.mock.calls[0][0] as any).signal.aborted).toBe(false);
    expect(byId("a").value).toBe("2");
    expect(statusOf()).toHaveTextContent("ok");
  });

  it("has its result checked like the schema", async () => {
    for (const result of [
      "text",
      [5],
      { sett: {} },
      { set: { nobody: 1 } },
      { onSuccess: {} },
      { then: {} },
      { request: { endpoint: "https://evil.test/a" } },
      { request: "x" },
      { run: "x" },
      { run: { $fn: "() => 1" } },
    ]) {
      error.mockClear();
      await eventForm([button({ run: () => result })]);
      await click();
      expect(errors().length, JSON.stringify(result)).toBeGreaterThan(0);
      cleanup();
    }
    expect(sent).toHaveLength(0);
  });

  it("that throws, or never ends, leaves the form as it is", async () => {
    await eventForm([
      button({
        run: () => {
          throw new Error("oops");
        },
      }),
      button(
        {
          run: function again(): any {
            return { run: again };
          },
        },
        { fieldId: "loop", text: "Loop" }
      ),
    ]);
    await click();
    expect(errors().join()).toContain("oops");
    await click("loop");
    expect(errors().join()).toContain("more than 1000 things");
  });

  it("uses the latest function of a schema that is written inline", async () => {
    const got: number[] = [];
    const App = () => {
      const [n, setN] = useState(0);
      return (
        <>
          <button onClick={() => setN(5)}>five</button>
          <DynamicForm
            formData={schema([
              {
                fieldId: "g",
                type: "group",
                fields: [button({ run: () => void got.push(n) })],
              },
            ])}
          />
        </>
      );
    };
    render(<App />);
    await screen.findByText("Go");
    await click();
    fireEvent.click(screen.getByText("five"));
    await click();
    expect(got).toEqual([0, 5]);
  });
});

describe("when a run ends", () => {
  it("the same event with nothing changed is ignored, another one replaces it", async () => {
    await eventForm([
      text("a", { _defaultValue: "1" }),
      text("other"),
      button({
        ...get("/api/{{a}}"),
        onSuccess: { message: "{{$response.n}}" },
      }),
    ]);
    await click();
    await click();
    expect(sent).toHaveLength(1);
    type("other", "x");
    await click();
    expect(sent).toHaveLength(2);
    expect(sent[0].init.signal.aborted).toBe(true);
    await sent[1].answer({ n: "second" });
    expect(statusOf()).toHaveTextContent("second");
    // It is over now, so the same event counts again.
    await click();
    expect(sent).toHaveLength(3);
  });

  it("a changed value that was sent ends it, another one doesn't", async () => {
    await eventForm([
      text("a", { _defaultValue: "1" }),
      text("b"),
      button({
        request: {
          endpoint: "/api/a",
          query: { a: "{{a}}" },
          loadingText: "Wait",
        },
        onSuccess: { message: "ok" },
      }),
    ]);
    await click();
    expect(statusOf()).toHaveTextContent("Wait");
    expect(statusOf()).toHaveAttribute("data-tone", "loading");
    type("b", "x");
    expect(sent[0].init.signal.aborted).toBe(false);
    type("a", "2");
    expect(sent[0].init.signal.aborted).toBe(true);
    await settle();
    expect(statusOf()).toBeEmptyDOMElement();
    expect(errors()).toEqual([]);
  });

  it("a reset ends it, with its messages and options", async () => {
    await eventForm([
      text("a"),
      { fieldId: "s", type: "select", label: "s", options: ["old"] },
      button([{ setOptions: { s: ["new"] }, message: "hi" }]),
      button(
        { ...get(), onSuccess: { set: { a: "late" } } },
        { fieldId: "ask", text: "Ask" }
      ),
      { fieldId: "reset", type: "button", buttonType: "reset", text: "Reset" },
    ]);
    const options = () =>
      [...byId("s").options].map((o: any) => o.value).filter(Boolean);
    await click();
    expect(options()).toEqual(["new"]);
    expect(statusOf()).toHaveTextContent("hi");
    await click("ask");
    await act(async () => void fireEvent.click(byId("reset")));
    expect(sent[0].init.signal.aborted).toBe(true);
    await sent[0].answer({});
    expect(byId("a").value).toBe("");
    expect(options()).toEqual(["old"]);
    expect(statusOf()).toBeEmptyDOMElement();
  });

  it("an unmounted form ends it, also under a provider that stays", async () => {
    const seen: any[] = [];
    const Values = () => {
      seen.push(useForm().values);
      return null;
    };
    const formData = schema([
      text("a"),
      button({ ...get(), onSuccess: { set: { a: "late" } } }),
    ]);
    const App = () => {
      const [shown, setShown] = useState(true);
      return (
        <FormProvider formSchema={formData} allowedEndpoints={["/api/"]}>
          <Values />
          {shown && <DynamicForm formData={formData} />}
          <button onClick={() => setShown(false)}>hide</button>
        </FormProvider>
      );
    };
    render(<App />);
    await screen.findByText("Go");
    await click();
    expect(sent).toHaveLength(1);
    await act(async () => fireEvent.click(screen.getByText("hide")));
    expect(sent[0].init.signal.aborted).toBe(true);
    await sent[0].answer({});
    expect(seen.at(-1).a).not.toBe("late");
  });

  it("a field that hides itself goes on with it", async () => {
    await eventForm([
      text("a"),
      button(
        [{ set: { a: "x" } }, { ...get(), onSuccess: { set: { a: "y" } } }],
        {
          visibility: {
            not: { dependsOn: "a", condition: "equals", value: "x" },
          },
        }
      ),
    ]);
    await click();
    expect(byId("go")).toBeNull();
    await sent[0].answer({});
    expect(byId("a").value).toBe("y");
  });

  it("works in StrictMode, once per click", async () => {
    await eventForm(
      [text("a"), button({ ...get(), onSuccess: { set: { a: "1" } } })],
      { strict: true }
    );
    await click();
    expect(sent).toHaveLength(1);
    await sent[0].answer({});
    expect(byId("a").value).toBe("1");
  });
});

describe("set", () => {
  it("checks a field like a change by the user", async () => {
    const minLength = [{ minLength: 3, message: "short" }];
    await eventForm(
      [
        text("a", { validation: minLength }),
        text("b", { validation: minLength }),
        button({ set: { a: "x", b: "x" } }),
        button({ set: { a: "long enough" } }, { fieldId: "fix", text: "Fix" }),
      ],
      { options: { debounce: 0 } }
    );
    fireEvent.focus(byId("a"));
    fireEvent.blur(byId("a"));
    await click();
    await sleep(50);
    // Only the one that the user has been in.
    expect(screen.getAllByText("short")).toHaveLength(1);
    await click("fix");
    await sleep(50);
    expect(screen.queryByText("short")).toBeNull();
  });

  it("drops a choice that new options don't offer", async () => {
    const { submit } = await eventForm([
      {
        fieldId: "s",
        type: "select",
        label: "s",
        options: ["a"],
        _defaultValue: "a",
      },
      {
        fieldId: "m",
        type: "multiSelect",
        label: "m",
        options: ["a", "b"],
        _defaultValue: ["a", "b"],
      },
      button({ setOptions: { s: ["b"], m: ["b", "c"] } }),
    ]);
    await click();
    expect((await submit()).values).toEqual({ s: "", m: ["b"] });
  });

  it("doesn't start an endless loop with an event that it causes", async () => {
    const run = vi.fn(({ values }: any) => ({
      set: { m: [values.m?.[0] === "a" ? "b" : "a"] },
    }));
    await eventForm([
      {
        fieldId: "m",
        type: "multiSelect",
        label: "m",
        options: ["a", "b"],
        events: { onCustomChangeItems: { run } },
      },
    ]);
    await sleep(200);
    const calls = run.mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(20);
    await sleep(100);
    expect(run.mock.calls.length).toBe(calls);
    expect(errors().join()).toContain("endless chain");
  });

  it("ends a chain in which every run follows after a while", async () => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ n: n++ % 2 ? "a" : "b" }))
      )
    );
    await eventForm([
      {
        fieldId: "m",
        type: "multiSelect",
        label: "m",
        options: ["a", "b"],
        events: {
          onCustomChangeItems: {
            ...get("/api/a", { delay: 1 }),
            onSuccess: { set: { m: ["{{$response.n}}"] } },
          },
        },
      },
    ]);
    await vi.waitFor(() => expect(errors().join()).toContain("endless chain"), {
      timeout: 3000,
    });
    const calls = vi.mocked(fetch).mock.calls.length;
    expect(calls).toBeLessThanOrEqual(20);
    await sleep(100);
    expect(vi.mocked(fetch).mock.calls.length).toBe(calls);
  });

  it("ends a chain in which a field appears and takes the focus", async () => {
    const run = vi.fn(({ values }: any) => ({
      set: { on: values.on === "x" ? "y" : "x" },
    }));
    const field = (fieldId: string, value: string) =>
      text(fieldId, {
        autoFocus: true,
        visibility: { dependsOn: "on", condition: "equals", value },
        events: { onCustomFocus: { run } },
      });
    await eventForm([
      text("on"),
      field("x", "x"),
      field("y", "y"),
      button({ set: { on: "x" } }),
    ]);
    await click();
    await sleep(300);
    const calls = run.mock.calls.length;
    expect(calls).toBeLessThanOrEqual(40);
    await sleep(100);
    expect(run.mock.calls.length).toBe(calls);
  });

  it("counts anew with each input by the user", async () => {
    await eventForm([
      text("a", { events: { onCustomChange: { set: { b: "{{a}}" } } } }),
      text("b"),
    ]);
    for (let i = 0; i < 50; i++) type("a", `${i}`);
    await settle();
    expect(byId("b").value).toBe("49");
    expect(errors()).toEqual([]);
  });

  it("doesn't let a value grow without an end", async () => {
    registerField("own", () => null);
    await eventForm([
      text("a", { _defaultValue: "x".repeat(60_000) }),
      { fieldId: "o", type: "own", _defaultValue: ["x"] },
      { fieldId: "m", type: "multiSelect", options: ["a"] },
      { fieldId: "s", type: "select", options: ["old"] },
      button([
        { set: { a: "{{a}}{{a}}" } },
        ...Array(20).fill({ set: { o: ["{{o}}", "{{o}}"] } }),
        {
          ...get(),
          onSuccess: {
            set: { m: "{{$response}}" },
            setOptions: { s: "{{$response}}" },
          },
        },
      ]),
    ]);
    await click();
    expect(byId("a").value).toHaveLength(60_000);
    expect(errors().join()).toContain("longer than 100000 characters");
    expect(errors().join()).toContain("more than 100000 parts");
    await sent[0].answer(Array(5001).fill("a"));
    expect(
      errors().filter((e) => e.includes("more than 5000 items"))
    ).toHaveLength(2);
    expect(byId("s").options.length).toBeLessThan(5);
    unregisterField("own");
  });

  it("counts the texts of one action together, and stops in the middle", async () => {
    let read = 0;
    const list = Array.from({ length: 1000 }, () => "x".repeat(1000));
    const counted = new Proxy(list, {
      get: (target, key) => {
        if (typeof key === "string" && /^\d+$/.test(key)) read++;
        return Reflect.get(target, key);
      },
    });
    await eventForm([
      text("a", { _defaultValue: "x".repeat(60_000) }),
      {
        fieldId: "l",
        type: "multiSelect",
        options: ["a"],
        visibility: false,
        _defaultValue: counted,
      },
      button({
        request: {
          method: "POST",
          endpoint: "/api/a",
          body: ["-{{a}}", "-{{a}}"],
        },
      }),
      button({ message: "{{l}}!" }, { fieldId: "go2", text: "Go2" }),
      button(
        { request: { endpoint: "/api/{{a}}/{{a}}" } },
        { fieldId: "go3", text: "Go3" }
      ),
      button(
        {
          request: {
            method: "POST",
            endpoint: "/api/file",
            body: { a: "{{a}}", b: "{{a}}" },
          },
        },
        { fieldId: "go4", text: "Go4" }
      ),
    ]);
    await click();
    await click("go3");
    expect(sent).toHaveLength(0);
    read = 0;
    await click("go2");
    expect(read).toBeLessThan(400);
    expect(
      errors().filter((e) => e.includes("longer than 100000"))
    ).toHaveLength(2);
    // Values on their own can be files.
    await click("go4");
    expect(sent).toHaveLength(1);
  });

  it("doesn't fire the change event of the field", async () => {
    const onCustomChange = vi.fn();
    await eventForm([
      text("a", { events: { onCustomChange } }),
      button({ set: { a: "x" } }),
    ]);
    await click();
    expect(byId("a").value).toBe("x");
    expect(onCustomChange).not.toHaveBeenCalled();
  });

  it("explains a placeholder without a field", async () => {
    await eventForm([text("a"), button({ message: "{{nope}}{{a}}" })]);
    await click();
    expect(errors()).toHaveLength(1);
    expect(errors()[0]).toContain('There is no field for "{{nope}}"');
  });

  it("leaves options alone that the field loads itself", async () => {
    await eventForm([
      {
        fieldId: "s",
        type: "select",
        label: "s",
        dynamicOptions: { endpoint: "/x" },
      },
      button({ setOptions: { s: ["b"] } }),
    ]);
    await click();
    expect(errors().join()).toContain(
      "its own dynamicOptions would replace them"
    );
  });
});

describe("message", () => {
  it("goes away with a new value, and doesn't stop a submit", async () => {
    const { submit } = await eventForm([
      text("a", {
        events: { onCustomBlur: { message: "Known", tone: "error" } },
      }),
    ]);
    fireEvent.focus(byId("a"));
    fireEvent.blur(byId("a"));
    await settle();
    expect(statusOf("a")).toHaveTextContent("Known");
    expect(byId("a").getAttribute("aria-describedby")).toContain("a-status");
    expect((await submit()).isValid).toBe(true);
    type("a", "x");
    expect(statusOf("a")).toBeEmptyDOMElement();
  });

  it("stands beside the state of dynamicOptions", async () => {
    await eventForm([
      {
        fieldId: "s",
        type: "select",
        label: "s",
        dynamicOptions: { endpoint: "/opts", fetchOnInit: true },
        events: { onCustomBlur: { message: "Hi" } },
      },
    ]);
    fireEvent.blur(byId("s"));
    await settle();
    expect(document.getElementById("s-message")).toHaveTextContent("Hi");
    expect(document.querySelectorAll("#s-status")).toHaveLength(1);
  });
});

describe("an app around it", () => {
  it("with a customProvider that takes over setValue and values", async () => {
    const calls: any[] = [];
    const Inner = ({ children }: any) => {
      const form = React.useContext(FormContext)!;
      const value = {
        ...form,
        setValue: (id: string, v: any) => {
          calls.push([id, v]);
          form.setValue(id, v);
        },
      };
      return (
        <FormContext.Provider value={value}>{children}</FormContext.Provider>
      );
    };
    const customProvider = ({ children, ...props }: any) => (
      <FormProvider {...props}>
        <Inner>{children}</Inner>
      </FormProvider>
    );
    await eventForm(
      [
        text("a"),
        text("b"),
        button([
          { set: { a: "1" } },
          {
            request: {
              method: "POST",
              endpoint: "/api/{{a}}",
              body: { b: "{{b}}" },
            },
            onSuccess: { set: { b: "{{$response.b}}" }, message: "ok" },
          },
        ]),
      ],
      { props: { customProvider } }
    );
    await click();
    expect(sent[0].url).toBe(url("/api/1"));
    await sent[0].answer({ b: "2" });
    expect(calls).toEqual([
      ["a", "1"],
      ["b", "2"],
    ]);
    expect(byId("b").value).toBe("2");
    expect(statusOf()).toHaveTextContent("ok");
  });

  it("with a provider of its own, which nothing can be sent with", async () => {
    const value: any = {
      values: {},
      errors: {},
      touched: {},
      blurred: {},
      dynamicOptions: {},
      formSchema: schema([]),
      setValue: vi.fn(),
      setTouched: vi.fn(),
      setBlurred: vi.fn(),
      validateField: vi.fn(),
      shouldShowField: () => true,
      getFieldSchema: () => null,
    };
    await eventForm([button(get())], {
      props: {
        customProvider: ({ children }: any) => (
          <FormContext.Provider value={value}>{children}</FormContext.Provider>
        ),
      },
    });
    await click();
    expect(sent).toHaveLength(0);
    expect(errors().join()).toContain("need the FormProvider");
  });

  it("props below another provider are reported", async () => {
    render(
      <FormProvider formSchema={schema([])}>
        <DynamicForm formData={schema([])} onRequest={() => false} />
      </FormProvider>
    );
    expect(errors().join()).toContain("only works on the outermost");
  });

  it("registered fields get functions", async () => {
    registerField("own", (props: any) => {
      const { eventHandlers } = useField(props);
      return (
        <input
          id={props.fieldId}
          onBlur={eventHandlers.htmlHandlers.onBlur as any}
        />
      );
    });
    await eventForm([
      {
        fieldId: "o",
        type: "own",
        events: {
          onCustomBlur: { set: { o: { any: ["data"] } }, message: "ok" },
        },
      },
    ]);
    fireEvent.blur(byId("o"));
    await settle();
    expect(errors()).toEqual([]);
    unregisterField("own");
  });

  it("sets a field of a later step", async () => {
    render(
      <DynamicForm
        formData={schema([
          {
            fieldId: "steps",
            type: "multiStep",
            fields: [
              {
                fieldId: "s1",
                type: "group",
                fields: [text("a"), button({ set: { b: "from 1" } })],
              },
              { fieldId: "s2", type: "group", fields: [text("b")] },
            ],
          },
        ])}
      />
    );
    await screen.findByText("Go");
    await settle();
    await click();
    await act(async () => void fireEvent.click(screen.getByText("Next")));
    await settle();
    expect(byId("b").value).toBe("from 1");
  });

  it("starts from a gridview, beside the text about its items", async () => {
    await eventForm([
      {
        fieldId: "grid",
        type: "gridview",
        label: "grid",
        dynamicOptions: { endpoint: "/items" },
        events: {
          onCustomChange: {
            request: { endpoint: "/api/items/{{grid}}" },
            onSuccess: { message: "{{$response.stock}} left" },
          },
        },
      },
    ]);
    await sent[0].answer([{ value: "p1", label: "Pen" }]);
    await settle();
    await act(async () => void fireEvent.click(screen.getByText("Pen")));
    await settle();
    expect(sent[1].url).toBe(url("/api/items/p1"));
    await sent[1].answer({ stock: 4 });
    expect(document.getElementById("grid-message")).toHaveTextContent("4 left");
    expect(document.querySelectorAll("#grid-status")).toHaveLength(1);
  });
});

describe("events that are functions", () => {
  it("get what they always got, beside one with actions", async () => {
    const order: string[] = [];
    const onCustomFocus = vi.fn(() => void order.push("focus"));
    const onCustomChange = vi.fn(() => void order.push("change"));
    await eventForm([
      text("a", {
        events: {
          onCustomFocus,
          onCustomChange,
          onCustomBlur: { message: "x" },
        },
      }),
    ]);
    fireEvent.focus(byId("a"));
    type("a", "1");
    // At once, not after something was loaded.
    expect(order).toEqual(["focus", "change"]);
    expect(onCustomChange.mock.calls[0]).toHaveLength(6);
    expect((onCustomChange.mock.calls[0] as any)[1]).toBe("a");
    expect((onCustomChange.mock.calls[0] as any)[2]).toEqual({ a: "1" });
    expect(onCustomFocus.mock.calls[0]).toHaveLength(5);
  });
});
