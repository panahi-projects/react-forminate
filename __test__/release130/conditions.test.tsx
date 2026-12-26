import { render } from "@testing-library/react";
import React, { Profiler } from "react";
import { describe, expect, it } from "vitest";
import { DynamicForm, FormProvider, validateSchema } from "@/index";
import { DynamicFormField } from "@/components/DynamicFormField";
import { evaluateCondition } from "@/utils";
import {
  byId,
  renderForm,
  schema,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

const is = (dependsOn: any, value: unknown, condition = "equals") => ({
  dependsOn,
  condition,
  value,
});
const YES = is("a", 1);
const NO = is("a", 2);
const BAD = { dependsOn: "a" };

describe("evaluateCondition", () => {
  it.each<[string, any, boolean | undefined]>([
    ["a single one", YES, true],
    ["and", { and: [YES, NO] }, false],
    ["or", { or: [NO, YES] }, true],
    ["not", { not: NO }, true],
    ["nested", { and: [YES, { or: [NO, { not: NO }] }] }, true],
    ["not, of a field without a value", { not: is("b", 1) }, true],
    ["not_equals, of a field without a value", is("b", 1, "not_equals"), false],
    // A mistake must not turn into a yes or a no on its way up.
    ["no known shape", BAD, undefined],
    ["an unknown operator", is("a", 1, "eq"), undefined],
    ["an unknown operator, no value yet", is("b", 1, "eq"), undefined],
    ["not of a mistake", { not: BAD }, undefined],
    ["a mistake that matters", { and: [YES, BAD] }, undefined],
    ["a mistake that does not matter", { and: [BAD, NO] }, false],
    ["the same in or", { or: [BAD, YES] }, true],
    ["an empty list", { and: [] }, undefined],
    ["no list", { or: YES }, undefined],
    ["two operators", { and: [YES], or: [NO] }, undefined],
    ["text in it", { and: ["a"] }, undefined],
    ["nothing", null, undefined],
  ])("%s", (_, condition, expected) => {
    expect(evaluateCondition(condition, { a: 1 })).toBe(expected);
  });

  it("looks only at the fields that decide the result", () => {
    const reads = new Set<string | undefined>();
    const condition = { or: [is("a", 1), is("b", 1), is(["c", "d"], 1)] };
    evaluateCondition(condition, { a: 1 }, reads);
    expect([...reads]).toEqual(["a"]);
    evaluateCondition(condition, { a: 0 }, reads);
    expect([...reads]).toEqual(["a", "b", "c", "d"]);
  });

  it("ends for a condition that contains itself, or never seems to end", () => {
    const self: any = { and: [] };
    self.and.push(self, self);
    expect(evaluateCondition(self, {})).toBeUndefined();
    const deep = JSON.parse(
      '{"not":'.repeat(50_000) + JSON.stringify(YES) + "}".repeat(50_000)
    );
    expect(evaluateCondition(deep, { a: 1 })).toBeUndefined();
  });
});

const flags = (rest: any) => [
  text("a"),
  text("b"),
  text("x", { validation: [{ minLength: 3 }], ...rest }),
];

describe("conditions of a field", () => {
  const both = { and: [is("a", "1"), is("b", "1")] };

  it("disabled follows a nested condition, and is not validated", async () => {
    const { submit } = await renderForm(
      flags({ disabled: both, required: true })
    );
    expect(byId("x").disabled).toBe(false);
    expect((await submit()).isValid).toBe(false);
    type("a", "1");
    expect(byId("x").disabled).toBe(false);
    type("b", "1");
    expect(byId("x").disabled).toBe(true);
    expect((await submit()).isValid).toBe(true);
    type("b", "2");
    expect(byId("x").disabled).toBe(false);
  });

  it("required follows a nested condition", async () => {
    const { submit, container } = await renderForm(flags({ required: both }));
    expect((await submit()).isValid).toBe(true);
    type("a", "1");
    type("b", "1");
    expect(byId("x").getAttribute("aria-required")).toBe("true");
    expect(container.textContent).toContain("*");
    expect((await submit()).isValid).toBe(false);
    expect(byId("x-error")).toBeTruthy();
    // Its error goes with the condition.
    type("b", "2");
    await sleep(600);
    expect(byId("x-error")).toBeNull();
    expect((await submit()).isValid).toBe(true);
  });

  it("a hidden field does not block the submit", async () => {
    const { submit } = await renderForm(
      flags({ visibility: both, required: true })
    );
    expect(byId("x")).toBeNull();
    expect((await submit()).isValid).toBe(true);
    type("a", "1");
    type("b", "1");
    expect(byId("x")).toBeTruthy();
    expect((await submit()).isValid).toBe(false);
  });

  it("works two levels deep, and on the parent", async () => {
    const { submit } = await renderForm([
      text("a"),
      {
        fieldId: "c",
        type: "container",
        as: "div",
        disabled: is("a", "off"),
        fields: [
          {
            fieldId: "g",
            type: "group",
            as: "div",
            label: "g",
            fields: [
              text("x", { required: { not: is("a", "opt") } }),
              text("y", { visibility: { or: [is("a", "y"), is("x", "y")] } }),
            ],
          },
        ],
      },
    ]);
    expect((await submit()).isValid).toBe(false);
    type("a", "opt");
    expect((await submit()).isValid).toBe(true);
    expect(byId("y")).toBeNull();
    type("x", "y");
    expect(byId("y")).toBeTruthy();
    type("a", "off");
    expect(byId("x").disabled).toBe(true);
    expect((await submit()).isValid).toBe(true);
  });

  it("a computed prop can return a condition", async () => {
    await renderForm(flags({ disabled: { fn: () => is("a", "1") } }));
    type("a", "1");
    expect(byId("x").disabled).toBe(true);
  });

  it("a malformed one leaves the field shown, required and enabled", async () => {
    const bad = { and: [is("a", "1", "eq")] };
    const { submit } = await renderForm(
      flags({ visibility: bad, required: bad, disabled: bad })
    );
    expect(byId("x").disabled).toBe(false);
    expect((await submit()).isValid).toBe(false);
  });

  it("an unknown operator hides the field, as before", async () => {
    await renderForm(flags({ visibility: is("a", "1", "eq") }));
    type("a", "1");
    expect(byId("x")).toBeNull();
  });

  it("booleans and functions work as before", async () => {
    const { submit } = await renderForm([
      text("a"),
      text("t", { disabled: true, required: true }),
      text("f", { disabled: false, required: false }),
      text("fn", { required: ({ values }: any) => values.a === "1" }),
    ]);
    expect(byId("t").disabled).toBe(true);
    expect(byId("f").disabled).toBe(false);
    expect((await submit()).isValid).toBe(true);
    type("a", "1");
    expect((await submit()).isValid).toBe(false);
  });

  it("survives a condition that contains itself, built anew on each render", () => {
    const make = () => {
      const self: any = { and: [is("a", "")] };
      self.and.push(self);
      return schema(
        flags({ visibility: { not: self }, required: self, disabled: self })
      );
    };
    const { rerender } = render(<DynamicForm formData={make()} />);
    rerender(<DynamicForm formData={make()} />);
    type("a", "x");
    rerender(<DynamicForm formData={make()} />);
    expect(byId("x").disabled).toBe(false);
  });
});

describe("render count", () => {
  const renders: Record<string, number> = {};
  const show = async (fields: any[]) => {
    render(
      <FormProvider formSchema={schema(fields)}>
        {fields.map((field) => (
          <div key={field.fieldId}>
            <Profiler
              id={field.fieldId}
              onRender={(id) => (renders[id] = (renders[id] ?? 0) + 1)}
            >
              <DynamicFormField {...field} />
            </Profiler>
          </div>
        ))}
      </FormProvider>
    );
    await sleep(20);
    for (const id in renders) delete renders[id];
  };

  it.each(["visibility", "disabled", "required"])(
    "%s re-renders the field for what its condition uses, and no other",
    async (prop) => {
      await show([
        text("a"),
        text("b"),
        text("c"),
        text("other"),
        text("x", { [prop]: { or: [is("a", "1"), { not: is("b", "1") }] } }),
      ]);
      type("c", "1");
      expect(renders).toEqual({ c: 1 });
      type("b", "1");
      expect(renders).toEqual({ c: 1, b: 1, x: 1 });
      type("a", "1");
      expect(renders).toEqual({ c: 1, b: 1, a: 1, x: 2 });
    }
  );

  it("a nested condition does not re-render the other fields of the group", async () => {
    const seen: string[] = [];
    const Sibling = ({ fieldId }: any) => {
      seen.push(fieldId);
      return null;
    };
    const { registerField } = await import("@/index");
    registerField("sibling", Sibling);
    await renderForm([
      text("a"),
      {
        fieldId: "g",
        type: "group",
        as: "div",
        label: "g",
        fields: [
          { fieldId: "s", type: "sibling" },
          text("x", { required: { and: [is("a", "1")] } }),
        ],
      },
    ]);
    seen.length = 0;
    type("a", "1");
    expect(byId("x").getAttribute("aria-required")).toBe("true");
    expect(seen).toEqual([]);
  });
});

describe("validateSchema: conditions", () => {
  const issues = (rest: any, options?: any) =>
    validateSchema({ ...schema(flags(rest)), options });
  const paths = (rest: any, options?: any) =>
    issues(rest, options).map(({ severity, path }) => `${severity} ${path}`);
  const at = "fields[2]";

  it.each(["visibility", "disabled", "required"])("in %s", (prop) => {
    const p = `error ${at}.${prop}`;
    const check = (condition: any) => paths({ [prop]: condition });
    expect(check({ and: [is("a", 1), { not: is(["a", "b"], 1) }] })).toEqual(
      []
    );
    expect(check(BAD)).toEqual([p]);
    expect(check({})).toEqual([p]);
    expect(check(is("a", 1, "eq"))).toEqual([`${p}.condition`]);
    expect(check(is("zz", 1))).toEqual([`${p}.dependsOn`]);
    expect(check({ or: [is("a", 1, "eq"), is("zz", 1), BAD, "a"] })).toEqual([
      `${p}.or[0].condition`,
      `${p}.or[1].dependsOn`,
      `${p}.or[2]`,
      `${p}.or[3]`,
    ]);
    expect(check({ not: { and: [] } })).toEqual([`${p}.not.and`]);
    expect(check({ or: [is("a", 1)], and: [is("a", 1)] })).toEqual([p]);
    expect(check({ ...is("a", 1), and: [] })).toEqual([
      `warning ${at}.${prop}`,
    ]);
    expect(check({ and: [is("a", 1)], value: 1 })).toEqual([
      `warning ${at}.${prop}`,
    ]);
    const self: any = { and: [] };
    self.and.push(self, self);
    expect(check(self)).toHaveLength(1);
  });

  it("says what a mistake does", () => {
    const message = (rest: any) => issues(rest)[0].message;
    expect(message({ required: BAD })).toContain("always required");
    expect(message({ disabled: BAD })).toContain("never disabled");
    expect(message({ visibility: BAD })).toContain("always shown");
    expect(message({ visibility: is("a", 1, "eq") })).toContain("never shown");
  });

  it("in options.submit", () => {
    const p = "error options.submit.disabled";
    const check = (disabled: any) => paths({}, { submit: { disabled } });
    expect(check(true)).toEqual([]);
    expect(check({ fn: () => true, dependsOn: ["a"] })).toEqual([]);
    expect(check({ not: is("a", 1) })).toEqual([]);
    expect(check({ fn: "x" })).toEqual([`${p}.fn`]);
    expect(check({ fn: () => true, dependsOn: ["zz"] })).toEqual([
      `${p}.dependsOn`,
    ]);
    expect(check(is("zz", 1))).toEqual([`${p}.dependsOn`]);
    expect(check({ not: is("zz", 1) })).toEqual([`${p}.not.dependsOn`]);
    expect(check({})).toEqual([p]);
  });

  it("the other new options", () => {
    expect(
      paths(
        {
          debounce: "1",
          dynamicOptions: { endpoint: "/x", status: { emptyTxt: "" } },
        },
        {
          debounce: -1,
          submit: { loadingTxt: "x" },
          dynamicOptionsStatus: { errorText: {} },
        }
      ).sort()
    ).toEqual([
      "error options.dynamicOptionsStatus.errorText",
      "warning fields[2].debounce",
      "warning fields[2].dynamicOptions.status.emptyTxt",
      "warning options.debounce",
      "warning options.submit.loadingTxt",
    ]);
  });
});
