import { validateSchema, validationEngine } from "@/index";
import { afterEach, describe, expect, it, vi } from "vitest";

const check = async (value: any, rule: any, values?: any) =>
  (await validationEngine.validate(value, [rule], values)).isValid;

describe("a rule object that names two kinds", () => {
  it.each<[any, any]>([
    ["abc", { password: true }],
    ["abc", { email: true }],
    ["a b", { url: true }],
    ["", { required: true }],
    ["abc", { minLength: 5 }],
    ["abc", { pattern: "x" }],
    ["abc", { equalTo: "x" }],
    ["abc", { custom: () => false }],
    [["x"], { minItems: 2 }],
  ])("%j: %j keeps its check beside a new one", async (value, old) => {
    // In either order: a new option must not take the place of an old one.
    for (const added of [
      { notEqualTo: "other" },
      { notEqualTo: "{{b}}" },
      { integer: true },
      { multipleOf: 5 },
    ])
      for (const rule of [
        { ...old, ...added },
        { ...added, ...old },
      ])
        expect([rule, await check(value, rule, { b: "" })]).toEqual([
          rule,
          false,
        ]);
  });
});

describe("a rule of the app named like a new option", () => {
  const restore: (() => void)[] = [];
  afterEach(() => restore.splice(0).forEach((undo) => undo()));
  const register = (name: string) => {
    const validate = vi.fn((..._: any[]) => ({ isValid: false }));
    const before = validationEngine.strategyFor({ type: name });
    validationEngine.registerStrategy(name, { validate });
    restore.push(() => validationEngine.registerStrategy(name, before as any));
    return validate;
  };

  it.each<[string, any]>([
    ["integer", { integer: true }],
    ["multipleOf", { multipleOf: 1 }],
    ["notEqualTo", { notEqualTo: "x" }],
  ])("%s wins without a type too", async (name, options) => {
    const validate = register(name);
    const rule = { ...options, when: "mine" };
    expect(await check(5, rule)).toBe(false);
    expect(validate.mock.calls[0][1]).toBe(rule);
  });

  it("leaves the options of the built-in rules alone", async () => {
    const min = register("min");
    expect(await check(5, { min: 3 })).toBe(true);
    expect(min).not.toHaveBeenCalled();
    expect(await check(5.5, { integer: true })).toBe(false);
    expect(await check(5, { multipleOf: 5 })).toBe(true);
  });
});

describe("notEqualTo with numbers and texts", () => {
  it.each<[any, any, boolean]>([
    [5, "5", false],
    ["5", 5, false],
    [5, 5, false],
    [5, "6", true],
    [0, "0", false],
    ["true", true, true],
  ])("%j and %j", async (value, other, isValid) => {
    expect(await check(value, { notEqualTo: other })).toBe(isValid);
    expect(await check(value, { notEqualTo: "{{b}}" }, { b: other })).toBe(
      isValid
    );
  });

  it("equalTo stays strict", async () => {
    expect(await check(5, { equalTo: "5" })).toBe(false);
  });
});

describe("validateSchema: two kinds in one rule", () => {
  const issuesOf = (rule: any, type = "text") =>
    validateSchema({
      formId: "f",
      fields: [
        { fieldId: "b", type: "text" },
        { fieldId: "a", type, required: true, validation: [rule] },
      ],
    }).map(({ severity, path, message }) => [
      severity,
      path.replace("fields[1].validation[0]", "rule"),
      message,
    ]);

  it.each<[any, string, string, string]>([
    [
      { password: true, notEqualTo: "{{b}}" },
      "error",
      "password",
      "notEqualTo",
    ],
    [{ minLength: 5, integer: true }, "error", "length", "integer"],
    [{ notEqualTo: "x", multipleOf: 2 }, "error", "notEqualTo", "multipleOf"],
    [{ type: "email", notEqualTo: "x" }, "error", "email", "notEqualTo"],
    [{ minLength: 5, pattern: "x" }, "warning", "length", "pattern"],
    [{ type: "email", minLength: 5 }, "warning", "email", "minLength"],
    [{ password: true, minLength: 5 }, "warning", "length", "password"],
    [{ type: "password", maxLength: 5 }, "warning", "password", "maxLength"],
    [
      { min: 5, pattern: "x", email: true },
      "warning",
      "number",
      '"pattern" and "email"',
    ],
  ])("%j", (rule, severity, checked, ignored) => {
    const issues = issuesOf(rule);
    expect(issues).toHaveLength(1);
    expect(issues[0].slice(0, 2)).toEqual([severity, "rule"]);
    expect(issues[0][2]).toContain(`checks only "${checked}"`);
    expect(issues[0][2]).toContain(ignored);
  });

  it.each<[any, string?]>([
    [{ minLength: 2, maxLength: 5, message: "x" }],
    [{ type: "password", minLength: 12, requireNumber: true }],
    [{ equalTo: "{{b}}", caseSensitive: false }],
    [{ min: 1, max: 5, integer: true, multipleOf: 1 }, "number"],
    [{ minLength: 2, integer: false }],
    [
      {
        custom: () => true,
        dependsOn: ["b"],
        when: { dependsOn: "b", condition: "equals", value: 1 },
      },
    ],
    [{ type: "url", requireHttps: true }],
    [{ type: "file", maxSizeMB: 1, fileTypes: ["pdf"] }, "file"],
  ])("options of one kind are fine: %j", (rule, type) => {
    expect(issuesOf(rule, type)).toEqual([]);
  });
});
