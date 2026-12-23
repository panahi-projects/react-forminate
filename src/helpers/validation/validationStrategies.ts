import {
  ValidationResponseType,
  ValidationRule,
  ValidationStrategy,
} from "@/types";
import { isConvertableToNumber } from "@/utils";

const isEmpty = (value: any): boolean =>
  value === undefined || value === null || value === "";

const isString = (value: any): value is string => typeof value === "string";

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

const wrongKind = (rule: ValidationRule, kind: string) =>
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

class PasswordValidationStrategy implements ValidationStrategy {
  private readonly defaultSpecialChars = /[!@#$%^&*(),.?":{}|<>]/;

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (isEmpty(value)) return VALID;
    if (!isString(value)) return wrongKind(rule, "a string");

    const requirements = {
      minLength: rule.minLength ?? 8,
      requireUpperCase: rule.requireUpperCase ?? true,
      requireLowerCase: rule.requireLowerCase ?? true,
      requireNumber: rule.requireNumber ?? true,
      requireSpecialChar: rule.requireSpecialChar ?? true,
      specialChars: rule.specialCharsPattern ?? this.defaultSpecialChars,
    };

    // A copy also starts from the beginning when it has the "g" flag.
    const specialCharsRegex = new RegExp(requirements.specialChars);

    const checks = {
      length: value.length >= requirements.minLength,
      upperCase: !requirements.requireUpperCase || /[A-Z]/.test(value),
      lowerCase: !requirements.requireLowerCase || /[a-z]/.test(value),
      number: !requirements.requireNumber || /\d/.test(value),
      specialChar:
        !requirements.requireSpecialChar || specialCharsRegex.test(value),
    };

    if (Object.values(checks).every(Boolean)) return VALID;

    const messages = [
      !checks.length && `at least ${requirements.minLength} characters`,
      !checks.upperCase && "one uppercase letter",
      !checks.lowerCase && "one lowercase letter",
      !checks.number && "one number",
      !checks.specialChar && "one special character",
    ].filter(Boolean);

    return respond(
      false,
      rule,
      `Password must contain ${messages.join(", ")}.`
    );
  }
}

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

class UrlValidationStrategy implements ValidationStrategy {
  private readonly patterns = {
    ip: /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/,
    ipPort:
      /^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?):(\d{1,5})$/,
    // Scheme + host (localhost, IPv4, [IPv6], a dotted name with a TLD, or a
    // single-label name such as a LAN/docker service that isn't all digits),
    // then optional port and path/query/fragment.
    absolute:
      /^https?:\/\/(?:[^\s/?#@]+@)?(?:localhost|\[[\da-f:.]+\]|(?:\d{1,3}\.){3}\d{1,3}|(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:\p{L}{2,}|xn--[a-z\d-]+)|(?!\d+(?![\p{L}\p{N}-]))[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)(?::\d{1,5})?(?:[/?#]\S*)?$/iu,
    relative: /^[\/\w.-]+(\/)?(\?[\w.%-=&]*)?(#[\w-]*)?$/,
    protocolRelative: /^\/\/[\w.-]+\.[a-z]{2,}(\/.*)?$/,
    localhost: /^(https?:\/\/)?localhost(:\d+)?[\/\w.-]*\/?$/,
    ipUrl: /^(https?:\/\/)?(\d{1,3}\.){3}\d{1,3}(:\d+)?[\/\w.-]*\/?$/,
  };

  private isAbsoluteUrl(value: string): boolean {
    if (!this.patterns.absolute.test(value)) return false;
    try {
      new URL(value); // rejects out-of-range IPv4 octets and ports
      return true;
    } catch {
      return false;
    }
  }

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (isEmpty(value)) return VALID;
    if (!isString(value)) return wrongKind(rule, "a string");

    const trimmedValue = value.trim();

    // Handle IP validation
    if (
      rule.validateAs === "ip" ||
      (!rule.validateAs && this.patterns.ip.test(trimmedValue))
    ) {
      return respond(
        this.patterns.ip.test(trimmedValue),
        rule,
        "Invalid IP address format (e.g., 192.168.1.1)"
      );
    }

    // Handle IP:Port validation
    if (
      rule.validateAs === "ipPort" ||
      this.patterns.ipPort.test(trimmedValue)
    ) {
      if (!this.patterns.ipPort.test(trimmedValue)) {
        return respond(
          false,
          rule,
          "Invalid IP:Port format (e.g., 192.168.1.1:8080)"
        );
      }

      const port = parseInt(trimmedValue.split(":")[1]);
      if (port < 1 || port > 65535) {
        return respond(false, rule, "Port must be between 1 and 65535");
      }
      return VALID;
    }

    // Handle URL validation
    const isAbsolute = this.isAbsoluteUrl(trimmedValue);
    const isRelative = this.patterns.relative.test(trimmedValue);
    const isHttps = trimmedValue.startsWith("https://");
    const hasProtocol = /^https?:\/\//i.test(trimmedValue);

    if (rule.requireAbsolute && !isAbsolute) {
      return respond(
        false,
        rule,
        "Absolute URL with http:// or https:// is required."
      );
    }

    if (rule.requireHttps && (!isHttps || !hasProtocol)) {
      return respond(false, rule, "HTTPS URL is required.");
    }

    if (rule.allowRelative === false && isRelative) {
      return respond(false, rule, "Relative paths are not allowed.");
    }

    const isValid =
      isAbsolute ||
      isRelative ||
      this.patterns.protocolRelative.test(trimmedValue) ||
      this.patterns.localhost.test(trimmedValue) ||
      this.patterns.ipUrl.test(trimmedValue);

    return respond(isValid, rule, "Invalid URL format");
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

// Few forms check files, and rules can be asynchronous.
class FileValidationStrategy implements ValidationStrategy {
  async validate(value: any, rule: ValidationRule) {
    const { validateFiles } = await import("./fileValidation");
    return validateFiles(value, rule);
  }
}

export class ValidationEngine {
  private static instance: ValidationEngine;
  private strategies: Record<string, ValidationStrategy> = {};

  private constructor() {
    this.registerDefaultStrategies();
  }

  private registerDefaultStrategies() {
    this.registerStrategy("password", new PasswordValidationStrategy());
    this.registerStrategy("equalTo", new EqualToValidationStrategy());
    this.registerStrategy("email", new EmailValidationStrategy());
    this.registerStrategy("url", new UrlValidationStrategy());
    this.registerStrategy("pattern", new PatternValidationStrategy());
    this.registerStrategy("length", new LengthValidationStrategy());
    this.registerStrategy("number", new NumberValidationStrategy());
    this.registerStrategy("date", new DateValidationStrategy());
    this.registerStrategy("array", new ArrayValidationStrategy());
    this.registerStrategy("custom", new CustomValidationStrategy());
    this.registerStrategy("required", new RequiredValidationStrategy());
    this.registerStrategy("file", new FileValidationStrategy());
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
