import { act, screen, waitFor } from "@testing-library/react";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseSchema,
  stringifySchema,
  validateSchema,
  validationEngine,
} from "@/index";
import { byId, renderForm, schema, text, type } from "../hotfix111/helpers";

const parsed = (fields: any[], options?: any, rest?: any) =>
  parseSchema(JSON.stringify(schema(fields, rest)), options) as any;
const rule = (custom: unknown, rest: any = {}) => ({ custom, ...rest });
const $fn = (source: string, rest: any = {}) => ({ $fn: source, ...rest });

let warn: ReturnType<typeof vi.spyOn>;
const warnings = () => warn.mock.calls.map(([message]: any) => String(message));
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("parseSchema", () => {
  it("takes JSON or an object, and leaves the object as it is", () => {
    const stored = schema([
      text("a", { validation: [rule($fn("(v) => v > 3"))] }),
    ]);
    const before = structuredClone(stored);
    for (const input of [stored, JSON.stringify(stored)]) {
      const { custom } = (parseSchema(input) as any).fields[0].validation[0];
      expect([custom(4), custom(3)]).toEqual([true, false]);
    }
    expect(stored).toEqual(before);
    expect(parseSchema(Object.freeze(stored))).not.toBe(stored);
  });

  it("throws only for a text that is no JSON", () => {
    expect(() => parseSchema("{ formId")).toThrow(SyntaxError);
    for (const input of ["null", "1", "[]", "{}", '{"fields":[null,1,{}]}'])
      expect(JSON.stringify(parseSchema(input))).toBe(input);
  });

  it("reports to the console, or to the app instead", () => {
    const broken = [
      text("told", { validation: [rule($fn("(told) => told >"))] }),
    ];
    const onProblem = vi.fn();
    parsed(broken, { onProblem });
    expect(onProblem.mock.calls).toEqual([
      ["fields[0].validation[0].custom.$fn", expect.any(String)],
    ]);
    expect(warnings()).toEqual([]);
    // Now with another message, as each is shown only once.
    parsed([text("a"), text("b"), ...broken]);
    expect(warnings().join()).toContain("fields[2].validation[0].custom.$fn");
  });

  it("leaves out __proto__ keys, at every level", () => {
    const got: any = parseSchema(
      '{"formId":"f","__proto__":{"x":1},"fields":[{"fieldId":"a","__proto__":{"custom":1},"meta":{"__proto__":{"y":1}}}]}'
    );
    expect([got.x, got.fields[0].custom, got.fields[0].meta.y]).toEqual(
      Array(3).fill(undefined)
    );
    expect(Object.getPrototypeOf(got.fields[0].meta)).toBe(Object.prototype);
  });

  it("fills in functions, only where they mean something", () => {
    const marker = $fn("() => 1");
    const { fields, options } = parsed(
      [
        {
          fieldId: "a",
          type: "select",
          label: { fn: marker, dependsOn: "b" },
          visibility: marker,
          validation: [
            {
              custom: marker,
              equalTo: marker,
              notEqualTo: marker,
              min: marker,
            },
          ],
          dynamicOptions: { endpoint: "/", transformResponse: marker },
          _defaultValue: marker,
          meta: { marker },
          extraProps: { onClick: marker },
          onClick: marker,
          options: [{ label: marker, value: marker }],
        },
        { fieldId: "g", type: "group", fields: [{ required: { fn: marker } }] },
      ],
      {},
      { options: { submit: { disabled: { fn: marker } } } }
    );
    const [a, g] = fields;
    for (const made of [
      a.label.fn,
      a.visibility,
      a.validation[0].custom,
      a.validation[0].equalTo,
      a.validation[0].notEqualTo,
      a.dynamicOptions.transformResponse,
      g.fields[0].required.fn,
      options.submit.disabled.fn,
    ])
      expect(made({ values: {} })).toBe(1);
    for (const left of [
      a._defaultValue,
      a.meta.marker,
      a.extraProps.onClick,
      a.validation[0].min,
      a.options[0].value,
    ])
      expect(left).toEqual(marker);
    // A stored function gets no events.
    expect(a.onClick).toBeUndefined();
    expect(warnings().join()).toContain(
      "fields[0].onClick: Only { $host } works here"
    );
  });

  it("takes from the app what is stored by its name", () => {
    const Icon = () => <b>icon</b>;
    const footer = <i>footer</i>;
    const isFree = vi.fn(() => true);
    const host = { Icon, footer, isFree };
    const { fields } = parsed(
      [
        {
          fieldId: "a",
          type: "text",
          icon: { $host: "Icon" },
          footer: { $host: "footer" },
          onChange: { $host: "isFree" },
          validation: [
            rule({ $host: "isFree" }),
            rule({ $host: "isFree", args: { max: 3 } }),
          ],
        },
      ],
      { host }
    );
    const [{ icon, onChange, validation, ...a }] = fields;
    expect([icon, a.footer, onChange]).toEqual([Icon, footer, isFree]);
    expect(validation[0].custom).toBe(isFree);
    validation[1].custom("x", { b: 1 });
    expect(isFree).toHaveBeenLastCalledWith("x", { max: 3 }, { b: 1 });
  });

  it("hands args in as the second argument", () => {
    const { fields } = parsed([
      text("a", {
        label: { fn: $fn("(c, a) => a.text", { args: { text: "Hi" } }) },
        validation: [
          rule(
            $fn("(v, { min }, values) => v >= min && values.b", {
              args: { min: 2 },
            })
          ),
        ],
      }),
    ]);
    expect(fields[0].label.fn({ values: {} })).toBe("Hi");
    const { custom } = fields[0].validation[0];
    expect([custom(2, { b: "b" }), custom(1, { b: "b" })]).toEqual([
      "b",
      false,
    ]);
  });

  it.each([
    ["toString", { $host: "toString" }],
    ["constructor", { $host: "constructor" }],
    ["__proto__", { $host: "__proto__" }],
    ["a name that isn't there", { $host: "nobody" }],
    ["no name", { $host: 1 }],
    ["broken text", $fn("(v) => v >")],
    ["no text", { $fn: 1 }],
    ["both", { $fn: "() => true", $host: "ok" }],
  ])("a rule fails, and says where: %s", async (_, custom) => {
    const stored = [text(`f${_.length}`, { validation: [rule(custom)] })];
    const { fields } = parsed(stored, { host: { ok: () => true } });
    expect(warnings().join()).toContain("fields[0].validation[0].custom");
    const result = await validationEngine
      .validate("x", fields[0].validation, {})
      .catch(() => ({ isValid: false }));
    expect(result.isValid).toBe(false);
  });
});

describe("in a form", () => {
  const submitWith = async (fields: any[], values: Record<string, string>) => {
    const { submit, unmount } = await renderForm(fields);
    for (const [id, value] of Object.entries(values)) type(id, value);
    const { isValid } = await submit();
    unmount();
    return isValid;
  };

  it.each<[string, string, boolean]>([
    ["passes", "(v) => v === 'x'", true],
    ["doesn't pass", "(v) => v === 'y'", false],
    ["fails", "(v) => v.a.b", false],
    ["takes too long", "() => { for (;;) {} }", false],
    ["can't be read", "(v) => {", false],
    ["uses the outside", "() => window.ok", false],
  ])("a rule that %s", async (_, source, isValid) => {
    const { fields } = parsed([text("a", { validation: [rule($fn(source))] })]);
    expect(await submitWith(fields, { a: "x" })).toBe(isValid);
  });

  it.each<[string, string, boolean]>([
    ["gives no rules", "() => []", true],
    ["gives a rule", "() => [{ minLength: 5 }]", false],
    ["gives a function", "() => [{ custom: (v) => v === 'y' }]", false],
    ["gives one that passes", "() => [{ custom: (v) => v === 'x' }]", true],
    ["gives one that fails", "() => [{ custom: (v) => v.a.b }]", false],
    ["fails", "({ values }) => values.a.b.c", false],
    ["takes too long", "() => { for (;;) {} }", false],
    ["can't be read", "() => [", false],
  ])("computed rules: %s", async (_, source, isValid) => {
    for (const validation of [
      { fn: $fn(source), dependsOn: "a" },
      $fn(source),
    ]) {
      const { fields } = parsed([text("a", { validation })]);
      const { submit, unmount } = await renderForm(fields);
      type("a", "x");
      expect((await submit()).isValid).toBe(isValid);
      unmount();
    }
  });

  it("other computed props fall back as they always do", async () => {
    const { fields } = parsed([
      text("a", {
        label: { fn: $fn("() => { for (;;) {} }"), dependsOn: "b" },
        visibility: { fn: $fn("(c) => c.x.y"), dependsOn: "b" },
      }),
    ]);
    await renderForm(fields);
    expect(byId("a")).toBeTruthy();
  });

  it("a schema that nobody parsed lets nothing pass", async () => {
    for (const marker of [$fn("() => true"), { $host: "ok" }])
      for (const validation of [
        [rule(marker)],
        [rule(marker, { dependsOn: "b" })],
        [{ equalTo: marker }],
        [{ notEqualTo: marker }],
        { fn: marker, dependsOn: "b" },
        marker,
      ]) {
        const { submit, unmount } = await renderForm([
          text("a", { validation }),
          text("b"),
        ]);
        type("a", "x");
        expect((await submit()).isValid, JSON.stringify(validation)).toBe(
          false
        );
        unmount();
      }
    expect(
      warnings().filter((message: string) => /parseSchema/.test(message))
    ).toHaveLength(1);
  });

  it("other objects in these places are ignored, as before", async () => {
    for (const validation of [
      [rule({ a: 1 })],
      [rule("text")],
      { fn: { a: 1 } },
      { a: 1 },
      "text",
    ])
      expect(await submitWith([text("a", { validation })], { a: "x" })).toBe(
        true
      );
  });

  it("shows what the app hands in", async () => {
    const { fields } = parsed(
      [
        text("a", { errorComponent: { $host: "Problem" }, required: true }),
        { fieldId: "c", type: "content", content: { $host: "note" } },
      ],
      {
        host: {
          Problem: ({ error }: any) => <b>Problem: {error}</b>,
          note: <i>a note</i>,
        },
      }
    );
    const { submit } = await renderForm(fields);
    expect(screen.getByText("a note").tagName).toBe("I");
    await submit();
    await waitFor(() => expect(screen.getByText(/^Problem/)).toBeTruthy());
  });
});

describe("stringifySchema", () => {
  const min = 3;
  const problemsOf = (fields: any[], options?: any, rest?: any) => {
    try {
      stringifySchema(schema(fields, rest), options);
    } catch (error) {
      return (error as Error).message;
    }
    return "none";
  };

  it("names each function that can't be stored, why, and what to do", () => {
    const message = problemsOf([
      text("a", {
        validation: [rule((v: number) => v > min), rule(async () => true)],
        onClick: () => {},
      }),
      { fieldId: "c", type: "content", content: <b>x</b> },
      {
        fieldId: "g",
        type: "group",
        fields: [text("b", { label: { fn: Math.max } })],
      },
    ]);
    for (const part of [
      /- fields\[0\]\.validation\[0\]\.custom: it uses "min", which is outside of it/,
      /- fields\[0\]\.validation\[1\]\.custom: "async" is not supported/,
      /- fields\[0\]\.onClick: a function can only be stored by its name/,
      /- fields\[1\]\.content: a React element/,
      /- fields\[2\]\.fields\[0\]\.label\.fn: /,
      /args: \{ min: 18 \}/,
      /"\$host": "name"/,
    ])
      expect(message).toMatch(part);
    expect(message.match(/^- /gm)).toHaveLength(5);
  });

  it("names what JSON would lose", () => {
    const loop: any = {};
    loop.loop = loop;
    const message = problemsOf([
      text("a", {
        _defaultValue: NaN,
        meta: { map: new Map(), fn: () => 1, big: BigInt(1), loop },
        options: [Symbol("s")],
      }),
    ]);
    for (const path of [
      "_defaultValue: NaN",
      "meta.map:",
      "meta.fn:",
      "meta.big:",
      "meta.loop.loop: it contains itself",
      "options[0]:",
    ])
      expect(message).toContain(`- fields[0].${path}`);
  });

  it("stores by name what the app hands in, and takes it back", () => {
    const onClick = () => {};
    const host = { onClick, note: <b>x</b>, isLong: (v: number) => v > min };
    const original = schema([
      text("a", { onClick, validation: [rule(host.isLong)] }),
      { fieldId: "c", type: "content", content: host.note },
    ]);
    const stored = stringifySchema(original, { host });
    expect(JSON.parse(stored).fields[0].onClick).toEqual({ $host: "onClick" });
    expect(parseSchema(stored, { host })).toEqual(original);
    expect(original.fields[0].onClick).toBe(onClick);
  });

  it("stores again what was parsed, with its args and broken parts", () => {
    const fields = [
      text("a", {
        validation: [
          rule($fn("(v, a) => v > a", { args: 3 })),
          rule({ $host: "isFree", args: [1] }),
        ],
      }),
    ];
    const host = { isFree: () => true };
    const stored = JSON.stringify(schema(fields));
    expect(stringifySchema(parseSchema(stored, { host }), { host })).toBe(
      stored
    );
    // Without the app's part, its name is still kept.
    expect(stringifySchema(parseSchema(stored))).toBe(stored);
    expect(stringifySchema(JSON.parse(stored))).toBe(stored);
  });

  it("stores patterns as text, or says that the flags get lost", () => {
    const stored = stringifySchema(
      schema([text("a", { validation: [{ pattern: /^\d+$/ }] })])
    );
    expect(JSON.parse(stored).fields[0].validation[0].pattern).toBe("^\\d+$");
    expect(
      problemsOf([text("a", { validation: [{ pattern: /a/i }] })])
    ).toContain("- fields[0].validation[0].pattern:");
  });
});

describe("passwords", () => {
  const SECRET = "s3cret";
  const values = { user: "u", pw: SECRET, nested: SECRET, b: "x" };
  const withField = (field: any, rest: any = {}) =>
    parsed(
      [
        text("user"),
        { fieldId: "pw", type: "password", _defaultValue: SECRET },
        {
          fieldId: "g",
          type: "group",
          fields: [
            { fieldId: "nested", type: "password", _defaultValue: SECRET },
          ],
        },
        { fieldId: "b", type: "text", ...field },
      ],
      undefined,
      rest
    );

  const computed = (source: string) => {
    const { fn } = withField({ label: { fn: $fn(source) } }).fields[3].label;
    // Without functions, which no function can give back.
    const formSchema = withField({});
    const [, fieldSchema] = formSchema.fields;
    return () => fn({ values, fieldId: "pw", fieldSchema, formSchema });
  };

  it.each([
    "({ values }) => values.pw",
    "({ values }) => values['p' + 'w']",
    "({ values }) => values?.nested",
    "({ values: { pw } }) => pw",
    "({ values: { ['pw']: other } }) => other",
    "({ values: { pw = 1 } }) => pw",
    "(c) => { const { values: v } = c; const w = v; return w.nested }",
    "({ values }) => 'pw' in values",
    "({ values }) => ({ ...values }).user + values.pw",
    "({ values }) => ['pw'].map((key) => values[key])",
    "({ values }) => Object.keys(values).concat('pw').map((key) => values[key])",
  ])("reading one is an error: %s", (source) => {
    expect(computed(source)).toThrow(/password "(pw|nested)"/);
  });

  it.each([
    "({ values }) => values",
    "(c) => c",
    "(c) => ({ ...c })",
    "({ values }) => ({ ...values })",
    "({ values: { user, ...rest } }) => rest",
    "({ values }) => Object.keys(values)",
    "({ values }) => Object.values(values)",
    "({ values }) => Object.entries(values)",
    "({ values }) => Object.assign({}, values)",
    "({ values }) => Object.fromEntries(Object.entries(values))",
    "({ values }) => [values].flat().map((v) => ({ ...v }))",
    "({ formSchema }) => formSchema",
    "({ formSchema }) => formSchema.fields.map((f) => f._defaultValue)",
    "({ formSchema }) => formSchema.fields.flatMap((f) => f.fields || [])",
    "({ formSchema: { fields: [, pw] } }) => Object.values(pw)",
    "({ fieldSchema }) => fieldSchema",
  ])("they are left out: %s", (source) => {
    const got = computed(source)();
    expect(got).toBeDefined();
    expect(JSON.stringify(got)).not.toContain(SECRET);
    // The id of the field itself, or its name in the schema, is no secret.
    if (!/Schema|^\(c\)/.test(source))
      expect(JSON.stringify(got)).not.toMatch(/"pw"/);
  });

  it("a rule gets the value of its own field, but no other password", () => {
    const form = withField({
      validation: [
        rule($fn("(v, values) => values.user === 'u'")),
        rule($fn("(v, values) => v === values.pw")),
        rule($fn("(v, a, values) => v === values[a]", { args: "nested" })),
        { equalTo: $fn("(values) => values.pw") },
        { notEqualTo: $fn("(values) => values.pw") },
      ],
    });
    const [user, pw, args, same, other] = form.fields[3].validation;
    expect(user.custom("x", values)).toBe(true);
    for (const read of [
      () => pw.custom("x", values),
      () => args.custom("x", values),
      () => same.equalTo(values),
      () => other.notEqualTo(values),
    ])
      expect(read).toThrow("the password");
  });

  it("so do the rules that a function computes", () => {
    const form = withField({
      validation: {
        fn: $fn(
          "() => [{ custom: (v, values) => v === values['p' + 'w'] }, { equalTo: (values) => values['nes' + 'ted'] }]"
        ),
      },
    });
    const [custom, same] = form.fields[3].validation.fn({ values });
    expect(() => custom.custom("x", values)).toThrow("password");
    expect(() => same.equalTo(values)).toThrow("password");
  });

  it("a password field checks itself, and a form shows nothing of it", async () => {
    const { fields } = parsed([
      {
        fieldId: "pw",
        type: "password",
        label: "Password",
        validation: [
          rule($fn("(v) => /\\d/.test(v)"), { message: "Add a digit" }),
        ],
      },
      text("copy", {
        label: {
          fn: $fn("({ values }) => `Copy ${values.pw}`"),
          dependsOn: "pw",
        },
      }),
      text("all", {
        label: {
          fn: $fn("({ values }) => `All ${Object.values(values)}`"),
          dependsOn: "pw",
        },
      }),
    ]);
    const { submit, container } = await renderForm(fields);
    type("pw", "nodigit");
    expect((await submit()).isValid).toBe(false);
    type("pw", "digit1");
    await act(async () => {});
    expect(container.textContent).not.toContain("digit1");
    expect((await submit()).isValid).toBe(true);
  });
});

describe("validateSchema", () => {
  const issues = (field: any, options?: any) =>
    validateSchema(
      schema([
        { fieldId: "pw", type: "password" },
        text("b"),
        text("a", field),
      ]),
      { parseSchema, ...options }
    ).map(({ severity, path, message }) => `${severity} ${path}: ${message}`);
  const unchecked = { parseSchema: undefined };
  const good = $fn("() => true");

  it.each<[string, any, any?]>([
    ["a rule", { validation: [rule(good)] }],
    [
      "a rule with other values",
      { validation: [rule(good, { dependsOn: "b" })] },
    ],
    ["computed rules", { validation: { fn: $fn("() => []"), dependsOn: "b" } }],
    ["a label", { label: { fn: $fn("() => 'x'"), dependsOn: "b" } }],
    ["args", { validation: [rule({ ...good, args: { a: 1 } })] }],
    ["the app's part", { onClick: { $host: "x" } }],
    ["a known name", { onClick: { $host: "x" } }, { hostNames: ["x"] }],
    ["markers in data", { _defaultValue: good, meta: { good } }],
  ])("finds nothing wrong with %s", (_, field, options) => {
    expect(issues(field, options)).toEqual([]);
  });

  it.each<[string, any, RegExp, any?]>([
    [
      "text that can't be read",
      { validation: [rule($fn("(v) => v >"))] },
      /^error fields\[2\]\.validation\[0\]\.custom\.\$fn: /,
    ],
    [
      "the outside",
      { label: { fn: $fn("() => t('x')") } },
      /^error fields\[2\]\.label\.fn\.\$fn: .*"t"/,
    ],
    [
      "no text",
      { validation: [rule({ $fn: 5 })] },
      /custom\.\$fn: It has to be/,
    ],
    [
      "both",
      { validation: [rule({ ...good, $host: "x" })] },
      /custom: It can't have both/,
    ],
    [
      "an unknown name",
      { onClick: { $host: "y" } },
      /^error fields\[2\]\.onClick\.\$host: .*"y"/,
      { hostNames: ["x"] },
    ],
    [
      "a function for an event",
      { onClick: good },
      /^error fields\[2\]\.onClick: Only/,
    ],
    [
      "a place without a meaning",
      { validation: [{ min: good }] },
      /^error fields\[2\]\.validation\[0\]\.min: .*mean nothing here/,
    ],
    [
      "args without an effect",
      { onClick: { $host: "x", args: 1 } },
      /onClick\.args: It has no effect/,
    ],
    [
      "a password",
      { validation: [rule(good, { dependsOn: "pw" })] },
      /validation\[0\]\.dependsOn: .*password "pw"/,
    ],
    [
      "a password for a label",
      { label: { fn: good, dependsOn: ["pw"] } },
      /label\.dependsOn: .*password "pw"/,
    ],
  ])("finds %s", (_, field, expected, options) => {
    expect(issues(field, options).join("\n")).toMatch(expected);
  });

  it("without parseSchema, says once that it doesn't check the texts", () => {
    const broken = rule($fn("(v) => v >"));
    expect(issues({ validation: [broken, rule(good)] }, unchecked)).toEqual([
      expect.stringMatching(
        /^warning fields\[2\]\.validation\[0\]\.custom\.\$fn: .*\(2 in this schema\).*\{ parseSchema \}/
      ),
    ]);
    // Only then, and it still finds the rest.
    expect(issues({ onClick: { $host: "x" } }, unchecked)).toEqual([]);
    expect(issues({ validation: [{ minLength: 1 }] }, unchecked)).toEqual([]);
    const found = issues(
      {
        label: { fn: good, dependsOn: ["pw"] },
        onClick: good,
        onFocus: { $host: "y" },
        validation: [rule({ $fn: 5 }), { min: good }],
      },
      { ...unchecked, hostNames: ["x"] }
    ).join("\n");
    for (const path of [
      "label.dependsOn",
      "onClick",
      "onFocus.$host",
      "validation[0].custom.$fn",
      "validation[1].min",
    ])
      expect(found).toContain(`error fields[2].${path}: `);
  });

  it("with it, reports each problem once, and nothing to the console", () => {
    const found = issues({
      label: { fn: $fn("() => t('x')") },
      onClick: good,
      validation: [
        rule($fn("(v) => v >")),
        rule({ $fn: 5 }),
        rule({ ...good, $host: "x" }),
        { equalTo: { $host: "unknown" } },
      ],
    }).map((issue) => issue.split(": ")[0]);
    expect(found.sort()).toEqual([
      "error fields[2].label.fn.$fn",
      "error fields[2].onClick",
      "error fields[2].validation[0].custom.$fn",
      "error fields[2].validation[1].custom.$fn",
      "error fields[2].validation[2].custom",
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("calls nothing, and leaves the schema as it is", () => {
    const custom = vi.fn();
    const stored = schema([
      text("a", { validation: [rule(custom), rule(good)] }),
    ]);
    expect(validateSchema(stored, { parseSchema })).toEqual([]);
    expect(custom).not.toHaveBeenCalled();
    expect(stored.fields[0].validation[1].custom).toBe(good);
  });
});
