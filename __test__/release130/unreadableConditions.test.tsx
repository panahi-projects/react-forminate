import React from "react";
import { describe, expect, it } from "vitest";
import { validateSchema } from "@/index";
import { evaluateCondition } from "@/utils";
import { byId, renderForm, schema, text, type } from "../hotfix111/helpers";

// Valid JSON, but it can't be turned into a text.
const ODD = JSON.parse('{"toString":1,"valueOf":1}');
const is = (dependsOn: any, value: unknown, condition = "equals") => ({
  dependsOn,
  condition,
  value,
});

const unreadable: [string, any][] = [
  ["dependsOn", is(ODD, 1)],
  ["dependsOn in a list", is(["a", ODD], 1)],
  ["dependsOn in a nested list", is([[ODD]], 1)],
  ["greater_than", is("a", ODD, "greater_than")],
  ["less_than_or_equal", is("a", ODD, "less_than_or_equal")],
  ["contains", is("a", ODD, "contains")],
  ["not_contains, in a list", is("a", [ODD], "not_contains")],
  ["the value of the other field", is("odd", "1", "contains")],
];

describe.each(unreadable)("a condition that can't be read: %s", (_, bad) => {
  it("is malformed, also in a combination", () => {
    const values = { a: "5", odd: ODD };
    expect(evaluateCondition(bad, values)).toBeUndefined();
    expect(evaluateCondition({ not: bad }, values)).toBeUndefined();
    expect(evaluateCondition({ or: [bad, is("a", 5)] }, values)).toBe(true);
  });

  it("leaves the form usable, with the safe result", async () => {
    const fields = [
      text("a", { _defaultValue: "5" }),
      { ...text("odd"), type: "spacer", _defaultValue: ODD },
      text("hidden", { visibility: bad }),
      text("shown", { visibility: { not: bad } }),
      text("required", { required: bad }),
      text("enabled", { disabled: bad }),
    ];
    const options = { submit: { disabled: bad } };
    await renderForm(fields, { options });
    type("a", "6");
    expect(byId("a").value).toBe("6");
    expect(byId("hidden")).toBeNull();
    expect(byId("shown")).toBeTruthy();
    expect(byId("required")).toHaveAttribute("aria-required", "true");
    expect(byId("enabled")).toBeEnabled();
    expect(document.querySelector("[type=submit]")).toBeDisabled();
    expect(() => validateSchema(schema(fields, { options }))).not.toThrow();
  });
});

it("an id that every object has is an unknown field, not an error", async () => {
  await renderForm([
    text("a"),
    text("b", { visibility: is(["constructor", "__proto__", "a"], "x") }),
  ]);
  type("a", "x");
  expect(byId("a").value).toBe("x");
  expect(byId("b")).toBeTruthy();
});
