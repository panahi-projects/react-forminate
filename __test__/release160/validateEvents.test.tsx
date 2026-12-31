import { cleanup, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSchema, validateSchema } from "@/index";
import { byId, renderForm, text } from "../hotfix111/helpers";
import { button } from "./eventHelpers";

const base = [
  text("a"),
  { fieldId: "pw", type: "password" },
  { fieldId: "s", type: "select", options: ["x"] },
  { fieldId: "d", type: "select", dynamicOptions: { endpoint: "/x" } },
];
const issuesOf = (actions: any, options?: any, rest?: any) =>
  validateSchema(
    { formId: "f", fields: [...base, button(actions)], ...rest },
    options
  ).map(
    ({ severity, path }) =>
      `${severity} ${path.replace("fields[4].events.onCustomClick", "it")}`
  );
const messagesOf = (actions: any, options?: any, rest?: any) =>
  validateSchema(
    { formId: "f", fields: [...base, button(actions)], ...rest },
    options
  )
    .map(({ message }) => message)
    .join("\n");
const ask = (request: any = {}, rest: any = {}) => ({
  request: { endpoint: "/api/a", ...request },
  ...rest,
});

describe("validateSchema: actions of events", () => {
  it.each<[any, any?, any?]>([
    [() => {}],
    [null],
    [
      [
        ask(
          {
            method: "post",
            endpoint: "/api/{{a}}?b={{ a }}",
            body: { a: "{{a}}", n: 1, l: [null, "{{a}}, {{s}}"] },
            query: { q: "{{a}}" },
            headers: { "Accept-Language": "fa" },
            delay: 300,
            timeout: 5000,
            loadingText: "Wait",
          },
          {
            onSuccess: {
              if: {
                and: [
                  {
                    dependsOn: "$response.ok",
                    condition: "equals",
                    value: true,
                  },
                  { not: { dependsOn: "a", condition: "equals", value: 1 } },
                ],
              },
              then: [
                { set: { a: "{{$response.a}}" } },
                { setOptions: { s: "{{$response.list}}" } },
                { run: () => null },
              ],
              else: { message: "{{$status}}", tone: "error" },
            },
            onError: { message: "{{$response.why}}" },
          }
        ),
      ],
    ],
    [ask({ endpoint: "https://api.test/a" })],
    [ask(), { allowedEndpoints: ["/api/"] }],
    [
      ask({ endpoint: "b" }),
      { allowedEndpoints: ["/v1/"] },
      { baseUrl: "/v1" },
    ],
    [
      ask({ endpoint: "https://api.test/v1/{{a}}" }),
      { allowedEndpoints: ["https://api.test/v1/"] },
    ],
  ])("finds nothing wrong with %j", (actions, options, rest) => {
    expect(
      issuesOf(actions, options, rest).filter((i) => i.includes("it"))
    ).toEqual([]);
  });

  it.each<[string, any, string[], any?]>([
    ["a text", "alert(1)", ["error it"]],
    ["no object", [5], ["error it[0]"]],
    ["an unknown action", { sett: {} }, ["error it.sett"]],
    ["onSuccess alone", { onSuccess: {} }, ["error it.onSuccess"]],
    ["else alone", { else: {} }, ["error it.else"]],
    ["an unknown target", { set: { x: 1 } }, ["error it.set.x"]],
    ["a set that is no object", { set: [1] }, ["error it.set"]],
    ["an unknown source", { set: { a: "{{x}}" } }, ["error it.set.a"]],
    ["options of a text", { setOptions: { a: [] } }, ["error it.setOptions.a"]],
    ["loaded options", { setOptions: { d: [] } }, ["error it.setOptions.d"]],
    ["no text", { message: { a: 1 } }, ["error it.message"]],
    ["another tone", { message: "a", tone: "x" }, ["warning it.tone"]],
    ["a run without function", { run: "x" }, ["error it.run"]],
    ["half a condition", { if: { dependsOn: "a" } }, ["error it.if"]],
    [
      "an unknown field in a condition",
      { if: { dependsOn: "x", condition: "equals", value: 1 } },
      ["error it.if.dependsOn"],
    ],
    [
      "an answer that is not there yet",
      {
        if: { dependsOn: "$status", condition: "equals", value: 1 },
        then: { message: "{{$response.a}}" },
      },
      ["error it.if.dependsOn", "error it.then.message"],
    ],
    ["no request", { request: 5 }, ["error it.request"]],
    ["no endpoint", { request: {} }, ["error it.request.endpoint"]],
    ["a typo", ask({ methd: "GET" }), ["warning it.request.methd"]],
    ["a method", ask({ method: "HEAD" }), ["error it.request.method"]],
    ["a body in GET", ask({ body: 1 }), ["error it.request.body"]],
    ["a query", ask({ query: "a=1" }), ["error it.request.query"]],
    [
      "headers",
      ask({ headers: { Cookie: "a", Accept: "{{a}}" } }),
      ["error it.request.headers.Cookie", "error it.request.headers.Accept"],
    ],
    [
      "times",
      ask({ delay: "5", timeout: 60_000 }),
      ["warning it.request.delay", "warning it.request.timeout"],
    ],
    [
      "passwords",
      ask({
        method: "POST",
        endpoint: "/api/{{pw}}",
        query: { q: "{{pw}}" },
        body: [{ x: "{{ pw }}" }],
      }),
      [
        "error it.request.endpoint",
        "error it.request.body[0].x",
        "error it.request.query.q",
      ],
    ],
    [
      "a placeholder that is open",
      ask({ method: "POST", body: "{{a} b" }),
      ["warning it.request.body"],
    ],
    [
      "a function in a body",
      ask({ method: "POST", body: { a: () => 1 } }),
      ["error it.request.body.a"],
    ],
    [
      "a scheme",
      ask({ endpoint: "javascript:alert(1)" }),
      ["error it.request.endpoint"],
    ],
    [
      "userinfo",
      ask({ endpoint: "https://a:b@api.test/" }),
      ["error it.request.endpoint"],
    ],
    ["dots", ask({ endpoint: "/api/%2e%2e/b" }), ["error it.request.endpoint"]],
    [
      "a site from a value",
      ask({ endpoint: "https://{{a}}.test/" }),
      ["error it.request.endpoint"],
    ],
    [
      "an address that is not listed",
      ask({ endpoint: "/other/{{a}}" }),
      ["error it.request.endpoint"],
      { allowedEndpoints: ["/api/"] },
    ],
    [
      "an empty list",
      ask(),
      ["error it.request.endpoint"],
      { allowedEndpoints: [] },
    ],
  ])("reports %s", (_, actions, expected, options) => {
    expect(issuesOf(actions, options).filter((i) => i.includes("it"))).toEqual(
      expected
    );
  });

  it("says what to do", () => {
    expect(messagesOf({ mesage: "x" })).toContain('Did you mean "message"?');
    expect(
      messagesOf(ask({ endpoint: "/other/{{a}}" }), { allowedEndpoints: [] })
    ).toContain('add "/other/"');
  });

  it("ends with actions that contain themselves, or are very deep", () => {
    const loop: any = ask({ endpoint: "" });
    loop.onError = [loop];
    loop.request.body = loop;
    expect(issuesOf(loop).length).toBeGreaterThan(0);
    let deep: any = { sett: 1 };
    for (let i = 0; i < 20_000; i++) deep = { ...ask(), onSuccess: deep };
    expect(issuesOf(deep)).toHaveLength(1);
  });

  it("checks what parseSchema gave back, and stored functions", () => {
    const actions = ask({}, { onSuccess: { run: { $fn: "() => fetch()" } } });
    expect(issuesOf(actions, { parseSchema })).toEqual([
      "error it.onSuccess.run.$fn",
    ]);
    expect(issuesOf({ run: { $host: "x" } }, { hostNames: ["y"] })).toEqual([
      "error it.run.$host",
    ]);
  });
});

describe("validateSchema: events that never happen", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });
  const dom: Record<string, (node: Element) => void> = {
    onCustomBlur: fireEvent.blur,
    onCustomClick: fireEvent.click,
    onCustomContextMenu: fireEvent.contextMenu,
    onCustomFocus: fireEvent.focus,
    onCustomKeyDown: (node) => fireEvent.keyDown(node, { key: "a" }),
    onCustomKeyUp: (node) => fireEvent.keyUp(node, { key: "a" }),
    onCustomMouseDown: fireEvent.mouseDown,
    onCustomMouseEnter: fireEvent.mouseEnter,
    onCustomMouseLeave: fireEvent.mouseLeave,
  };

  it.each([
    "text",
    "email",
    "password",
    "number",
    "date",
    "textarea",
    "select",
    "multiSelect",
    "radio",
    "checkbox",
    "file",
    "button",
    "gridview",
    "group",
    "content",
    "spacer",
  ])("knows those of %s", async (type) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response('[{"value":"x","label":"x"}]'))
    );
    const fired = new Set<string>();
    const field = {
      fieldId: "it",
      type,
      label: "it",
      text: "it",
      content: "it",
      options: ["x", "y"],
      ...(type === "gridview" && { dynamicOptions: { endpoint: "/x" } }),
      ...(type === "group" && { fields: [] }),
      events: Object.fromEntries(
        Object.keys(dom).map((name) => [name, () => void fired.add(name)])
      ),
    };
    const { container } = await renderForm([field]);
    await vi.waitFor(() =>
      expect(container.querySelector("form")).toBeTruthy()
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
    const root =
      byId("it")?.closest("[data-field]") ??
      container.querySelector("[data-field]") ??
      container;
    for (const fire of Object.values(dom))
      for (const node of [root, ...root.querySelectorAll("*")]) fire(node);
    const silent = validateSchema({ formId: "f", fields: [field] })
      .filter(({ path }) => path.includes(".events."))
      .map(({ path }) => path.split(".").at(-1)!);
    expect(silent.sort()).toEqual(
      Object.keys(dom)
        .filter((name) => !fired.has(name))
        .sort()
    );
  });

  it("names the event that was meant", () => {
    const issues = validateSchema(
      {
        formId: "f",
        fields: [
          text("a", {
            events: {
              onChange: () => {},
              onCustomBlurr: () => {},
              onCustomUpload: () => {},
            },
          }),
          { fieldId: "x", type: "mine", events: { onWhatever: () => {} } },
        ],
      },
      { customTypes: ["mine"] }
    );
    expect(issues.map(({ message }) => message)).toEqual([
      'There is no event "onChange". Did you mean "onCustomChange"?',
      'There is no event "onCustomBlurr". Did you mean "onCustomBlur"?',
      'A "text" field never has this event.',
    ]);
  });
});
