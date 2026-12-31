import {
  FieldValidationRule,
  FormFieldType,
  ValidationResponseType,
  ValidationRule,
  ValidationStrategy,
} from "@/types";
import { allFields, asList, isMarker } from "@/utils";

export const isEmpty = (value: any): boolean =>
  value === undefined || value === null || value === "";

export const isString = (value: any): value is string =>
  typeof value === "string";

// A number field stores a number; pattern and length rules read its digits.
export const numberToText = (value: any): any =>
  typeof value === "number" ? String(value) : value;

export const VALID: ValidationResponseType = {
  isValid: true,
  message: undefined,
};

/** The rule's own message wins over the built-in one. */
export const respond = (
  isValid: boolean,
  rule: ValidationRule,
  message: string
): ValidationResponseType =>
  isValid ? VALID : { isValid, message: rule?.message || message };

export const wrongKind = (rule: ValidationRule, kind: string) =>
  respond(false, rule, `Value must be ${kind}.`);

const emailStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (isEmpty(value)) return VALID;
    if (!isString(value)) return wrongKind(rule, "a string");

    return respond(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
      rule,
      "Invalid email format."
    );
  },
};

const patternStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    value = numberToText(value);
    if (!isString(value)) return wrongKind(rule, "a string");
    if (!rule.pattern) return VALID;

    return respond(
      new RegExp(rule.pattern).test(value),
      rule,
      "Pattern validation failed."
    );
  },
};

/**
 * What the promises of `custom` rules gave, per function and value, while a
 * submit repeats its check. By the values object that is being checked.
 */
export const asyncResults = new WeakMap<
  object,
  Map<unknown, Map<unknown, unknown>>
>();

const customStrategy: ValidationStrategy = {
  async validate(
    value: any,
    rule: ValidationRule,
    values?: any
  ): Promise<ValidationResponseType> {
    if (typeof rule.custom !== "function") return VALID;

    try {
      const all = asyncResults.get(values);
      const known = all?.get(rule.custom) ?? new Map();
      let result = known.get(value) ?? rule.custom(value);
      if (result instanceof Promise) {
        all?.set(rule.custom, known.set(value, result));
        result = await result;
      }
      return respond(result, rule, "Custom validation failed.");
    } catch (error) {
      console.error(error);
      return { isValid: false, message: "Validation error occurred" };
    }
  },
};

const requiredStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    const isValid =
      !isEmpty(value) && (!Array.isArray(value) || value.length > 0);
    return respond(isValid, rule, "This field is required.");
  },
};

type Rules<Name extends string> = Record<Name, ValidationStrategy["validate"]>;

/**
 * A rule whose code is loaded when it first checks a value, if not before. If
 * that fails, the engine reports the field as invalid; the next validation
 * tries again.
 */
const onDemand = <Name extends string = "validate">(
  load: () => Promise<Rules<Name>>,
  name = "validate" as Name
): ValidationStrategy => ({
  validate: async (...args) => (await load())[name](...args),
});

/** Set once a check or a form has asked for these rules. */
export let rangeRules: Promise<typeof import("./rangeValidation")> | undefined;
export const loadRangeRules = () => {
  if (!rangeRules) {
    rangeRules = import("./rangeValidation");
    // The fields of one check share a failed attempt, or a form with many of
    // them would wait for as many requests in a row.
    rangeRules.catch(() => setTimeout(() => (rangeRules = undefined)));
  }
  return rangeRules;
};

export const rangeStrategies = {
  length: onDemand(loadRangeRules, "length"),
  number: onDemand(loadRangeRules, "number"),
  date: onDemand(loadRangeRules, "date"),
  array: onDemand(loadRangeRules, "array"),
  equalTo: onDemand(loadRangeRules, "equalTo"),
  notEqualTo: onDemand(loadRangeRules, "notEqualTo"),
};

/**
 * A built-in rule that looks at other values, through `when` or `dependsOn`, or
 * a stored function that nobody made one of.
 */
export const dependentRule = onDemand(loadRangeRules, "dependent");

export const builtIn: Record<string, ValidationStrategy> = {
  ...rangeStrategies,
  password: onDemand(() => import("./passwordValidation")),
  email: emailStrategy,
  url: onDemand(() => import("./urlValidation")),
  pattern: patternStrategy,
  custom: customStrategy,
  required: requiredStrategy,
  file: onDemand(() => import("./fileValidation")),
};

/**
 * What a rule without a `type` checks: the first of these that it has. New ones
 * go last, or they would switch off the check of rules that exist already.
 */
export const ruleKinds: Record<string, string> = {
  minLength: "length",
  maxLength: "length",
  min: "number",
  max: "number",
  minDate: "date",
  maxDate: "date",
  minItems: "array",
  maxItems: "array",
  pattern: "pattern",
  custom: "custom",
  equalTo: "equalTo",
  email: "email",
  url: "url",
  password: "password",
  required: "required",
  maxSizeMB: "file",
  minFiles: "file",
  fileTypes: "file",
  notEqualTo: "notEqualTo",
};

export class ValidationEngine {
  private static instance: ValidationEngine;
  private strategies = { ...builtIn };

  private constructor() {}

  private determineRuleType(rule: FieldValidationRule): string {
    if (rule.type) return rule.type;

    for (const [key, strategy] of Object.entries(ruleKinds)) {
      if (rule[key as keyof ValidationRule] !== undefined) return strategy;
    }

    // The app can have a rule of this name.
    for (const name of ["integer", "multipleOf"] as const) {
      if (rule[name] !== undefined)
        return this.strategies[name] ? name : "number";
    }

    return "type";
  }

  /** The strategy that checks a rule; without one the rule is skipped. */
  public strategyFor(
    rule: FieldValidationRule
  ): ValidationStrategy | undefined {
    const type = this.determineRuleType(rule);
    const strategy = this.strategies[type];
    // The schema was not given to parseSchema.
    const isUnbound = [rule, ...Object.values(rule)].some(isMarker);
    // An app's own strategy can have options of these names.
    return strategy === builtIn[type] &&
      (isUnbound || (strategy && (rule.when || rule.dependsOn)))
      ? dependentRule
      : strategy;
  }

  public registerStrategy(name: string, strategy: ValidationStrategy): void {
    this.strategies[name] = strategy;
  }

  public async validate(
    value: any,
    rules: FieldValidationRule[],
    context?: any
  ): Promise<ValidationResponseType> {
    for (const rule of rules ?? []) {
      const strategy = this.strategyFor(rule);

      if (strategy) {
        try {
          const result = await strategy.validate(
            value,
            rule as ValidationRule,
            context
          );
          if (!result.isValid) return result;
        } catch (error) {
          // A rule that can't run, such as a pattern that is no valid regular
          // expression, must neither pass nor break the submit.
          console.error(error);
          return { isValid: false, message: rule.message };
        }
      }
    }

    return { isValid: true };
  }

  public static getInstance(): ValidationEngine {
    if (!ValidationEngine.instance) {
      ValidationEngine.instance = new ValidationEngine();
    }
    return ValidationEngine.instance;
  }
}

export const validationEngine = ValidationEngine.getInstance();

/**
 * Loads what the rules of a form need, so that its first error need not wait
 * for it. Rules that are computed load theirs when they first check a value.
 */
export const preloadRules = (fields: FormFieldType[]) => {
  try {
    const isRange = (rule: FieldValidationRule) =>
      [dependentRule, ...Object.values(rangeStrategies)].includes(
        validationEngine.strategyFor(rule)!
      );
    if (
      allFields(fields).some((field) =>
        asList(field.validation as FieldValidationRule[]).some(isRange)
      )
    )
      loadRangeRules();
  } catch {
    // A malformed rule is the concern of the check.
  }
};
