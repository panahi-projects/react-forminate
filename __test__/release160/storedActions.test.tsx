import { cleanup } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { parseSchema, stringifySchema } from "@/index";
import { byId, schema, text } from "../hotfix111/helpers";
import {
  button,
  click,
  eventForm,
  Sent,
  server,
  statusOf,
} from "./eventHelpers";

let sent: Sent[];
let error: ReturnType<typeof vi.spyOn>;
const errors = () =>
  error.mock.calls.map((call: any[]) => call.map(String).join(" ")).join("\n");
// On a busy machine, the first event would wait longer for it than `settle`.
beforeAll(async () => void (await import("@/eventActions")));
beforeEach(() => {
  sent = server();
  error = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const stored = (fields: any[], options?: any) =>
  parseSchema(JSON.stringify(schema(fields)), options).fields as any[];

describe("run in a stored schema", () => {
  it("computes the next actions, at every depth", async () => {
    await eventForm(
      stored([
        text("a", { _defaultValue: "0" }),
        button({
          request: { endpoint: "/api/a" },
          onSuccess: [
            {
              if: { dependsOn: "$status", condition: "equals", value: 200 },
              then: {
                run: {
                  $fn: "({ response, values, status, signal }, args) => ({ set: { a: `${response.n * args.by}/${status}/${typeof signal}` }, message: Object.keys(values).join() })",
                  args: { by: 2 },
                },
              },
            },
          ],
        }),
      ])
    );
    await click();
    await sent[0].answer({ n: 21 });
    expect(byId("a").value).toBe("42/200/undefined");
    expect(statusOf()).toHaveTextContent("a");
    expect(errors()).toBe("");
  });

  it("uses a function of the app by its name", async () => {
    const next = vi.fn((_context: any, args: any) => ({ message: args.text }));
    await eventForm(
      stored([button({ run: { $host: "next", args: { text: "hi" } } })], {
        host: { next },
      })
    );
    await click();
    expect(statusOf()).toHaveTextContent("hi");
  });

  it("fails at the password, and leaves it out of a copy", async () => {
    const pw = {
      fieldId: "pw",
      type: "password",
      label: "pw",
      _defaultValue: "s3cret",
    };
    await eventForm(
      stored([
        pw,
        button({
          run: { $fn: "({ values }) => ({ message: values['p' + 'w'] })" },
        }),
        button(
          {
            run: {
              $fn: "({ values }) => ({ message: 'x' + Object.entries(values).join() })",
            },
          },
          { fieldId: "copy", text: "Copy" }
        ),
      ])
    );
    await click();
    expect(statusOf()).toBeEmptyDOMElement();
    expect(errors()).toContain('it can\'t read the password "pw"');
    await click("copy");
    expect(statusOf("copy").textContent).toMatch(/^x/);
    expect(document.body.textContent).not.toContain("s3cret");
  });

  it("is refused if it names a password", async () => {
    const run = { $fn: "({ values }) => ({ message: values.pw })" };
    const fields = [{ fieldId: "pw", type: "password" }, button({ run })];
    const onProblem = vi.fn();
    parseSchema(schema(fields), { onProblem });
    expect(onProblem.mock.calls).toEqual([
      [
        "fields[1].events.onCustomClick.run.$fn",
        expect.stringContaining('reads the password "pw"'),
      ],
    ]);
    expect(() => stringifySchema(schema(fields))).toThrow("the password");
  });

  it("is stopped, runs once, and waits if others used up the steps", async () => {
    const slow = `() => { let i = 0; while (i < 9000) i++; return { message: "done" }; }`;
    const buttons = Array.from({ length: 150 }, (_, i) =>
      button({ run: { $fn: slow } }, { fieldId: `b${i}`, text: `b${i}` })
    );
    const { fields } = parseSchema(
      schema([
        ...buttons,
        button({ run: { $fn: "() => { for (;;) {} }" } }, { fieldId: "x" }),
        button(
          {
            run: {
              $fn: "() => { const l = []; for (;;) l.push('a'.repeat(1e5)); }",
            },
          },
          { fieldId: "y" }
        ),
      ])
    ) as any;
    const run = (field: any) =>
      field.events.onCustomClick.run({ fieldId: "x", values: {} });
    // All at once.
    const all = fields.slice(0, 150).map(run);
    expect(all.some((result: any) => result instanceof Promise)).toBe(true);
    for (const result of all) expect(await result).toEqual({ message: "done" });
    for (const field of fields.slice(150))
      await expect((async () => run(field))()).rejects.toThrow("too long");
  });

  it("is refused for what can't be used, with its path", async () => {
    const onProblem = vi.fn();
    const events = {
      onCustomClick: [
        { message: "still" },
        { run: { $fn: "() => fetch('/x')" } },
      ],
      onCustomBlur: { onError: { else: [{ run: { $host: "nothing" } }] } },
      onCustomFocus: { $fn: "() => 1" },
    };
    await eventForm(stored([{ ...button(null), events }], { onProblem }));
    expect(onProblem.mock.calls.map(([path]) => path).sort()).toEqual([
      "fields[0].events.onCustomBlur.onError.else[0].run.$host",
      "fields[0].events.onCustomClick[1].run.$fn",
      "fields[0].events.onCustomFocus",
    ]);
    await click();
    expect(statusOf()).toHaveTextContent("still");
    expect(errors()).toContain("can't be used");
  });

  it("without parseSchema is explained", async () => {
    await eventForm([button({ run: { $fn: "() => 1" } })]);
    await click();
    expect(errors()).toContain("went through parseSchema");
  });

  it("goes through stringifySchema and back", async () => {
    const host = { next: () => ({ message: "host" }) };
    const actions = {
      request: {
        method: "POST",
        endpoint: "/api/{{a}}",
        body: { a: "{{a}}" },
        delay: 1,
      },
      onSuccess: [
        { run: ({ response }: any) => ({ set: { a: response.x } }) },
        { run: host.next },
      ],
      onError: { message: "{{$status}}", tone: "error" as const },
    };
    const source = schema([text("a"), button(actions)]);
    const json = stringifySchema(source, { host });
    const [, go] = JSON.parse(json).fields;
    expect(go.events.onCustomClick.onSuccess[0].run.$fn).toContain(
      "response.x"
    );
    expect(go.events.onCustomClick.onSuccess[1].run).toEqual({ $host: "next" });
    expect(go.events.onCustomClick.request).toEqual(actions.request);
    const back = parseSchema(json, { host });
    expect(stringifySchema(back, { host })).toBe(json);
    await eventForm(back.fields as any[]);
    await click();
    await sent[0].answer({ x: "new" });
    expect(byId("a").value).toBe("new");
    expect(statusOf()).toHaveTextContent("host");
  });

  it("ends with actions that contain themselves", () => {
    const loop: any = { run: () => null };
    loop.onSuccess = [loop];
    const { fields } = parseSchema(schema([button(loop)]));
    expect((fields[0] as any).events.onCustomClick.run()).toBeNull();
  });
});
