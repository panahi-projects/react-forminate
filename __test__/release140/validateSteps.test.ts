import { registerField, unregisterField, validateSchema } from "@/index";
import { describe, expect, it } from "vitest";
import { schema, text } from "../hotfix111/helpers";
import { step, threeSteps, wizard } from "./steps";

const issues = (fields: any[], options?: any) =>
  validateSchema(schema(fields), options).map(
    ({ severity, path, message }) => `${severity} ${path}: ${message}`
  );

describe("validateSchema for steps", () => {
  it("finds nothing wrong with a complete example", () => {
    expect(
      issues([
        wizard(threeSteps(), {
          nextText: "Next",
          backText: "Back",
          progressText: "{{label}}: {{current}} of {{total}}",
        }),
      ])
    ).toEqual([]);
    expect(
      issues([wizard([{ ...step("a", [text("b")]), type: "container" }])])
    ).toEqual([]);
  });

  it("reports steps that are missing", () => {
    const message = "error fields[0].fields: There are no steps.";
    expect(issues([wizard([])])).toEqual([message]);
    expect(issues([{ fieldId: "w", type: "multiStep" }])).toEqual([message]);
    expect(issues([wizard("x" as any)])).toEqual([
      "error fields[0].fields: The fields have to be a list.",
    ]);
  });

  it("reports a step that holds no fields", () => {
    expect(issues([wizard([text("a"), step("b", [text("c")])])])).toEqual([
      "error fields[0].fields[0]: A step has to be a group or container with fields.",
    ]);
    expect(
      issues([wizard([{ fieldId: "a", type: "group", label: "a" }])])
    ).toEqual([
      "error fields[0].fields[0].fields: The fields have to be a list.",
    ]);
    expect(
      issues([wizard([{ fieldId: "a", type: "mine" }])], {
        customTypes: ["mine"],
      })
    ).toEqual([]);
  });

  it("reports a second field with steps, nested or not", () => {
    const steps = (id: string) => [step(id, [text(`${id}-field`)])];
    expect(
      issues([
        wizard(steps("a")),
        { ...wizard(steps("b")), fieldId: "wizard2" },
      ])
    ).toEqual([
      'error fields[1]: A form can have only one "multiStep" field, and fields[0] is one.',
    ]);
    expect(
      issues([
        wizard([step("a", [{ ...wizard(steps("b")), fieldId: "wizard2" }])]),
      ])
    ).toEqual([
      'error fields[0].fields[0].fields[0]: A form can have only one "multiStep" field, and fields[0] is one.',
    ]);
  });

  it("warns about a submit button in a step and an unknown placeholder", () => {
    const submit = (fieldId: string) => ({
      fieldId,
      type: "button",
      text: "Go",
      buttonType: "submit",
    });
    expect(
      issues([
        wizard([step("a", [step("b", [submit("c")])])], {
          progressText: "{{step}} {{total}}",
        }),
        submit("outside"),
      ])
    ).toEqual([
      'warning fields[0].progressText: "{{step}}" is shown as it is. Use {{current}}, {{total}} or {{label}}.',
      'warning fields[0].fields[0].fields[0].fields[0].buttonType: In a step, this button does the same as "Next", which the steps show themselves.',
    ]);
  });

  it("reports texts that can't be shown and misspelled names", () => {
    expect(issues([wizard(threeSteps(), { nextText: {} })])).toEqual([
      "error fields[0].nextText: An object can't be shown; use text.",
    ]);
    expect(issues([wizard(threeSteps(), { progresText: "x" })])).toEqual([
      'warning fields[0].progresText: "progresText" has no effect. Did you mean "progressText"?',
    ]);
  });

  it("leaves a registered type of the same name alone", () => {
    const own = [{ fieldId: "a", type: "multiStep", progressText: "{{x}}" }];
    expect(issues(own, { customTypes: ["multiStep"] })).toEqual([]);
    registerField("multiStep", () => null);
    try {
      expect(issues(own)).toEqual([]);
    } finally {
      unregisterField("multiStep");
    }
  });
});
