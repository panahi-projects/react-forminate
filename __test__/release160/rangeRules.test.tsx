import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byId, schema, sleep, text, type } from "../hotfix111/helpers";
import { click, error, form, step, wizard } from "../release140/steps";

const RULES = "@/helpers/validation/rangeValidation";
let lib: typeof import("@/index");
let requests: number;
/** Lets the requests for the rules succeed, or fail, and waits for the result. */
let arrive: () => Promise<void>;
let fail: () => Promise<void>;
let restore: () => void;
const log = vi.spyOn(console, "error");

/** A library that has loaded nothing yet, with the range rules held back. */
beforeEach(async () => {
  vi.resetModules();
  requests = 0;
  let isOffline = false;
  let settle = () => {};
  const held = new Promise<void>((resolve) => (settle = resolve));
  vi.doMock(RULES, async () => {
    requests++;
    await held;
    if (isOffline) throw new Error("offline");
    return vi.importActual(RULES);
  });
  lib = await import("@/index");
  const finish = async (offline: boolean) => {
    isOffline = offline;
    settle();
    await sleep(50);
  };
  arrive = () => finish(false);
  fail = () => finish(true);
  restore = () => (isOffline = false);
});
afterEach(() => log.mockReset());

const short = (rest: any = {}) =>
  text("a", { validation: [{ minLength: 3 }], ...rest });
const show = (fields: any[], options?: any) => {
  const onSubmit = vi.fn();
  render(
    <lib.DynamicForm
      formData={schema(fields, { options })}
      onSubmit={onSubmit}
    />
  );
  return onSubmit;
};
const submit = () => act(async () => void fireEvent.submit(form()));
const blur = (id: string) =>
  act(async () => {
    fireEvent.focus(byId(id));
    fireEvent.blur(byId(id));
  });

describe("while the range rules are loading", () => {
  it.each<[any, any, string]>([
    [{ minLength: 3 }, "ab", "Length must be minimum 3 characters."],
    [
      { type: "length", maxLength: 1 },
      12,
      "Length must be maximum 1 characters.",
    ],
    [{ min: 5 }, "4", "Value must be minimum 5."],
    [{ max: 5 }, "x", "Value must be a number."],
    [{ minDate: "2025-06-06" }, "2025-06-05", "Date must be after 2025-06-06."],
    [{ minItems: 2 }, ["x"], "Array must contain minimum 2 items."],
    [{ maxItems: 1, message: "Own" }, ["x", "y"], "Own"],
    [{ equalTo: "b" }, "a", "Values do not match."],
  ])(
    "%j has no answer, then the same as ever",
    async (rule, value, message) => {
      const done = vi.fn();
      void lib.validationEngine.validate(value, [rule]).then(done);
      await sleep(20);
      expect(done).not.toHaveBeenCalled();
      await arrive();
      expect(done).toHaveBeenCalledWith({ isValid: false, message });
    }
  );

  it.each<[any]>([
    [{ type: "email", when: { not: { and: [] } } }],
    [{ custom: () => false, dependsOn: "b" }],
    [{ notEqualTo: "{{b}}" }],
    [{ integer: true }],
  ])("a rule with other values has no answer either: %j", async (rule) => {
    log.mockImplementation(() => {});
    const done = vi.fn();
    void lib.validationEngine.validate("x", [rule], { b: "x" }).then(done);
    await sleep(20);
    expect(done).not.toHaveBeenCalled();
    await fail();
    expect(done.mock.calls[0][0].isValid).toBe(false);
  });

  it("holds a submit, which runs once", async () => {
    const onSubmit = show([short({ _defaultValue: "ab" })]);
    await submit();
    await submit();
    await sleep(20);
    expect(onSubmit).not.toHaveBeenCalled();
    await arrive();
    expect(onSubmit.mock.calls).toEqual([[{ a: "ab" }, false]]);
    expect(error("a")).toBe("Length must be minimum 3 characters.");
  });

  it("submits the value that was typed meanwhile", async () => {
    const onSubmit = show([short({ _defaultValue: "ab" })]);
    await submit();
    type("a", "abc");
    await arrive();
    expect(onSubmit.mock.calls).toEqual([[{ a: "abc" }, true]]);
    expect(error("a")).toBeUndefined();
  });

  it("writes no error into a form that was reset", async () => {
    show([
      short({ _defaultValue: "ab" }),
      { fieldId: "r", type: "button", buttonType: "reset", text: "Reset" },
    ]);
    await sleep(50);
    await submit();
    await click("Reset");
    await arrive();
    expect(error("a")).toBeUndefined();
  });

  it("ignores the outdated answer of a blur", async () => {
    show([short({ _defaultValue: "ab" })]);
    await blur("a");
    type("a", "abc");
    await blur("a");
    await arrive();
    expect(error("a")).toBeUndefined();
  });

  it("keeps the order of the rules: the first error wins", async () => {
    const onSubmit = show([
      short({
        _defaultValue: "ab",
        validation: [
          { minLength: 3, message: "short" },
          { pattern: "^x", message: "pattern" },
        ],
      }),
      text("b", {
        _defaultValue: "ab",
        validation: [
          { pattern: "^x", message: "pattern" },
          { minLength: 3, message: "short" },
        ],
      }),
    ]);
    // An earlier rule that fails needs no other.
    await blur("b");
    expect(error("b")).toBe("pattern");
    await blur("a");
    expect(error("a")).toBeUndefined();
    await submit();
    await arrive();
    expect(onSubmit.mock.lastCall![1]).toBe(false);
    expect([error("a"), error("b")]).toEqual(["short", "pattern"]);
  });

  it('holds "Next"', async () => {
    const onSubmit = show([
      wizard([step("one", [short()]), step("two", [text("b")])]),
    ]);
    await waitFor(() => expect(form()).toHaveAttribute("aria-busy", "false"));
    const progress = () => byId("wizard").querySelector("p").textContent;
    type("a", "ab");
    await click("Next");
    await sleep(20);
    expect(progress()).toBe("Step 1 of 2");
    await arrive();
    expect(progress()).toBe("Step 1 of 2");
    expect(error("a")).toBe("Length must be minimum 3 characters.");
    type("a", "abc");
    await click("Next");
    expect(progress()).toBe("Step 2 of 2");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("when the range rules can't be loaded", () => {
  it("accepts no value, says so and tries again at the next check", async () => {
    log.mockImplementation(() => {});
    const fields = ["a", "b", "c"].map((id) =>
      text(id, { _defaultValue: "abc", validation: [{ minLength: 3 }] })
    );
    const onSubmit = show([...fields, short({ fieldId: "d", required: true })]);
    await submit();
    await fail();
    expect(onSubmit.mock.lastCall![1]).toBe(false);
    expect(error("a")).toBe("Invalid value");
    expect(error("c")).toBe("Invalid value");
    expect(error("d")).toBe("This field is required.");
    expect(log).toHaveBeenCalledTimes(3);
    // One request, although each of the fields has to report.
    expect(requests).toBe(1);

    restore();
    type("d", "abc");
    await submit();
    await sleep(50);
    expect(onSubmit.mock.lastCall![1]).toBe(true);
    expect(error("a")).toBeUndefined();
    expect(requests).toBe(2);
  });

  it("leaves no unhandled rejection behind when nothing was checked", async () => {
    show([short()]);
    fireEvent.focus(byId("a"));
    // Vitest fails the run for an unhandled rejection.
    await fail();
    expect(requests).toBe(1);
    expect(log).not.toHaveBeenCalled();
    expect(error("a")).toBeUndefined();
  });
});

describe("when the range rules are requested", () => {
  const focused = async (fields: any[]) => {
    show(fields);
    await sleep(20);
    const onMount = requests;
    fireEvent.focus(form().querySelector("input")!);
    await sleep(20);
    fireEvent.focus(form().querySelector("input")!);
    return [onMount, requests];
  };

  it("with the first focus in a form that is ready at once", async () => {
    expect(await focused([text("q"), short()])).toEqual([0, 1]);
  });

  it("with the field types that a form has to load anyway", async () => {
    expect(
      await focused([
        text("q"),
        { fieldId: "g", type: "group", fields: [short()] },
      ])
    ).toEqual([1, 1]);
  });

  it("also for any rule that looks at other values", async () => {
    const when = { dependsOn: "b", condition: "equals", value: "1" };
    expect(
      await focused([text("q", { validation: [{ type: "email", when }] })])
    ).toEqual([0, 1]);
  });

  it("never in a form without such a rule", async () => {
    expect(
      await focused([
        text("q", {
          required: true,
          validation: [{ pattern: "x" }, { type: "email" }, { type: "nope" }],
        }),
        { fieldId: "g", type: "group", fields: [text("b")] },
      ])
    ).toEqual([0, 0]);
  });

  it("with the first check if the rules are computed", async () => {
    const validation = { fn: () => [{ minLength: 3 }] };
    expect(await focused([short({ _defaultValue: "ab", validation })])).toEqual(
      [0, 0]
    );
    fireEvent.blur(byId("a"));
    await arrive();
    expect(requests).toBe(1);
    expect(error("a")).toBe("Length must be minimum 3 characters.");
  });

  it("never throws for malformed rules", async () => {
    const odd = { type: { toString: 1, valueOf: 1 } };
    for (const validation of [odd, "min", [null], ["min"], [odd]]) {
      expect(await focused([text("q", { validation })])).toEqual([0, 0]);
      cleanup();
    }
    expect(log).not.toHaveBeenCalled();
  });

  it("not for a rule that the app replaced", async () => {
    const validate = vi.fn(() => ({ isValid: false, message: "mine" }));
    lib.validationEngine.registerStrategy("length", { validate });
    expect(await focused([short({ _defaultValue: "abc" })])).toEqual([0, 0]);
    await blur("a");
    expect(error("a")).toBe("mine");
    expect(validate).toHaveBeenCalledTimes(1);
    expect(requests).toBe(0);
  });
});

it("a rule of the app with an equalTo is still checked again", async () => {
  lib.validationEngine.registerStrategy("mine", {
    validate: (value, rule) => ({
      isValid: value === rule.equalTo,
      message: "mine",
    }),
  });
  show([
    text("a", { _defaultValue: "1" }),
    text("b", {
      _defaultValue: "1",
      validation: [{ type: "mine", equalTo: "{{a}}" }],
    }),
  ]);
  await blur("b");
  expect(error("b")).toBeUndefined();
  await arrive();
  type("a", "2");
  await sleep(550);
  expect(error("b")).toBe("mine");
});

it("a built-in rule can still be used by a strategy of the app", async () => {
  const length = lib.validationEngine.strategyFor({ type: "length" })!;
  lib.validationEngine.registerStrategy("code", {
    validate: async (value, rule) => {
      const result = await length.validate(value, rule);
      return result.isValid ? result : { ...result, message: "No code" };
    },
  });
  const run = (value: string) =>
    lib.validationEngine.validate(value, [{ type: "code", maxLength: 2 }]);
  await arrive();
  expect(await run("abc")).toEqual({ isValid: false, message: "No code" });
  expect((await run("ab")).isValid).toBe(true);
});

it("one check beforehand loads the rules for an app's tests", async () => {
  const loaded = lib.validationEngine.validate("", [{ minLength: 0 }]);
  await arrive();
  await loaded;
  show([short({ _defaultValue: "ab" })]);
  await blur("a");
  expect(error("a")).toBe("Length must be minimum 3 characters.");
});
