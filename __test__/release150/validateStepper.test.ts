import { validateSchema } from "@/index";
import { describe, expect, it } from "vitest";
import { schema, text } from "../hotfix111/helpers";
import { step, threeSteps, wizard } from "../release140/steps";
import { lockedUnless, stepper } from "./stepper";

const issues = (fields: any[]) =>
  validateSchema(schema(fields)).map(
    ({ severity, path, message }) => `${severity} ${path}: ${message}`
  );
const withLock = (stepLocked: any, a: any = {}) =>
  issues([
    wizard([step("one", [text("a", a)]), step("two", [], { stepLocked })]),
  ]);
const LOCK = "fields[0].fields[1].stepLocked";

describe("validateSchema for a stepper", () => {
  it("finds nothing wrong with a complete example", () => {
    expect(
      issues([
        stepper({
          for: "wizard",
          variant: "tabs",
          orientation: "vertical",
          allow: "any",
          doneText: "a",
          errorText: "b",
          lockedText: "c",
        }),
        wizard(
          [
            ...threeSteps(),
            step("four", [], { stepLocked: lockedUnless("name") }),
          ],
          { initialStep: "three", lockedText: "d" }
        ),
      ])
    ).toEqual([]);
  });

  it("reports a stepper without steps, or for something else", () => {
    expect(issues([stepper(), text("a")])).toEqual([
      'error fields[0]: It shows nothing without a "multiStep" field.',
    ]);
    expect(
      issues([stepper({ for: "a" }), text("a"), wizard(threeSteps())])
    ).toEqual([
      'error fields[0].for: "a" is no "multiStep" field, so nothing is shown.',
    ]);
  });

  it("reports values that are not known", () => {
    expect(
      issues([
        stepper({ variant: "pills", orientation: 1, allow: { a: 1 } }),
        wizard(threeSteps(), { initialStep: "zero" }),
      ])
    ).toEqual([
      'error fields[0].variant: It can\'t be "pills", so "numbers" is used. Use numbers, dots, bar, tabs.',
      'error fields[0].orientation: It can\'t be "1", so "horizontal" is used. Use horizontal, vertical.',
      'error fields[0].allow: It can\'t be "{"a":1}", so "visited" is used. Use visited, none, any.',
      'error fields[1].initialStep: There is no step "zero"; the first open one is shown.',
    ]);
  });

  it("reports a malformed lock", () => {
    expect(withLock("yes")).toEqual([
      `error ${LOCK}: It has to be true, false or a condition; the step is always locked.`,
    ]);
    expect(withLock({ not: { dependsOn: "a" } })).toHaveLength(1);
    expect(
      withLock({ dependsOn: "nope", condition: "equals", value: 1 })
    ).toEqual([`error ${LOCK}.dependsOn: There is no field "nope".`]);
    for (const lock of [false, undefined, () => true, { fn: () => true }])
      expect(withLock(lock)).toEqual([]);
  });

  it("warns about a lock that only the app can open", () => {
    expect(withLock(true)).toEqual([
      `warning ${LOCK}: The step is locked until the app changes the schema.`,
    ]);
  });

  it("warns about a lock that starts open", () => {
    const lock = { dependsOn: "a", condition: "not_equals", value: "yes" };
    const message = `The step is not locked as long as "a" has no value. To lock it from the start, use { not: { dependsOn, condition: "equals", value } }.`;
    expect(withLock(lock)).toEqual([`warning ${LOCK}: ${message}`]);
    expect(withLock({ and: [lock, lock] })).toEqual([
      `warning ${LOCK}.and[0]: ${message}`,
      `warning ${LOCK}.and[1]: ${message}`,
    ]);
    expect(withLock(lock, { _defaultValue: "no" })).toEqual([]);
    expect(withLock({ not: lock })).toEqual([]);
  });

  it("warns about a lock that depends on a field in its own step", () => {
    const own = (stepLocked: any) =>
      issues([
        wizard([
          step("one", [text("a")]),
          step("two", [step("inner", [text("b"), text("c")])], { stepLocked }),
        ]),
      ]);
    const by = (dependsOn: any) => ({
      dependsOn,
      condition: "equals",
      value: "x",
    });
    const message = (id: string, path: string) =>
      `warning ${LOCK}.${path}dependsOn: "${id}" is in the step that it locks. While the step is locked, it can't be opened to change the value. Use a field outside it.`;
    expect(own(by("b"))).toEqual([message("b", "")]);
    expect(own(by(["a", "c"]))).toEqual([message("c", "")]);
    expect(
      own({ or: [by("a"), { and: [by("b"), { not: by("c") }] }] })
    ).toEqual([
      message("b", "or[1].and[0]."),
      message("c", "or[1].and[1].not."),
    ]);
    expect(own({ fn: () => true, dependsOn: ["b"] })).toEqual([
      message("b", ""),
    ]);
    expect(own({ fn: () => true, dependsOn: ["a"] })).toEqual([]);
    expect(own(() => true)).toEqual([]);
  });

  it("warns about a lock on something other than a step", () => {
    const stepLocked = true;
    const nested = step("in", [text("b")], { stepLocked });
    expect(
      issues([wizard([step("one", [nested])]), step("out", [], { stepLocked })])
    ).toEqual(
      ["fields[0].fields[0].fields[0]", "fields[1]"].map(
        (path) =>
          `warning ${path}.stepLocked: It has no effect: only a step, directly in the fields of a "multiStep" field, can be locked.`
      )
    );
  });

  it("never throws for a lock that contains itself", () => {
    const lock: any = { and: [] };
    lock.and.push(lock, lock);
    expect(withLock(lock).length).toBeGreaterThan(0);
  });
});
