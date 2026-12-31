import { useFormActions, validationEngine } from "@/index";
import { act, fireEvent } from "@testing-library/react";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  byId,
  json,
  renderForm,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";
import { click, error, showSteps, step } from "../release140/steps";

const check = async (value: any, rule: any, values?: any) => {
  const { isValid, message } = await validationEngine.validate(
    value,
    [rule],
    values
  );
  return isValid || message;
};
const is = (dependsOn: any, value: any, condition = "equals") => ({
  dependsOn,
  condition,
  value,
});
const DEBOUNCE = 550;
const leave = (id: string, value?: string) =>
  act(async () => {
    fireEvent.focus(byId(id));
    if (value !== undefined) type(id, value);
    fireEvent.blur(byId(id));
  });
/** Changes a field without entering it and waits for what follows. */
const change = async (id: string, value: string) => {
  type(id, value);
  await sleep(DEBOUNCE);
};

beforeAll(async () => {
  await check("", { minLength: 0 });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a limit that is the value of another field", () => {
  it.each<[any, any, any, any]>([
    [{ minLength: "{{a}}" }, "ab", 3, "Length must be minimum 3 characters."],
    [{ maxLength: "{{a}}" }, "ab", "1", "Length must be maximum 1 characters."],
    [{ min: "{{a}}" }, 9, "10", "Value must be minimum 10."],
    [{ max: "{{a}}" }, "10", 9, "Value must be maximum 9."],
    [{ multipleOf: "{{a}}" }, 7, "5", "Value must be a multiple of 5."],
    [
      { minDate: "{{a}}" },
      "2025-06-05",
      "2025-06-06",
      "Date must be after 2025-06-06.",
    ],
    [
      { maxDate: "{{a}}" },
      "2025-06-07",
      "06/06/2025",
      "Date must be before 06/06/2025.",
    ],
    [{ minItems: "{{a}}" }, ["x"], 2, "Array must contain minimum 2 items."],
    [
      { maxItems: "{{a}}" },
      ["x", "y"],
      1,
      "Array must contain maximum 1 items.",
    ],
  ])("%j", async (rule, value, a, message) => {
    expect(await check(value, rule, { a })).toBe(message);
    // Nothing entered: no limit.
    for (const values of [{ a: "" }, { a: null }, { a: [] }, {}, undefined])
      expect(await check(value, rule, values)).toBe(true);
    // A property that every object has is no field.
    const [name] = Object.keys(rule);
    expect(await check(value, { [name]: "{{toString}}" }, {})).toBe(true);
  });

  it("never passes for a value that is no limit", async () => {
    expect(await check(5, { min: "{{a}}" }, { a: "abc" })).not.toBe(true);
    expect(
      await check("2025-01-01", { minDate: "{{a}}" }, { a: "x" })
    ).not.toBe(true);
    expect(await check(5, { multipleOf: "{{a}}" }, { a: 0 })).not.toBe(true);
  });

  it("still checks the kind of the value, and the other limit", async () => {
    expect(await check("x", { min: "{{a}}" }, {})).toBe(
      "Value must be a number."
    );
    expect(await check(12, { min: "{{a}}", max: 10 }, {})).toBe(
      "Value must be maximum 10."
    );
  });

  it("leaves other texts as they were", async () => {
    expect(await check(4, { min: "5" })).toBe("Value must be minimum 5.");
    expect(await check(6, { min: "5" })).toBe(true);
    expect(await check(6, { min: "{{a}}0" }, { a: 5 })).toBe(
      "Value must be minimum {{a}}0."
    );
    expect(await check("x", { minLength: 2, message: "{{a}}" }, { a: 1 })).toBe(
      "{{a}}"
    );
  });
});

describe("the new rules", () => {
  it.each<[any, any, any]>([
    [{ integer: true }, 1.5, "Value must be a whole number."],
    [{ integer: true }, "1.5", "Value must be a whole number."],
    [{ integer: true }, "x", "Value must be a number."],
    [{ integer: true }, -3, true],
    [{ integer: true }, "5.0", true],
    [{ integer: true, min: 2 }, 1, "Value must be minimum 2."],
    [{ integer: true, message: "Own" }, 0.1, "Own"],
    [{ multipleOf: 5 }, 12, "Value must be a multiple of 5."],
    [{ multipleOf: 5 }, -10, true],
    [{ multipleOf: 5 }, 0, true],
    [{ multipleOf: 0.1 }, 0.3, true],
    [{ multipleOf: 0.1 }, "0.7", true],
    [{ multipleOf: 0.01 }, 1.15, true],
    [{ multipleOf: 0.01 }, 1.155, "Value must be a multiple of 0.01."],
    [{ multipleOf: 0.1 }, 0.30000001, "Value must be a multiple of 0.1."],
    [{ multipleOf: 2 }, 4503599627370497, "Value must be a multiple of 2."],
    [{ integer: true }, "", true],
    [{ multipleOf: 5 }, "", true],
    [{ notEqualTo: "a" }, "a", "Values must not match."],
    [{ notEqualTo: "a" }, "A", true],
    [{ notEqualTo: "a", caseSensitive: false }, "A", "Values must not match."],
    [{ notEqualTo: "" }, "", true],
    [{ type: "notEqualTo", notEqualTo: 5 }, 5, "Values must not match."],
    [
      { notEqualTo: (values: any) => values.old },
      "x",
      "Values must not match.",
    ],
    [{ notEqualTo: "{{old}}" }, "x", "Values must not match."],
    [{ notEqualTo: "{{none}}" }, "x", true],
  ])("%j for %j", async (rule, value, expected) => {
    expect(await check(value, rule, { old: "x" })).toBe(expected);
  });

  it("every step of 0.1, 0.01 and 0.05 passes", async () => {
    for (const [stepSize, digits] of [
      [0.1, 1],
      [0.01, 2],
      [0.05, 2],
    ])
      for (let i = 0; i <= 2000; i++) {
        const value = +(i * stepSize).toFixed(digits);
        expect([value, await check(value, { multipleOf: stepSize })]).toEqual([
          value,
          true,
        ]);
      }
  });

  it("a value that looks like a placeholder is compared as it is", async () => {
    const { submit } = await renderForm([
      text("a", { _defaultValue: "{{b}}" }),
      text("b", { _defaultValue: "x" }),
      text("same", {
        _defaultValue: "{{b}}",
        validation: [{ equalTo: "{{a}}" }],
      }),
      text("other", {
        _defaultValue: "x",
        validation: [{ notEqualTo: "{{a}}" }],
      }),
    ]);
    expect((await submit()).isValid).toBe(true);
  });
});

describe("when", () => {
  const de = is("country", "DE");
  it.each<[any, any, any]>([
    ["a", { minLength: 5 }, "Length must be minimum 5 characters."],
    ["a", { type: "email" }, "Invalid email format."],
    ["a", { pattern: "b" }, "Pattern validation failed."],
    ["a b", { type: "url" }, "Invalid URL format"],
    ["", { type: "required" }, "This field is required."],
    ["a", { equalTo: "b" }, "Values do not match."],
    ["a", { notEqualTo: "a" }, "Values must not match."],
    ["a", { custom: () => false }, "Custom validation failed."],
    ["a", { custom: async () => false }, "Custom validation failed."],
    [["x"], { minItems: 2, message: "Own" }, "Own"],
  ])("decides whether %j has to pass %j", async (value, rule, message) => {
    const run = (when: any, country?: any) =>
      check(value, { ...rule, when }, { country });
    expect(await run(de, "DE")).toBe(message);
    expect(await run(de, "FR")).toBe(true);
    // Nothing chosen: no condition on it holds.
    expect(await run(de)).toBe(true);
    expect(await run({ not: de })).toBe(message);
    expect(await run({ and: [de, is("country", "D", "contains")] }, "DE")).toBe(
      message
    );
    expect(await run({ or: [de, is("country", "FR")] }, "FR")).toBe(message);
    expect(await run({ or: [de, is("country", "FR")] }, "IT")).toBe(true);
  });

  it.each([
    true,
    false,
    null,
    "country",
    {},
    [],
    { and: [] },
    { not: {} },
    { fn: () => false },
    { dependsOn: "country" },
    is("country", "DE", "is"),
    { dependsOn: {}, condition: "equals", value: "x" },
  ])("the rule applies if it can't be told: %j", async (when) => {
    expect(await check("a", { minLength: 5, when }, { country: "x" })).toBe(
      "Length must be minimum 5 characters."
    );
  });

  it("the rule applies if there are no values at all", async () => {
    expect(await check("a", { minLength: 5, when: de })).toBe(
      "Length must be minimum 5 characters."
    );
  });

  it("works together with a limit from another field", async () => {
    const rule = { min: "{{low}}", when: de };
    expect(await check(1, rule, { country: "DE", low: 2 })).toBe(
      "Value must be minimum 2."
    );
    expect(await check(1, rule, { country: "FR", low: 2 })).toBe(true);
  });
});

describe("custom with dependsOn", () => {
  it("gets the listed values, and nothing else", async () => {
    const custom = vi.fn((_value: any, _values?: any) => true);
    const values = { a: 1, b: 2, secret: 3 };
    await check("x", { custom, dependsOn: ["a", "none"] }, values);
    await check("x", { custom, dependsOn: "b" }, values);
    expect(custom.mock.calls).toEqual([
      ["x", { a: 1, none: undefined }],
      ["x", { b: 2 }],
    ]);
  });

  it("without it the function is called as before", async () => {
    let received: unknown[] = [];
    function custom(value: string, length = 2) {
      // eslint-disable-next-line prefer-rest-params
      received = [...arguments];
      return value.length === length;
    }
    expect(await check("ab", { custom }, { a: 1 })).toBe(true);
    expect(received).toEqual(["ab"]);
    const when = is("a", 1);
    expect(await check("ab", { custom, when }, { a: 1 })).toBe(true);
    expect(received).toEqual(["ab"]);
  });

  it("the same function with other values is asked again", async () => {
    const custom = (_: any, values: any) => Object.keys(values).join() === "a";
    const values = { a: 1, b: 1 };
    expect(await check("x", { custom, dependsOn: "a" }, values)).toBe(true);
    expect(await check("x", { custom, dependsOn: "b" }, values)).not.toBe(true);
  });

  it("a submit asks a slow one again only if its values changed", async () => {
    const calls: any[] = [];
    const { onSubmit } = await renderForm([
      text("a", { _defaultValue: "1" }),
      text("b"),
      text("slow", {
        _defaultValue: "x",
        validation: [
          {
            custom: async (_: any, { a }: any) => {
              calls.push(a);
              await new Promise((resolve) => setTimeout(resolve, 60));
              return true;
            },
            dependsOn: ["a"],
          },
        ],
      }),
    ]);
    await act(async () => void fireEvent.submit(byId("a").closest("form")));
    type("b", "1"); // first repetition: everything is asked once more
    await sleep(80);
    type("b", "2"); // nothing new for the rule
    await sleep(200);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(["1", "1"]);
    onSubmit.mockClear();
    calls.length = 0;
    await act(async () => void fireEvent.submit(byId("a").closest("form")));
    type("a", "2");
    await sleep(200);
    expect(onSubmit.mock.calls[0]).toEqual([
      { a: "2", b: "2", slow: "x" },
      true,
    ]);
    expect(calls).toEqual(["1", "2"]);
  });
});

describe("a change of a value that a rule uses", () => {
  const LATE = "Date must be after 2025-06-06.";
  const end = (rest: any = {}) =>
    text("end", { validation: [{ minDate: "{{start}}" }], ...rest });

  it.each<[string, any, string, string]>([
    ["a limit", { max: "{{by}}" }, "5", "4"],
    ["notEqualTo", { notEqualTo: "{{by}}" }, "4", "5"],
    ["when", { pattern: "^x", when: is("by", "4") }, "5", "4"],
    ["a list in when", { pattern: "^x", when: is(["by"], "4") }, "5", "4"],
    ["when, nested", { pattern: "^x", when: { not: is("by", "5") } }, "5", "4"],
    [
      "dependsOn",
      { custom: (_: any, { by }: any) => by !== "4", dependsOn: "by" },
      "5",
      "4",
    ],
  ])("checks a field again: %s", async (_, rule, good, bad) => {
    await renderForm([
      text("by", { _defaultValue: good }),
      text("a", {
        _defaultValue: "5",
        validation: [{ ...rule, message: "no" }],
      }),
      text("untouched", {
        _defaultValue: "5",
        validation: [{ ...rule, message: "no" }],
      }),
    ]);
    await leave("a");
    expect(error("a")).toBeUndefined();
    await change("by", bad);
    expect(error("a")).toBe("no");
    expect(error("untouched")).toBeUndefined();
    await change("by", good);
    expect(error("a")).toBeUndefined();
  });

  it("counts a submit as a check, but not a skipped one", async () => {
    const Ask = () => {
      const { validateField } = useFormActions();
      return (
        <button
          type="button"
          onClick={() => validateField("end", "2025-01-01")}
        >
          Ask
        </button>
      );
    };
    const { submit } = await renderForm([
      text("start"),
      end({ _defaultValue: "2025-01-01" }),
      { fieldId: "c", type: "container", as: Ask, fields: [text("x")] },
    ]);
    await click("Ask");
    await change("start", "2025-06-06");
    expect(error("end")).toBeUndefined();
    await change("start", "");
    expect((await submit()).isValid).toBe(true);
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
  });

  it("counts a check that the app asked for while the user is in the field", async () => {
    const Ask = () => {
      const { validateField } = useFormActions();
      return (
        <button
          type="button"
          onClick={() => validateField("end", "2025-01-01")}
        >
          Ask
        </button>
      );
    };
    await renderForm([
      text("start"),
      end({ _defaultValue: "2025-01-01" }),
      { fieldId: "c", type: "container", as: Ask, fields: [text("x")] },
    ]);
    fireEvent.focus(byId("end"));
    await click("Ask");
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
  });

  it("goes on after an error of a submit was corrected", async () => {
    const { submit } = await renderForm([
      text("start", { _defaultValue: "2025-06-06" }),
      end({ _defaultValue: "2025-01-01" }),
    ]);
    expect((await submit()).isValid).toBe(false);
    await change("end", "2025-07-07");
    expect(error("end")).toBeUndefined();
    await change("start", "2025-08-08");
    expect(error("end")).toBe("Date must be after 2025-08-08.");
  });

  it("checks a field once whose rule looks at its own value", async () => {
    const custom = vi.fn((_value: any, _values?: any) => true);
    await renderForm([
      text("a", { validation: [{ custom, dependsOn: ["a"] }] }),
    ]);
    await leave("a", "1");
    await sleep(DEBOUNCE);
    custom.mockClear();
    await change("a", "2");
    expect(custom.mock.calls).toEqual([["2", { a: "2" }]]);
  });

  it("follows validateFieldsOnBlur: false", async () => {
    await renderForm([text("start"), end()], {
      options: { validateFieldsOnBlur: false },
    });
    await change("end", "2025-01-01");
    expect(error("end")).toBeUndefined();
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
  });

  it("two fields that refer to each other are checked once each", async () => {
    const calls: string[] = [];
    const watch = (name: string, dependsOn: string) => ({
      custom: (value: any, values: any) => {
        calls.push(name);
        return value !== values[dependsOn];
      },
      dependsOn,
    });
    await renderForm([
      text("a", { _defaultValue: "1", validation: [watch("a", "b")] }),
      text("b", { _defaultValue: "2", validation: [watch("b", "a")] }),
    ]);
    await leave("a");
    await leave("b");
    calls.length = 0;
    await change("a", "2");
    await sleep(DEBOUNCE);
    expect(calls.sort()).toEqual(["a", "b"]);
    expect([error("a"), error("b")]).toEqual([
      "Custom validation failed.",
      "Custom validation failed.",
    ]);
  });

  it("works with a computed validation", async () => {
    await renderForm([
      text("start"),
      end({
        _defaultValue: "2025-01-01",
        validation: { fn: () => [{ minDate: "{{start}}" }] },
      }),
    ]);
    await leave("end");
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
  });

  it("works in groups, and leaves out what is hidden or disabled", async () => {
    const off = is("off", "yes");
    const nested = (id: string, group: any, rest: any = {}) => ({
      fieldId: `${id}-group`,
      type: "group",
      ...group,
      fields: [
        {
          ...end({ _defaultValue: "2025-01-01", ...rest }),
          fieldId: id,
        },
      ],
    });
    const { submit, onSubmit } = await renderForm([
      text("start"),
      text("off"),
      nested("open", {}),
      nested("in-hidden", { visibility: { not: off } }),
      nested("in-disabled", { disabled: off }),
      nested("disabled", {}, { disabled: off }),
      nested("hidden", {}, { visibility: { not: off } }),
    ]);
    expect((await submit()).isValid).toBe(true);
    await change("off", "yes");
    await change("start", "2025-06-06");
    const errorsOf = () =>
      ["open", "in-disabled", "disabled"].filter((id) => error(id));
    expect(errorsOf()).toEqual(["open"]);
    onSubmit.mockClear();
    expect((await submit()).isValid).toBe(false);
    type("open", "2025-07-07");
    expect((await submit()).isValid).toBe(true);
  });

  it("a reset forgets the checks and the running ones", async () => {
    await renderForm([
      text("start"),
      end({ _defaultValue: "2025-01-01" }),
      { fieldId: "r", type: "button", buttonType: "reset", text: "Reset" },
    ]);
    await leave("end");
    type("start", "2025-06-06");
    await click("Reset");
    await sleep(DEBOUNCE);
    expect(error("end")).toBeUndefined();
    await change("start", "2025-06-06");
    expect(error("end")).toBeUndefined();
  });

  it("drops the answer for the value from before", async () => {
    const answers: ((isValid: boolean) => void)[] = [];
    await renderForm([
      text("by", { _defaultValue: "1" }),
      text("a", {
        _defaultValue: "x",
        validation: [
          {
            custom: () =>
              new Promise<boolean>((resolve) => answers.push(resolve)),
            dependsOn: ["by"],
          },
        ],
      }),
    ]);
    await leave("a");
    await change("by", "2");
    expect(answers).toHaveLength(2);
    await act(async () => answers[1](true));
    await act(async () => answers[0](false));
    expect(error("a")).toBeUndefined();
  });

  it("works across steps", async () => {
    await showSteps([
      step("one", [end()]),
      step("two", [
        text("start"),
        text("later", { validation: [{ max: "{{start}}" }] }),
      ]),
      step("three", [text("c")]),
    ]);
    type("end", "2025-01-01");
    await click("Next");
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
    expect(error("later")).toBeUndefined();
    await click("Back");
    await click("Next");
    expect(byId("start").closest("[hidden]")).toBeTruthy();
    type("end", "2025-07-07");
    await click("Next");
    expect(byId("start").closest("[hidden]")).toBeNull();
  });

  it("works for the choice in a gridview", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json([{ value: "a", label: "Apple" }]))
    );
    const { submit } = await renderForm([
      text("no"),
      {
        fieldId: "g",
        type: "gridview",
        label: "g",
        _defaultValue: "a",
        dynamicOptions: { endpoint: "/rule-values", fetchOnInit: true },
        validation: [{ notEqualTo: "{{no}}", message: "taken" }],
      },
    ]);
    expect((await submit()).isValid).toBe(true);
    await change("no", "a");
    expect(error("g")).toBe("taken");
  });

  it("works with validateForm for some fields", async () => {
    let result: any;
    const Ask = () => {
      const { validateForm } = useFormActions();
      return (
        <button
          type="button"
          onClick={async () => {
            result = await validateForm(undefined as any, ["end"]);
          }}
        >
          Ask
        </button>
      );
    };
    await renderForm([
      text("start"),
      end({ _defaultValue: "2025-01-01" }),
      { ...end({ _defaultValue: "2025-01-01" }), fieldId: "other" },
      { fieldId: "c", type: "container", as: Ask, fields: [text("x")] },
    ]);
    await click("Ask");
    expect(result).toBe(true);
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
    expect(error("other")).toBeUndefined();
    await click("Ask");
    expect(result).toBe(false);
  });

  it("a malformed rule stops nothing else", async () => {
    const odd = { type: { toString: 1, valueOf: 1 } };
    await renderForm([
      text("start"),
      end({ _defaultValue: "2025-01-01" }),
      text("odd", { validation: [odd, null, "x"], _defaultValue: "" }),
    ]);
    await leave("odd");
    await leave("end");
    await change("start", "2025-06-06");
    expect(error("end")).toBe(LATE);
  });
});

describe("rules of the app with the same names", () => {
  const names = ["integer", "multipleOf", "notEqualTo", "mine", "length"];
  it.each(names)("%s wins and gets its options untouched", async (name) => {
    const before = validationEngine.strategyFor({ type: name });
    const validate = vi.fn((..._: any[]) => ({
      isValid: false,
      message: "app",
    }));
    validationEngine.registerStrategy(name, { validate });
    try {
      const rule = {
        type: name,
        when: is("a", "never"),
        dependsOn: ["a"],
        min: "{{a}}",
        notEqualTo: "{{a}}",
        integer: true,
      };
      const values = { a: "1" };
      expect(await check("x", rule, values)).toBe("app");
      expect(validate).toHaveBeenCalledWith("x", rule, values);
      expect(validate.mock.calls[0][1]).toBe(rule);
      // Its options are its own business, so nothing is checked for them.
      validate.mockClear();
      await renderForm([
        text("a"),
        text("b", { _defaultValue: "x", validation: [rule] }),
      ]);
      await leave("b");
      await change("a", "2");
      expect(validate).toHaveBeenCalledTimes(1);
    } finally {
      validationEngine.registerStrategy(name, before as any);
    }
  });

  it("still gets the filled in equalTo, as before", async () => {
    const validate = vi.fn((..._: any[]) => ({ isValid: true }));
    validationEngine.registerStrategy("mine2", { validate });
    const { submit } = await renderForm([
      text("a", { _defaultValue: "1" }),
      text("b", {
        _defaultValue: "2",
        validation: [{ type: "mine2", equalTo: "{{a}}" }],
      }),
    ]);
    await submit();
    expect(validate.mock.calls[0][1]).toEqual({ type: "mine2", equalTo: "1" });
  });
});
