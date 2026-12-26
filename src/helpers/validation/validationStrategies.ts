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

class EqualToValidationStrategy implements ValidationStrategy {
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
  }
}

class EmailValidationStrategy implements ValidationStrategy {
  private readonly emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (isEmpty(value)) return VALID;
    if (!isString(value)) return wrongKind(rule, "a string");

    return respond(this.emailRegex.test(value), rule, "Invalid email format.");
  }
}

class PatternValidationStrategy implements ValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    value = numberToText(value);
    if (!isString(value)) return wrongKind(rule, "a string");
    if (!rule.pattern) return VALID;

    return respond(
      new RegExp(rule.pattern).test(value),
      rule,
      "Pattern validation failed."
    );
  }
}

class LengthValidationStrategy implements ValidationStrategy {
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
  }
}

class NumberValidationStrategy implements ValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (!isNumber(value)) return wrongKind(rule, "a number");

    const numValue = typeof value === "string" ? parseFloat(value) : value;
    return checkRange(numValue, [rule.min, rule.max], rule, "Value must be", [
      `minimum ${rule.min}`,
      `maximum ${rule.max}`,
    ]);
  }
}

class DateValidationStrategy implements ValidationStrategy {
  // "2025-06-06" is midnight UTC, but "06/06/2025" is midnight here. Days are
  // compared as days, so both have to mean the same moment.
  private toDate(value: any): Date {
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
  }

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    const dateValue = this.toDate(value);
    if (!isDate(dateValue)) return respond(false, rule, "Invalid date format.");

    const limit = (date?: string) =>
      date === undefined ? undefined : this.toDate(date);
    return checkRange(
      dateValue,
      [limit(rule.minDate), limit(rule.maxDate)],
      rule,
      "Date must be",
      [`after ${rule.minDate}`, `before ${rule.maxDate}`]
    );
  }
}

class ArrayValidationStrategy implements ValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (!Array.isArray(value)) return wrongKind(rule, "an array");

    return checkRange(
      value.length,
      [rule.minItems, rule.maxItems],
      rule,
      "Array must contain",
      [`minimum ${rule.minItems} items`, `maximum ${rule.maxItems} items`]
    );
  }
}

class CustomValidationStrategy implements ValidationStrategy {
  async validate(
    value: any,
    rule: ValidationRule
  ): Promise<ValidationResponseType> {
    if (typeof rule.custom !== "function") return VALID;

    try {
      const result = rule.custom(value);
      const isValid = result instanceof Promise ? await result : result;
      return respond(isValid, rule, "Custom validation failed.");
    } catch (error) {
      console.error(error);
      return { isValid: false, message: "Validation error occurred" };
    }
  }
}

class RequiredValidationStrategy implements ValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    const isValid =
      !isEmpty(value) && (!Array.isArray(value) || value.length > 0);
    return respond(isValid, rule, "This field is required.");
  }
}

/**
 * A rule that few forms use, so its code is loaded when it first checks a
 * value. If that fails, the engine reports the field as invalid; the next
 * validation tries again.
 */
class OnDemandStrategy implements ValidationStrategy {
  constructor(
    private load: () => Promise<{ validate: ValidationStrategy["validate"] }>
  ) {}

  async validate(value: any, rule: ValidationRule) {
    return (await this.load()).validate(value, rule);
  }
}

export class ValidationEngine {
  private static instance: ValidationEngine;
  private strategies: Record<string, ValidationStrategy> = {};

  private constructor() {
    this.registerDefaultStrategies();
  }

  private registerDefaultStrategies() {
    this.registerStrategy(
      "password",
      new OnDemandStrategy(() => import("./passwordValidation"))
    );
    this.registerStrategy("equalTo", new EqualToValidationStrategy());
    this.registerStrategy("email", new EmailValidationStrategy());
    this.registerStrategy(
      "url",
      new OnDemandStrategy(() => import("./urlValidation"))
    );
    this.registerStrategy("pattern", new PatternValidationStrategy());
    this.registerStrategy("length", new LengthValidationStrategy());
    this.registerStrategy("number", new NumberValidationStrategy());
    this.registerStrategy("date", new DateValidationStrategy());
    this.registerStrategy("array", new ArrayValidationStrategy());
    this.registerStrategy("custom", new CustomValidationStrategy());
    this.registerStrategy("required", new RequiredValidationStrategy());
    this.registerStrategy(
      "file",
      new OnDemandStrategy(() => import("./fileValidation"))
    );
  }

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
    if (!rules?.length) return { isValid: true };

    for (const rule of rules) {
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
