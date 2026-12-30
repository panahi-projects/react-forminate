import { validateSchema, validationEngine } from "@/index";
import { describe, expect, it } from "vitest";

const fields = (rule: any, rest: any = {}) => [
  { fieldId: "b", type: "text" },
  { fieldId: "pw", type: "password" },
  { fieldId: "a", type: "text", validation: [rule], ...rest },
];
const issuesOf = (rule: any, rest?: any, options?: any) =>
  validateSchema({ formId: "f", fields: fields(rule, rest) }, options).map(
    ({ severity, path }) =>
      `${severity} ${path.replace("fields[2].validation[0]", "rule")}`
  );
const is = (dependsOn: any, condition = "equals") => ({
  dependsOn,
  condition,
  value: 1,
});

describe("validateSchema: rules that use other values", () => {
  it.each<[any, any?]>([
    [{ minLength: "{{b}}", maxLength: 5 }],
    [{ min: "5", max: "{{b}}" }],
    [{ minDate: "{{b}}", maxDate: "2025-06-06" }],
    [{ minItems: "{{b}}" }, { type: "multiSelect", options: ["x"] }],
    [{ integer: true, multipleOf: 0.5 }, { type: "number" }],
    [{ multipleOf: "{{b}}" }],
    [{ notEqualTo: "{{b}}" }],
    [{ notEqualTo: 5 }],
    [{ equalTo: "{{pw}}" }],
    [{ minLength: 5, when: is("b") }],
    [{ type: "email", when: { and: [is("a"), { not: is("b") }] } }],
    [{ custom: () => true, dependsOn: ["b"] }],
    [{ custom: () => true, dependsOn: "b" }],
    [{ type: "required", when: is("b") }, { required: true }],
  ])("finds nothing wrong with %j", (rule, rest) => {
    expect(issuesOf(rule, rest)).toEqual([]);
  });

  it.each<[string, any, string[], any?]>([
    ["an unknown field", { min: "{{x}}" }, ["error rule.min"]],
    ["an unknown field", { notEqualTo: "{{x}}" }, ["error rule.notEqualTo"]],
    [
      "an unknown field",
      { custom: () => true, dependsOn: ["b", "x"] },
      ["error rule.dependsOn"],
    ],
    [
      "an unknown field",
      { min: 1, when: is("x") },
      ["error rule.when.dependsOn"],
    ],
    [
      "an unknown field, nested",
      { min: 1, when: { or: [is("b"), is("x")] } },
      ["error rule.when.or[1].dependsOn"],
    ],
    ["the field itself", { min: "{{a}}" }, ["error rule.min"]],
    ["the field itself", { equalTo: "{{a}}" }, ["error rule.equalTo"]],
    ["the field itself", { notEqualTo: "{{a}}" }, ["error rule.notEqualTo"]],
    ["a malformed when", { min: 1, when: true }, ["error rule.when"]],
    [
      "a malformed when",
      { min: 1, when: { and: [] } },
      ["error rule.when.and"],
    ],
    [
      "a malformed when",
      { min: 1, when: is("b", "same") },
      ["error rule.when.condition"],
    ],
    ["a limit of another kind", { min: "low" }, ["error rule.min"]],
    ["a limit of another kind", { min: {} }, ["error rule.min"]],
    ["a limit of another kind", { maxLength: null }, ["error rule.maxLength"]],
    ["a limit of another kind", { minDate: "soon" }, ["error rule.minDate"]],
    ["a placeholder with more", { min: "{{b}}0" }, ["error rule.min"]],
    ["a step of 0", { multipleOf: 0 }, ["error rule.multipleOf"]],
    ["integer as text", { integer: "yes" }, ["error rule.integer"]],
    [
      "a placeholder where none is filled in",
      { pattern: "x", message: "Not {{b}}" },
      ["warning rule.message"],
    ],
    [
      "a placeholder where none is filled in",
      { type: "password", minLength: "{{b}}" },
      ["warning rule.minLength"],
    ],
    ["a limit that shows a password", { min: "{{pw}}" }, ["warning rule.min"]],
    [
      "dependsOn without custom",
      { min: 1, dependsOn: "b" },
      ["warning rule.dependsOn"],
    ],
    [
      "required where nothing is checked",
      { type: "required", when: is("b") },
      ["warning rule"],
    ],
    [
      "two kinds in one rule",
      { minLength: 2, integer: true },
      ["error rule.integer"],
    ],
    [
      "a rule for lists",
      { minItems: 1 },
      ["error rule"],
      { type: "radio", options: ["x"] },
    ],
    ["a rule for texts", { type: "email" }, ["error rule"], { type: "number" }],
    ["a rule for numbers", { integer: true }, ["error rule"], { type: "date" }],
    [
      "a rule for single values",
      { notEqualTo: "x" },
      ["error rule"],
      { type: "checkbox", options: ["x"] },
    ],
    [
      "a field without a value",
      { min: 1 },
      ["warning rule"],
      { type: "content", content: "x" },
    ],
  ])("finds %s: %j", (_, rule, expected, rest) => {
    expect(issuesOf(rule, rest)).toEqual(expected);
  });

  it("leaves the options of the app's own rules alone", () => {
    const rule = { type: "vat", when: "x", dependsOn: "x", min: "{{x}}" };
    expect(issuesOf(rule, {}, { customTypes: ["vat"] })).toEqual([]);
    validationEngine.registerStrategy("vat", {
      validate: () => ({ isValid: true }),
    });
    expect(issuesOf(rule)).toEqual([]);
    // It looks like ours, but nothing evaluates it.
    expect(issuesOf({ type: "vat", when: is("b") })).toEqual([
      "warning rule.when",
    ]);
  });

  it("never throws", () => {
    const odd = { toString: 1, valueOf: 1 };
    for (const name of "min minDate multipleOf integer notEqualTo when dependsOn custom constructor".split(
      " "
    ))
      for (const value of [odd, [odd], null, Symbol("x"), { and: [odd] }]) {
        const issues = validateSchema({
          formId: "f",
          fields: fields({ type: "number", [name]: value }),
        });
        expect(
          issues.every(({ message }) => !/can't be checked/.test(message))
        ).toBe(true);
      }
  });
});
