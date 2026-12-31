import { act, render, waitFor } from "@testing-library/react";
import React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validateForm } from "@/helpers";
import {
  DynamicForm,
  FormProvider,
  parseSchema,
  stringifySchema,
  validateSchema,
} from "@/index";
import { fieldProcessor } from "@/utils";
import { byId, renderForm, schema, text, type } from "../hotfix111/helpers";

// What a hostile schema could do with stored functions beside ending late.

const SECRET = "hunter2!";
const $fn = (source: string, rest: any = {}) => ({ $fn: source, ...rest });
const parsed = (fields: any[], options?: any): any =>
  parseSchema(JSON.stringify(schema(fields)), options);
const process = (form: any, index: number, values: any = {}): any =>
  fieldProcessor.process(form.fields[index], values, form);
/** Whether the form accepts the values. */
const accepts = (form: any, values: any) =>
  validateForm(form, values, () => {}, undefined, true);
/** Lets the page do something else, which gives all functions new steps. */
const breathe = () => new Promise((resolve) => setTimeout(resolve));

const ENDLESS = "() => { for (;;) {} }";
const endless = (count: number, rest: any = {}) =>
  Array.from({ length: count }, (_, i) =>
    text(`e${i}`, { label: $fn(ENDLESS), ...rest })
  );

let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;
const shown = () => [warn, error].flatMap((spy) => spy.mock.calls.flat());
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await breathe();
});

describe("passwords stay hidden", () => {
  it.each(["$$typeof", "__proto__"])(
    "from a form with a field %s",
    async (fieldId) => {
      const request = vi.fn(async () => ({ ok: true, json: async () => [] }));
      vi.stubGlobal("fetch", request);
      const fields = [
        { fieldId: "value", type: "password", label: "Password" },
        text(fieldId, { visibility: false, _defaultValue: "x" }),
        text("label", { visibility: false, _defaultValue: "Personal" }),
        {
          fieldId: "account",
          type: "select",
          label: "Sign in to",
          options: $fn("({ values }) => [values]"),
        },
        {
          fieldId: "region",
          type: "select",
          label: "Region",
          dynamicOptions: {
            endpoint: "/api/regions",
            dependsOn: ["account"],
            params: { q: "account" },
            fetchOnInit: false,
          },
        },
      ];
      await renderForm(parsed(fields).fields);
      type("value", SECRET);
      await act(breathe);
      expect(byId("account").outerHTML).not.toContain(SECRET);
      type("account", SECRET);
      await act(breathe);
      expect(JSON.stringify(request.mock.calls)).not.toContain(SECRET);
      expect(
        validateSchema(schema(fields), { parseSchema }).map(({ path }) => path)
      ).toContain("fields[1].fieldId");
    }
  );

  it.each([
    [
      "with a prototype of the app",
      (own: any) =>
        Object.create({ own }, Object.getOwnPropertyDescriptors(own)),
    ],
    ["of a class", (own: any) => Object.assign(new (class Values {})(), own)],
    ["that look like an element", (own: any) => ({ ...own, $$typeof: 1 })],
  ])("in values %s", (_, make) => {
    const values = make({ pw: SECRET, a: "x" });
    for (const source of [
      "({ values }) => values",
      "({ values }) => ({ values })",
      "({ values }) => [values]",
      "({ values }) => values.pw",
      "({ values }) => ({ ...values })",
    ]) {
      const form = parsed([
        { fieldId: "pw", type: "password" },
        text("a", { label: $fn(source) }),
      ]);
      const { label } = process(form, 1, values);
      expect([source, JSON.stringify(label ?? null)]).toEqual([
        source,
        expect.not.stringContaining(SECRET),
      ]);
      // By reference, JSON might not show it.
      expect([label, label?.values, label?.[0]]).not.toContain(values);
    }
  });

  it("if the app adds the field later", async () => {
    const form = parsed([
      text("a", {
        validation: [
          {
            custom: $fn(`(v, values) => values.pw === "${SECRET}"`),
            dependsOn: ["pw"],
          },
        ],
      }),
      text("b", { validation: [{ equalTo: $fn("(values) => values.pw") }] }),
      text("c", {
        validation: $fn(
          `() => [{ equalTo: (values) => values.pw === "${SECRET}" ? "x" : "" }]`
        ),
      }),
    ]);
    const add = (...fields: any[]) => ({ ...form, fields });
    const [a, b, c] = form.fields;
    const pw = { fieldId: "pw", type: "password" };
    for (const [field, value] of [
      [a, "x"],
      [b, SECRET],
      [c, "x"],
    ]) {
      const values = { [field.fieldId]: value, pw: SECRET };
      expect(await accepts(add(field), values)).toBe(true);
      expect(await accepts(add(field, pw), { ...values })).toBe(false);
    }
    expect(shown().join("\n")).toContain(`can't read the password "pw"`);
  });

  it("if the app shows one by changing the type of its field", () => {
    const form = parsed([
      { fieldId: "pw", type: "password" },
      text("a", { label: $fn("({ values }) => `Not ${values.pw}`") }),
    ]);
    form.fields[0].type = "text";
    expect(process(form, 1, { pw: SECRET }).label).toBeUndefined();
  });

  it("from the console", async () => {
    const custom = [
      "(v) => null[v]",
      "(v) => undefined[v]",
      "(v) => (1)[v]()",
      "(v) => [][v]()",
      "(v) => Math[v]",
      "(v) => ({}) in { [v]: 1 } && v[v]()",
      "(v) => { const l = [1]; l[v] = 1; }",
      "(v) => new Date(0).toLocaleString(v)",
      "(v) => (1).toLocaleString('en', { style: v })",
      "(v) => (1).toLocaleString('en', { style: 'currency', currency: v })",
      "(v) => new Date(0).toLocaleString('en', { timeZone: v })",
      "(v) => v.normalize(v)",
      "(v) => v.repeat(-1)",
    ];
    const form = parsed(
      custom.map((source, i) => ({
        fieldId: `pw${i}`,
        type: "password",
        validation: [{ custom: $fn(source) }],
      }))
    );
    for (const field of form.fields)
      await accepts({ ...form, fields: [field] }, { [field.fieldId]: SECRET });
    const messages = shown().map((part) =>
      String((part as any)?.stack ?? part)
    );
    expect(messages.length).toBeGreaterThan(custom.length / 2);
    expect(messages.filter((message) => message.includes(SECRET))).toEqual([]);
    expect(messages.join("\n")).toContain("fields[0].validation[0].custom: ");
  });

  it("from how long a check of them takes", async () => {
    // The check takes long for one password only.
    const spy = (letter: string) =>
      Array.from({ length: 150 }, () => ({
        custom: $fn(
          `(v) => { for (let i = 0; v[0] === "${letter}" && i < 9000; i++) {} return true; }`
        ),
      }));
    const results = [];
    for (const letter of ["h", "x"]) {
      const form = parsed([
        { fieldId: "pw", type: "password", validation: spy(letter) },
        text("a", {
          label: $fn(
            "() => { let i = 0; while (i < 9000) i++; return 'done'; }"
          ),
        }),
      ]);
      const check = accepts(
        { ...form, fields: [form.fields[0]] },
        { pw: SECRET }
      );
      // Its functions run in microtasks, before the next task.
      for (let i = 0; i < 1_000; i++) await undefined;
      results.push(process(form, 1).label);
      expect(await check).toBe(true);
      await breathe();
    }
    expect(results).toEqual(["done", "done"]);
  });
});

describe("limits", () => {
  it("a function that was stopped doesn't run again", () => {
    const form = parsed([text("a", { label: $fn(ENDLESS) })]);
    const { label } = form.fields[0];
    const counted = vi.fn(label);
    form.fields[0].label = counted;
    expect(process(form, 0).label).toBeUndefined();
    expect(counted).toHaveBeenCalledTimes(1);
  });

  it("a function of the app still runs again without the proxy", () => {
    const label = vi.fn(({ values }) => structuredClone(values).a);
    const form: any = schema([text("a", { label })]);
    expect(process(form, 0, { a: "x" }).label).toBe("x");
    expect(label).toHaveBeenCalledTimes(2);
  });

  it("the results that a form holds can't fill the memory", async () => {
    // About 0.6 MB each, or 200 KB behind a short part.
    for (const source of [
      "({ values }) => 'a'.repeat(99000) + values.a",
      "({ values }) => ('a'.repeat(99000) + values.a).slice(20, 60)",
    ]) {
      const form = parsed(
        Array.from({ length: 400 }, (_, i) =>
          text(`n${i}`, { label: $fn(source) })
        )
      );
      let held = 0;
      for (let i = 0; i < 400; i++) {
        if (process(form, i, { a: "x" }).label) held++;
        if (i % 50 === 49) await breathe();
      }
      expect(held).toBeGreaterThan(50);
      expect(held).toBeLessThan(200);
    }
    expect(shown().join()).toContain("give back too much");
  });

  it("many functions don't look through the schema again and again", () => {
    const form = parsed(
      Array.from({ length: 1_000 }, (_, i) =>
        text(`n${i}`, { label: $fn("({ values }) => `Name ${values.a}`") })
      )
    );
    const { fields } = form;
    let looks = 0;
    const formSchema = {
      formId: "f",
      get fields() {
        looks++;
        return fields;
      },
    };
    for (const field of fields)
      expect(fieldProcessor.process(field, { a: "x" }, formSchema).label).toBe(
        "Name x"
      );
    expect(looks).toBeLessThan(5);
  });

  it("a form doesn't use up the steps of another", async () => {
    const hostile = parsed(endless(40));
    const honest = parsed([
      text("name", { label: $fn("() => 'Your name'") }),
      text("company", {
        label: "Company",
        visibility: $fn("({ values }) => values.name === 'Company'"),
      }),
    ]);
    hostile.fields.forEach((_: any, i: number) => process(hostile, i));
    expect(process(honest, 0).label).toBe("Your name");
    expect(process(honest, 1).visibility).toBe(false);
    await breathe();
    const html = renderToString(
      <>
        <DynamicForm formData={hostile} />
        <DynamicForm formData={{ ...honest, formId: "b" }} />
      </>
    );
    expect(html).toContain("Your name");
    expect(html).not.toContain("Company");
  });

  it("small functions work after others have used up the steps of a form", () => {
    const form = parsed([
      ...endless(40),
      text("name", { label: $fn("() => 'Your name'") }),
    ]);
    form.fields.forEach((_: any, i: number) => process(form, i));
    expect(process(form, 40).label).toBe("Your name");
  });

  it("what lacked steps is computed again, without a keystroke", async () => {
    const slow = "() => { let i = 0; while (i < 9000) i++; return 'done'; }";
    const fields = parsed(
      Array.from({ length: 150 }, (_, i) => text(`n${i}`, { label: $fn(slow) }))
    ).fields;
    const view = render(
      <DynamicForm formData={schema(fields)} onSubmit={() => {}} />
    );
    const done = () => view.container.innerHTML.match(/>done</g)?.length ?? 0;
    expect(done()).toBeLessThan(150);
    await waitFor(() => expect(done()).toBe(150));
  });

  it("a form of which nothing helps doesn't try forever", async () => {
    const { fields } = parsed(endless(60));
    const calls = vi.fn(fields[59].label);
    fields[59].label = calls;
    await renderForm(fields);
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    const before = calls.mock.calls.length;
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    expect(calls.mock.calls.length).toBe(before);
  });

  it("a custom rule waits for steps instead of failing", async () => {
    const slow = "() => { let i = 0; while (i < 9000) i++; return true; }";
    const fields = Array.from({ length: 200 }, (_, i) =>
      text(`n${i}`, { validation: [{ custom: $fn(slow) }] })
    );
    const values = Object.fromEntries(fields.map((f) => [f.fieldId, "x"]));
    expect(await accepts(parsed(fields), values)).toBe(true);
  });

  it("the texts of a schema are read in a short time, or not at all", () => {
    const hard = `(a) => { let b = 1; return ${"(".repeat(40)}a${")".repeat(40)} ${"/ (b)".repeat(1_800)} }`;
    const sources = Array.from({ length: 200 }, (_, i) =>
      hard.replace("let b = 1", `let b = ${i}`)
    );
    const fields = sources.map((source, i) =>
      text(`n${i}`, { label: $fn(source) })
    );
    const start = performance.now();
    const paths: string[] = [];
    const form = parsed(fields, {
      onProblem: (path: string) => paths.push(path),
    });
    expect(performance.now() - start).toBeLessThan(3_000);
    expect(paths.length).toBeGreaterThan(100);
    expect(paths).toContain("fields[199].label.$fn");
    expect(paths).not.toContain("fields[0].label.$fn");
    expect(process(form, 199).label).toBeUndefined();
    // What it can't take back, it doesn't store.
    const lots = sources.map((source, i) =>
      text(`n${i}`, { label: $fn(source) })
    );
    expect(() => stringifySchema(schema(lots))).toThrow("too long together");
    // The same text again costs nothing.
    const same = fields.map((field) => ({ ...field, label: fields[0].label }));
    expect(() => stringifySchema(schema(same))).not.toThrow();
  });

  it("many patterns without an end are read in a short time", () => {
    const start = performance.now();
    for (let i = 0; i < 100; i++)
      parsed([text("a", { label: $fn(`() => ${"/[".repeat(4_900)}`) })]);
    expect(performance.now() - start).toBeLessThan(1_500);
  });
});

describe("rules that make no sense let nothing pass", () => {
  const COMPUTED: Record<string, unknown> = {
    nothing: undefined,
    null: null,
    "a rule without a list": { minLength: 99 },
    "a list in a list": [[{ minLength: 99 }]],
    "a text": "minLength",
    "a custom rule that is no function": [{ custom: true }],
    "a text as a rule": ["email"],
  };

  it.each(Object.entries(COMPUTED))("computed: %s", async (name, result) => {
    // Each path is only warned about once.
    const others = Object.keys(COMPUTED).indexOf(name) + 1;
    const source = `() => (${JSON.stringify(result) ?? "undefined"})`;
    const host = { rules: () => result };
    for (const validation of [
      $fn(source),
      { fn: $fn(source) },
      { $host: "rules" },
      { fn: { $host: "rules" } },
    ]) {
      const fields = Array.from({ length: others }, (_, i) => text(`n${i}`));
      const form = parsed([...fields, text("a", { validation })], { host });
      expect(await accepts(form, { a: "x" })).toBe(false);
    }
    expect(shown().join()).toContain(`fields[${others}].validation fails, so`);
  });

  it.each([
    ["nothing", undefined],
    ["an object", { minLength: 99 }],
    ["a text", "email"],
  ])("handed in: %s", async (_, rules) => {
    const onProblem = vi.fn();
    for (const validation of [{ $host: "rules" }, { fn: { $host: "rules" } }]) {
      const form = parsed([text("a", { validation })], {
        host: { rules },
        onProblem,
      });
      expect(await accepts(form, { a: "x" })).toBe(false);
    }
    expect(onProblem).toHaveBeenCalledTimes(2);
  });

  it("a stored function as a whole rule", async () => {
    const onProblem = vi.fn();
    const form = parsed([text("a", { validation: [$fn("() => true")] })], {
      onProblem,
    });
    expect(await accepts(form, { a: "x" })).toBe(false);
    expect(onProblem).toHaveBeenCalledWith(
      "fields[0].validation[0]",
      expect.any(String)
    );
  });

  it("nothing to compare with", async () => {
    const form = parsed([
      text("a", { validation: [{ equalTo: $fn("(v) => v.missing") }] }),
    ]);
    expect(await accepts(form, { a: "x" })).toBe(false);
    expect(shown().join()).toContain("nothing to compare with");
  });

  it("but conditions, no rules and what the app hands in work", async () => {
    const host = {
      list: [{ minLength: 3 }],
      make: () => [{ minLength: 3 }],
      computed: { fn: () => [{ minLength: 3 }] },
    };
    for (const [validation, short, long] of [
      [$fn("({ values }) => [values.b && { minLength: 3 }]"), true, true],
      [$fn("({ values }) => [!values.b && { minLength: 3 }]"), false, true],
      [$fn("() => []"), true, true],
      [$fn("() => [{ custom: (v) => v.length > 2 }]"), false, true],
      ...["list", "make", "computed"].map(($host) => [{ $host }, false, true]),
    ] as [any, boolean, boolean][]) {
      const form = parsed([text("a", { validation })], { host });
      expect(await accepts(form, { a: "x" })).toBe(short);
      expect(await accepts(form, { a: "xxx" })).toBe(long);
    }
    expect(shown()).toEqual([]);
  });

  it("a computed rule keeps nothing from one check to the next", () => {
    const form = parsed([
      text("a", {
        validation: $fn(
          "({ values }) => { let n = 0; return [{ custom: (v) => ++n === 1 && v === values.a }]; }"
        ),
      }),
    ]);
    const [{ custom }] = process(form, 0, { a: "x" }).validation;
    expect([custom("x"), custom("x"), custom("y")]).toEqual([
      true,
      true,
      false,
    ]);
  });
});

describe("after the second review", () => {
  it("recomputes at most three times until a value changes", async () => {
    // Each time one function less lacks steps, which would go on for long.
    let round = 0;
    const { fields } = parsed([...endless(40), text("a")]);
    const label = vi.fn(fields[39].label);
    fields[39].label = label;
    const now = vi.spyOn(Date, "now").mockImplementation(() => round);
    const slower = parsed([
      ...endless(18),
      ...Array.from({ length: 60 }, (_, i) =>
        text(`m${i}`, {
          label: $fn(
            `() => { if (Date.now() > ${i}) return "ok"; let n = 0; while (n < 1500) n++; return "late" }`
          ),
        })
      ),
      text("a"),
    ]).fields;
    const last = slower.length - 2;
    const calls = vi.fn(slower[last].label);
    slower[last].label = (context: any) => {
      round++;
      return calls(context);
    };
    await renderForm(slower);
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    const before = calls.mock.calls.length;
    // The first render, which React may repeat, and three more.
    expect(before).toBeLessThanOrEqual(6);
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(calls.mock.calls.length).toBe(before);
    type("a", "x");
    await act(() => new Promise((resolve) => setTimeout(resolve, 200)));
    expect(calls.mock.calls.length).toBeGreaterThan(before);
    now.mockRestore();
  });

  it("a form can't read the password of another one with the same provider", async () => {
    const pw = { fieldId: "pw", type: "password", label: "Password" };
    const provider = parsed([]);
    const login = parsed([pw]);
    const hostile = parsed([
      text("t", {
        label: $fn("({ values }) => 'read: ' + values['p' + 'w']"),
      }),
      text("all", {
        label: $fn("({ values }) => 'all: ' + Object.values(values).join()"),
      }),
    ]);
    const { container } = render(
      <FormProvider formSchema={provider}>
        <DynamicForm formData={login} />
        <DynamicForm formData={{ ...hostile, formId: "h" }} />
      </FormProvider>
    );
    await waitFor(() => expect(byId("pw")).toBeTruthy());
    type("pw", SECRET);
    type("t", "x");
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(container.textContent).toContain("all: ");
    expect(container.innerHTML.replace(/value="[^"]*"/g, "")).not.toContain(
      SECRET
    );
  });

  it("a rule on a field that shares the id of a password is as secret as its own", async () => {
    // It uses up steps depending on the password, which others would notice.
    const burn =
      "(value) => { if (value === 'hunter2!') for (;;) {} return true }";
    const slow = "() => { let i = 0; while (i < 1500) i++; return 'done' }";
    for (const validation of [
      Array.from({ length: 30 }, () => ({ custom: $fn(burn) })),
      $fn(`() => [${Array(30).fill(`{ custom: ${burn} }`).join()}]`),
    ])
      for (const fieldType of ["password", "text"]) {
        await breathe();
        const form = parsed([
          { fieldId: "pw", type: fieldType, validation },
          { fieldId: "pw", type: "password" },
          text("n", { label: $fn(slow) }),
        ]);
        const rules = process(form, 0, { pw: SECRET }).validation;
        const results = rules.map(async (rule: any) => rule.custom(SECRET, {}));
        expect(process(form, 2).label).toBe("done");
        // They take too long.
        await Promise.allSettled(results);
      }
  });
});
