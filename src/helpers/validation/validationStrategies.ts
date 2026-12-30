import {
  ValidationResponseType,
  ValidationRule,
  ValidationStrategy,
} from "@/types";
import { isConvertableToNumber } from "@/utils";

export const isEmpty = (value: any): boolean =>
  value === undefined || value === null || value === "";

export const isString = (value: any): value is string =>
  typeof value === "string";

const isNumber = (value: any): boolean =>
  typeof value === "number" || isConvertableToNumber(value);

const isDate = (value: any): boolean => !isNaN(new Date(value).getTime());

// A number field stores a number; pattern and length rules read its digits.
const numberToText = (value: any): any =>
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

/** Whether a value lies between two limits, either of which can be missing. */
const checkRange = <T extends number | Date>(
  value: T,
  [min, max]: (T | undefined)[],
  rule: ValidationRule,
  prefix: string,
  [below, above]: string[]
): ValidationResponseType => {
  const problems = [
    min !== undefined && !(value >= min) && below,
    max !== undefined && !(value <= max) && above,
  ].filter(Boolean);
  return respond(
    !problems.length,
    rule,
    `${prefix} ${problems.join(" and ")}.`
  );
};

const equalToStrategy: ValidationStrategy = {
  validate(
    value: any,
    rule: ValidationRule,
    context?: any
  ): ValidationResponseType {
    if (isEmpty(value)) return VALID;

    const compareValue =
      typeof rule.equalTo === "function" ? rule.equalTo(context) : rule.equalTo;

    if (compareValue === undefined) return VALID;

    const caseSensitive = rule.caseSensitive ?? true;
    const isValid = caseSensitive
      ? value === compareValue
      : String(value).toLowerCase() === String(compareValue).toLowerCase();

    return respond(isValid, rule, "Values do not match.");
  },
};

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

const lengthStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    value = numberToText(value);
    if (!isString(value)) return wrongKind(rule, "a string");

    return checkRange(
      value.length,
      [rule.minLength, rule.maxLength],
      rule,
      "Length must be",
      [
        `minimum ${rule.minLength} characters`,
        `maximum ${rule.maxLength} characters`,
      ]
    );
  },
};

const numberStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (!isNumber(value)) return wrongKind(rule, "a number");

    const numValue = typeof value === "string" ? parseFloat(value) : value;
    return checkRange(numValue, [rule.min, rule.max], rule, "Value must be", [
      `minimum ${rule.min}`,
      `maximum ${rule.max}`,
    ]);
  },
};

// "2025-06-06" is midnight UTC, but "06/06/2025" is midnight here. Days are
// compared as days, so both have to mean the same moment.
const toDate = (value: any): Date => {
  const date = new Date(value);
  if (
    typeof value === "string" &&
    !value.includes(":") &&
    !/^\d{4}(-\d{2}){0,2}$/.test(value.trim())
  )
    return new Date(
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
    );
  return date;
};

const dateStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    const dateValue = toDate(value);
    if (!isDate(dateValue)) return respond(false, rule, "Invalid date format.");

    const limit = (date?: string) =>
      date === undefined ? undefined : toDate(date);
    return checkRange(
      dateValue,
      [limit(rule.minDate), limit(rule.maxDate)],
      rule,
      "Date must be",
      [`after ${rule.minDate}`, `before ${rule.maxDate}`]
    );
  },
};

const arrayStrategy: ValidationStrategy = {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (!Array.isArray(value)) return wrongKind(rule, "an array");

    return checkRange(
      value.length,
      [rule.minItems, rule.maxItems],
      rule,
      "Array must contain",
      [`minimum ${rule.minItems} items`, `maximum ${rule.maxItems} items`]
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

/**
 * A rule that few forms use, so its code is loaded when it first checks a
 * value. If that fails, the engine reports the field as invalid; the next
 * validation tries again.
 */
const onDemand = (
  load: () => Promise<{ validate: ValidationStrategy["validate"] }>
): ValidationStrategy => ({
  validate: async (value, rule) => (await load()).validate(value, rule),
});

export class ValidationEngine {
  private static instance: ValidationEngine;
  private strategies: Record<string, ValidationStrategy> = {
    password: onDemand(() => import("./passwordValidation")),
    equalTo: equalToStrategy,
    email: emailStrategy,
    url: onDemand(() => import("./urlValidation")),
    pattern: patternStrategy,
    length: lengthStrategy,
    number: numberStrategy,
    date: dateStrategy,
    array: arrayStrategy,
    custom: customStrategy,
    required: requiredStrategy,
    file: onDemand(() => import("./fileValidation")),
  };

  private constructor() {}

  private determineRuleType(rule: ValidationRule): string {
    if (rule.type) return rule.type;

    const typeMappings: Record<string, string> = {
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
    };

    for (const [key, strategy] of Object.entries(typeMappings)) {
      if (rule[key as keyof ValidationRule] !== undefined) return strategy;
    }

    return "type";
  }

  /** The strategy that checks a rule; without one the rule is skipped. */
  public strategyFor(rule: ValidationRule): ValidationStrategy | undefined {
    return this.strategies[this.determineRuleType(rule)];
  }

  public registerStrategy(name: string, strategy: ValidationStrategy): void {
    this.strategies[name] = strategy;
  }

  public async validate(
    value: any,
    rules: ValidationRule[],
    context?: any
  ): Promise<ValidationResponseType> {
    for (const rule of rules ?? []) {
      const strategy = this.strategyFor(rule);

      if (strategy) {
        try {
          const result = await strategy.validate(value, rule, context);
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
