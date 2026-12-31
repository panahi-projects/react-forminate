import { act, fireEvent } from "@testing-library/react";
import { execFileSync } from "node:child_process";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { validateForm } from "@/helpers";
import { ruleKinds } from "@/helpers/validation/validationStrategies";
import {
  parseSchema,
  stringifySchema,
  validateSchema,
  validationEngine,
} from "@/index";
import { byId, renderForm, schema, text } from "../hotfix111/helpers";
import { evaluate } from "./evaluate";

// Honest mistakes with stored functions: each has to be told, and none may let
// a value pass that a rule should have stopped.

const $fn = (source: string, rest: any = {}) => ({ $fn: source, ...rest });
const password = { fieldId: "pw", type: "password" };

let warn: ReturnType<typeof vi.spyOn>;
const warnings = () => warn.mock.calls.map(([message]: any) => String(message));
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("RegExp, which bundlers make of newer patterns", () => {
  it.each([
    ["v => new RegExp('^\\\\p{L}+$', 'u').test(v)", "Zoë", "Zoë1"],
    ['v => new RegExp("^\\\\p{L}+$","u").test(v)', "Zoë", "Zoë1"],
    ["v => RegExp(`^a/b$`, `i`).test(v)", "A/B", "ab"],
    ["(v) => new RegExp('^\\\\d+$',).test(v)", "12", "x"],
  ])("%s", (source, good, bad) => {
    expect([evaluate(source, good), evaluate(source, bad)]).toEqual([
      true,
      false,
    ]);
  });

  it("what esbuild makes of a schema for older browsers can be stored", () => {
    // The targets of a default build with Vite 6.
    const code = execFileSync(
      "node_modules/.bin/esbuild",
      ["--minify", "--target=es2020,edge88,firefox78,chrome87,safari14"],
      {
        input: "globalThis.rule = { custom: (v) => /^\\p{L}+$/u.test(v) }",
        encoding: "utf8",
      }
    );
    expect(code).toContain("new RegExp");
    // Indirect, as in a file of its own.
    const rule = (0, eval)(code);
    const stored = stringifySchema(schema([text("a", { validation: [rule] })]));
    const { custom } = (parseSchema(stored) as any).fields[0].validation[0];
    expect([custom("Zoë"), custom("Zoë1")]).toEqual([true, false]);
  });

  it.each([
    "(v) => new RegExp(v).test('a')",
    "(v) => new RegExp('a' + v).test('a')",
    "(v) => new RegExp(`${v}`).test('a')",
    "(v) => RegExp('a', v)",
    "() => new RegExp()",
    "() => new RegExp",
    "() => RegExp('a', 'g', 'b')",
    "() => new RegExp(/a/)",
  ])("only with texts that are written out: %s", (source) => {
    expect(() => evaluate(source, "a")).toThrow("that is written out");
  });

  it("is checked and stopped like any other pattern", () => {
    expect(() => evaluate("() => new RegExp('(?<=a)b')")).toThrow();
    expect(() => evaluate("() => new RegExp('a', 'z')")).toThrow();
    expect(() => evaluate("() => RegExp")).toThrow("outside of it");
    expect(() =>
      evaluate("(v) => new RegExp('(a+)+$').test(v)", `${"a".repeat(40)}b`)
    ).toThrow("too long");
  });
});

describe("a function that reads a password", () => {
  const READ: [string, any][] = [
    ["equalTo", { validation: [{ equalTo: "(values) => values.pw" }] }],
    ["equalTo", { validation: [{ equalTo: "values=>values?.['pw']" }] }],
    ["equalTo", { validation: [{ equalTo: "function (e) { return e.pw }" }] }],
    ["equalTo", { validation: [{ equalTo: "({ a, pw: b }) => b" }] }],
    ["notEqualTo", { validation: [{ notEqualTo: "({ pw }) => pw" }] }],
    [
      "custom",
      { validation: [{ custom: "(v, o) => v === o.pw", dependsOn: ["pw"] }] },
    ],
    [
      "custom",
      { validation: [{ custom: "(v, { pw }) => v === pw", dependsOn: "pw" }] },
    ],
    ["label", { label: "({ values }) => values.pw" }],
    ["label", { label: "({values:e})=>`${e.pw}`" }],
    ["label", { label: "({ values: { pw } }) => pw" }],
    ["label", { label: "(c) => c.values.pw" }],
    ["label", { label: "(c) => { const { pw } = c.values; return pw; }" }],
  ];
  const withMarkers = (value: any): any =>
    typeof value === "string" && /=>|function/.test(value)
      ? $fn(value)
      : Array.isArray(value)
        ? value.map(withMarkers)
        : value && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value).map(([key, part]) => [
                key,
                withMarkers(part),
              ])
            )
          : value;

  it.each(READ)("%s of %j is told", (kind, props) => {
    const stored = schema([password, text("a", withMarkers(props))]);
    expect(() => stringifySchema(stored)).toThrow('reads the password "pw"');
    const [issue] = validateSchema(stored, { parseSchema }).filter(
      ({ message }) => message.includes('the password "pw"')
    );
    expect(issue.severity).toBe("error");
    expect(issue.path).toContain(kind);
    if (kind !== "label")
      expect(issue.message).toContain('{ equalTo: "{{pw}}" }');
  });

  it("the way that the message names works", async () => {
    const form: any = parseSchema(
      stringifySchema(
        schema([
          password,
          text("again", { validation: [{ equalTo: "{{pw}}" }] }),
        ])
      )
    );
    const check = (again: string) =>
      validateForm(form, { pw: "x1", again }, () => {}, undefined, true);
    expect([await check("x1"), await check("x2")]).toEqual([true, false]);
  });

  it.each([
    { validation: [{ equalTo: "(values) => values.b" }] },
    { validation: [{ custom: "(pw) => pw.length > 2" }] },
    { validation: [{ custom: "(v) => v.pw === 1" }] },
    { validation: [{ custom: "(v, o) => o.b.pw", dependsOn: ["b"] }] },
    { label: "({ values }) => ({ pw: values.b }).pw" },
    { label: "({ values }) => { const pw = 'pw'; return pw + values.b; }" },
    { label: "({ values: { pw: { x } = {}, ...rest } = {} }) => 'pw'", ok: 1 },
  ])("others are not: %j", ({ ok, ...props }: any) => {
    const stored = schema([password, text("a", withMarkers(props))]);
    const store = () => stringifySchema(stored);
    if (ok) expect(store).toThrow("password");
    else expect(store).not.toThrow();
  });

  it("a password field can check itself", () => {
    const stored = schema([
      { ...password, validation: [{ custom: $fn("(pw) => pw.length > 7") }] },
    ]);
    expect(() => stringifySchema(stored)).not.toThrow();
  });
});

describe("a marker where nothing replaced it", () => {
  const VALUES = ["abc", 5, "", [1], "a@b.cd", "https://a.b"];
  const kinds = [...Object.keys(ruleKinds), "integer", "multipleOf", "when"];

  it.each([...kinds, "dependsOn", "type", "message"])(
    "lets nothing pass as the %s of a rule",
    async (kind) => {
      for (const marker of [$fn("() => true"), { $host: "x" }])
        for (const value of VALUES) {
          const { isValid, message } = await validationEngine.validate(
            value,
            [{ [kind]: marker } as any],
            {}
          );
          expect([value, isValid]).toEqual([value, false]);
          expect(typeof message).toBe("string");
        }
    }
  );

  it("lets nothing pass as a rule, and warns", async () => {
    const result = await validationEngine.validate("a", [
      $fn("() => 1") as any,
    ]);
    expect(result.isValid).toBe(false);
  });

  it("is reported by parseSchema too", () => {
    const onProblem = vi.fn();
    parseSchema(
      schema([
        text("a", {
          validation: [{ pattern: $fn("() => /a/") }],
          meta: $fn("x"),
        }),
      ]),
      { onProblem }
    );
    expect(onProblem.mock.calls).toEqual([
      ["fields[0].validation[0].pattern", expect.any(String)],
    ]);
  });

  it.each([
    "visibility",
    "label",
    "content",
    "icon",
    "onClick",
    "errorComponent",
  ])("%s of a field: warns once and breaks nothing", async (prop) => {
    const id = `with-${prop}`;
    const holders = [$fn("() => false"), { fn: $fn("() => false") }];
    for (const holder of holders) {
      const { submit, unmount } = await renderForm([
        {
          ...text(id, { [prop]: holder }),
          type: prop === "content" ? "content" : "text",
        },
        text("b", { validation: [{ minLength: 9 }], _defaultValue: "x" }),
      ]);
      const field = byId(id);
      if (field) act(() => void fireEvent.click(field));
      expect((await submit()).isValid).toBe(false);
      unmount();
    }
    const told = warnings().filter((message) => message.includes(id));
    expect(told).toHaveLength(1);
    expect(told[0]).toContain("needs parseSchema");
  });

  it("keeps a field on screen, so that its rules count", async () => {
    const { submit } = await renderForm([
      text("a", {
        visibility: { fn: $fn("() => true"), dependsOn: "b" },
        required: true,
      }),
    ]);
    expect(byId("a")).not.toBeNull();
    expect((await submit()).isValid).toBe(false);
  });

  it("disables the submit button, and says why", async () => {
    await renderForm([text("a")], {
      options: { submit: { disabled: $fn("() => false") } },
    });
    expect(warnings().join()).toContain('"submit.disabled"');
  });

  it("is left alone in data", async () => {
    await renderForm([
      text("data", { meta: $fn("x"), params: { $host: "y" } }),
    ]);
    expect(warnings().join()).not.toContain('"data"');
  });
});

it("validateSchema says that it takes no JSON", () => {
  expect(validateSchema(JSON.stringify(schema([])))).toEqual([
    {
      severity: "error",
      path: "",
      message: expect.stringContaining("JSON.parse"),
    },
  ]);
});
