import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { validationEngine } from "@/helpers";
import { byId, renderForm, sleep, text, type } from "./helpers";

const check = (value: any, rule: any) =>
  validationEngine.validate(value, [rule]);

describe("rules", () => {
  it("equalTo works without a type", async () => {
    const { submit } = await renderForm([
      text("a", { _defaultValue: "same" }),
      text("b", {
        _defaultValue: "same",
        validation: [{ equalTo: "{{a}}", message: "differs" }],
      }),
    ]);
    expect((await submit()).isValid).toBe(true);
    type("b", "other");
    expect((await submit()).isValid).toBe(false);
  });

  it("pattern and length accept the numbers of a number field", async () => {
    expect((await check(1234, { pattern: "^\\d{4}$" })).isValid).toBe(true);
    expect((await check(12, { pattern: "^\\d{4}$" })).isValid).toBe(false);
    expect((await check(1234, { maxLength: 4 })).isValid).toBe(true);
    expect((await check(12345, { maxLength: 4 })).isValid).toBe(false);
  });

  it("uses the rule's message for a value of the wrong kind", async () => {
    const message = "mine";
    for (const [value, rule] of [
      ["abc", { min: 1 }],
      ["abc", { minItems: 1 }],
      ["abc", { minDate: "2025-01-01" }],
      [[], { minLength: 1 }],
      [[], { pattern: "a" }],
      [5, { type: "email" }],
      [5, { type: "url" }],
      [5, { type: "password" }],
    ] as any)
      expect((await check(value, { ...rule, message })).message).toBe(message);
  });

  it("gives the same answer every time with a global regular expression", async () => {
    const rule = { type: "password", specialCharsPattern: /[#]/g };
    expect((await check("Passw0rd#", rule)).isValid).toBe(true);
    expect((await check("Passw0rd#", rule)).isValid).toBe(true);
  });

  it("includes the last day of a slash date", async () => {
    // A date input's value is midnight UTC; the rule must not be local time.
    for (const day of ["06/06/2025", "June 6, 2025", "2025-06-06"]) {
      const range = { minDate: day, maxDate: day };
      expect((await check("2025-06-06", range)).isValid).toBe(true);
      expect((await check("2025-06-05", range)).isValid).toBe(false);
      expect((await check("2025-06-07", range)).isValid).toBe(false);
    }
  });

  it("skips the rules of an optional field that was emptied", async () => {
    const { submit } = await renderForm([
      {
        fieldId: "file",
        type: "file",
        label: "file",
        _defaultValue: [],
        validation: [{ minItems: 2 }],
      },
    ]);
    expect((await submit()).isValid).toBe(true);
  });
});

describe("visibility conditions", () => {
  const visible = async (value: any, visibility: any, rest: any = {}) => {
    const view = await renderForm([
      text("a", { _defaultValue: value, ...rest }),
      text("b", { visibility: { dependsOn: "a", ...visibility } }),
    ]);
    const shown = !!byId("b");
    view.unmount();
    return shown;
  };

  it("compares numbers in text as numbers", async () => {
    const gt = { condition: "greater_than", value: 18 };
    expect(await visible("9", gt)).toBe(false);
    expect(await visible("100", gt)).toBe(true);
    expect(await visible("", gt)).toBe(false);
    expect(
      await visible("2025-02-01", {
        condition: "less_than",
        value: "2025-10-01",
      })
    ).toBe(true);
  });

  it("matches a numeric option with the text a select stores", async () => {
    expect(await visible("1", { condition: "equals", value: 1 })).toBe(true);
    expect(await visible(1, { condition: "equals", value: "1" })).toBe(true);
    expect(await visible("1", { condition: "not_equals", value: 1 })).toBe(
      false
    );
    expect(await visible("1", { condition: "in", value: [1, 2] })).toBe(true);
    expect(await visible("", { condition: "equals", value: 0 })).toBe(false);
  });

  it("contains needs the whole item of a list", async () => {
    const group = { type: "checkbox", options: ["java", "javascript"] };
    const contains = { condition: "contains", value: "java" };
    expect(await visible(["javascript"], contains, group)).toBe(false);
    expect(await visible(["java"], contains, group)).toBe(true);
    expect(
      await visible(
        ["javascript"],
        { condition: "not_contains", value: "java" },
        group
      )
    ).toBe(true);
    expect(await visible("javascript", contains)).toBe(true);
  });
});

describe("errors on screen", () => {
  it("go away while the user corrects a field that was never blurred", async () => {
    const { submit } = await renderForm([text("a", { required: true })]);
    await submit();
    expect(screen.getByRole("alert")).toBeTruthy();
    type("a", "x");
    await sleep(600);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("go away when another value makes the field optional", async () => {
    const { submit } = await renderForm([
      text("a", { _defaultValue: "yes" }),
      text("b", { required: ({ values }: any) => values.a === "yes" }),
    ]);
    await submit();
    expect(screen.getByRole("alert")).toBeTruthy();
    type("a", "no");
    await sleep(600);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a computed prop that throws falls back to its defaultValue", async () => {
    await renderForm([
      text("a", {
        label: {
          fn: ({ values }: any) => values.missing.length,
          defaultValue: "fallback",
        },
      }),
    ]);
    expect(screen.getByText("fallback")).toBeTruthy();
    fireEvent.focus(byId("a"));
  });
});
