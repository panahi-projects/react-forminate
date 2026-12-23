import {
  ValidationResponseType,
  ValidationRule,
  ValidationStrategy,
} from "@/types";
import { isConvertableToNumber } from "@/utils";

abstract class BaseValidationStrategy implements ValidationStrategy {
  abstract validate(
    value: any,
    rule: ValidationRule,
    context?: any
  ): ValidationResponseType | Promise<ValidationResponseType>;

  protected isEmpty(value: any): boolean {
    return value === undefined || value === null || value === "";
  }

  protected isString(value: any): boolean {
    return typeof value === "string";
  }

  protected isNumber(value: any): boolean {
    return typeof value === "number" || isConvertableToNumber(value);
  }

  // A number field stores a number; pattern and length rules read its digits.
  protected numberToText(value: any): any {
    return typeof value === "number" ? String(value) : value;
  }

  protected isArray(value: any): boolean {
    return Array.isArray(value);
  }

  protected isDate(value: any): boolean {
    return !isNaN(new Date(value).getTime());
  }

  protected createResponse(
    isValid: boolean,
    message?: string
  ): ValidationResponseType {
    return { isValid, message: isValid ? undefined : message };
  }
}

class TypeValidationStrategy extends BaseValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (this.isEmpty(value)) return this.createResponse(true);

    const typeChecks: Record<string, () => boolean> = {
      string: () => this.isString(value),
      number: () => this.isNumber(value),
      array: () => this.isArray(value),
      date: () => this.isDate(value),
    };

    if (rule.type && typeChecks[rule.type] && !typeChecks[rule.type]()) {
      return this.createResponse(false, `Value must be a ${rule.type}.`);
    }
    return this.createResponse(true);
  }
}

class PasswordValidationStrategy extends BaseValidationStrategy {
  private readonly defaultSpecialChars = /[!@#$%^&*(),.?":{}|<>]/;

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (this.isEmpty(value)) return this.createResponse(true);
    if (!this.isString(value))
      return this.createResponse(
        false,
        rule.message || "Value must be a string."
      );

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

    if (Object.values(checks).every(Boolean)) return this.createResponse(true);

    const messages = [
      !checks.length && `at least ${requirements.minLength} characters`,
      !checks.upperCase && "one uppercase letter",
      !checks.lowerCase && "one lowercase letter",
      !checks.number && "one number",
      !checks.specialChar && "one special character",
    ].filter(Boolean);

    return this.createResponse(
      false,
      rule.message || `Password must contain ${messages.join(", ")}.`
    );
  }
}

class EqualToValidationStrategy extends BaseValidationStrategy {
  validate(
    value: any,
    rule: ValidationRule,
    context?: any
  ): ValidationResponseType {
    if (this.isEmpty(value)) return this.createResponse(true);

    const compareValue =
      typeof rule.equalTo === "function" ? rule.equalTo(context) : rule.equalTo;

    if (compareValue === undefined) return this.createResponse(true);

    const caseSensitive = rule.caseSensitive ?? true;
    const isValid = caseSensitive
      ? value === compareValue
      : String(value).toLowerCase() === String(compareValue).toLowerCase();

    return this.createResponse(isValid, rule.message || "Values do not match.");
  }
}

class EmailValidationStrategy extends BaseValidationStrategy {
  private readonly emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (this.isEmpty(value)) return this.createResponse(true);
    if (!this.isString(value))
      return this.createResponse(
        false,
        rule.message || "Value must be a string."
      );

    return this.createResponse(
      this.emailRegex.test(value),
      rule.message || "Invalid email format."
    );
  }
}

class UrlValidationStrategy extends BaseValidationStrategy {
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
    if (this.isEmpty(value)) return this.createResponse(true);
    if (!this.isString(value))
      return this.createResponse(
        false,
        rule.message || "Value must be a string."
      );

    const trimmedValue = value.trim();

    // Handle IP validation
    if (
      rule.validateAs === "ip" ||
      (!rule.validateAs && this.patterns.ip.test(trimmedValue))
    ) {
      return this.createResponse(
        this.patterns.ip.test(trimmedValue),
        rule.message || "Invalid IP address format (e.g., 192.168.1.1)"
      );
    }

    // Handle IP:Port validation
    if (
      rule.validateAs === "ipPort" ||
      this.patterns.ipPort.test(trimmedValue)
    ) {
      if (!this.patterns.ipPort.test(trimmedValue)) {
        return this.createResponse(
          false,
          rule.message || "Invalid IP:Port format (e.g., 192.168.1.1:8080)"
        );
      }

      const port = parseInt(trimmedValue.split(":")[1]);
      if (port < 1 || port > 65535) {
        return this.createResponse(
          false,
          rule.message || "Port must be between 1 and 65535"
        );
      }
      return this.createResponse(true);
    }

    // Handle URL validation
    const isAbsolute = this.isAbsoluteUrl(trimmedValue);
    const isRelative = this.patterns.relative.test(trimmedValue);
    const isHttps = trimmedValue.startsWith("https://");
    const hasProtocol = /^https?:\/\//i.test(trimmedValue);

    if (rule.requireAbsolute && !isAbsolute) {
      return this.createResponse(
        false,
        rule.message || "Absolute URL with http:// or https:// is required."
      );
    }

    if (rule.requireHttps && (!isHttps || !hasProtocol)) {
      return this.createResponse(
        false,
        rule.message || "HTTPS URL is required."
      );
    }

    if (rule.allowRelative === false && isRelative) {
      return this.createResponse(
        false,
        rule.message || "Relative paths are not allowed."
      );
    }

    const isValid =
      isAbsolute ||
      isRelative ||
      this.patterns.protocolRelative.test(trimmedValue) ||
      this.patterns.localhost.test(trimmedValue) ||
      this.patterns.ipUrl.test(trimmedValue);

    return this.createResponse(isValid, rule.message || "Invalid URL format");
  }
}

class PatternValidationStrategy extends BaseValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    value = this.numberToText(value);
    if (!this.isString(value))
      return this.createResponse(
        false,
        rule.message || "Value must be a string."
      );
    if (!rule.pattern) return this.createResponse(true);

    return this.createResponse(
      new RegExp(rule.pattern).test(value),
      rule.message || "Pattern validation failed."
    );
  }
}

class LengthValidationStrategy extends BaseValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    value = this.numberToText(value);
    if (!this.isString(value))
      return this.createResponse(
        false,
        rule.message || "Value must be a string."
      );

    const checks = {
      min: rule.minLength !== undefined && value.length >= rule.minLength,
      max: rule.maxLength !== undefined && value.length <= rule.maxLength,
    };

    if (
      (rule.minLength === undefined || checks.min) &&
      (rule.maxLength === undefined || checks.max)
    ) {
      return this.createResponse(true);
    }

    const messages = [
      rule.minLength !== undefined &&
        !checks.min &&
        `minimum ${rule.minLength} characters`,
      rule.maxLength !== undefined &&
        !checks.max &&
        `maximum ${rule.maxLength} characters`,
    ].filter(Boolean);

    return this.createResponse(
      false,
      rule.message || `Length must be ${messages.join(" and ")}.`
    );
  }
}

class NumberValidationStrategy extends BaseValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (!this.isNumber(value))
      return this.createResponse(
        false,
        rule.message || "Value must be a number."
      );

    const numValue = typeof value === "string" ? parseFloat(value) : value;
    const checks = {
      min: rule.min !== undefined && numValue >= rule.min,
      max: rule.max !== undefined && numValue <= rule.max,
    };

    if (
      (rule.min === undefined || checks.min) &&
      (rule.max === undefined || checks.max)
    ) {
      return this.createResponse(true);
    }

    const messages = [
      rule.min !== undefined && !checks.min && `minimum ${rule.min}`,
      rule.max !== undefined && !checks.max && `maximum ${rule.max}`,
    ].filter(Boolean);

    return this.createResponse(
      false,
      rule.message || `Value must be ${messages.join(" and ")}.`
    );
  }
}

class DateValidationStrategy extends BaseValidationStrategy {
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
    if (!this.isDate(dateValue))
      return this.createResponse(false, rule.message || "Invalid date format.");

    const checks = {
      min: rule.minDate !== undefined && dateValue >= this.toDate(rule.minDate),
      max: rule.maxDate !== undefined && dateValue <= this.toDate(rule.maxDate),
    };

    if (
      (rule.minDate === undefined || checks.min) &&
      (rule.maxDate === undefined || checks.max)
    ) {
      return this.createResponse(true);
    }

    const messages = [
      rule.minDate !== undefined && !checks.min && `after ${rule.minDate}`,
      rule.maxDate !== undefined && !checks.max && `before ${rule.maxDate}`,
    ].filter(Boolean);

    return this.createResponse(
      false,
      rule.message || `Date must be ${messages.join(" and ")}.`
    );
  }
}

class ArrayValidationStrategy extends BaseValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    if (!this.isArray(value))
      return this.createResponse(
        false,
        rule.message || "Value must be an array."
      );

    const checks = {
      min: rule.minItems !== undefined && value.length >= rule.minItems,
      max: rule.maxItems !== undefined && value.length <= rule.maxItems,
    };

    if (
      (rule.minItems === undefined || checks.min) &&
      (rule.maxItems === undefined || checks.max)
    ) {
      return this.createResponse(true);
    }

    const messages = [
      rule.minItems !== undefined &&
        !checks.min &&
        `minimum ${rule.minItems} items`,
      rule.maxItems !== undefined &&
        !checks.max &&
        `maximum ${rule.maxItems} items`,
    ].filter(Boolean);

    return this.createResponse(
      false,
      rule.message || `Array must contain ${messages.join(" and ")}.`
    );
  }
}

class CustomValidationStrategy extends BaseValidationStrategy {
  async validate(
    value: any,
    rule: ValidationRule
  ): Promise<ValidationResponseType> {
    if (typeof rule.custom !== "function") return this.createResponse(true);

    try {
      const result = rule.custom(value);
      const isValid = result instanceof Promise ? await result : result;
      return this.createResponse(
        isValid,
        isValid ? undefined : rule.message || "Custom validation failed."
      );
    } catch (error) {
      console.error(error);
      return this.createResponse(false, "Validation error occurred");
    }
  }
}

class RequiredValidationStrategy extends BaseValidationStrategy {
  validate(value: any, rule: ValidationRule): ValidationResponseType {
    const isValid =
      !this.isEmpty(value) && (!this.isArray(value) || value.length > 0);
    return this.createResponse(
      isValid,
      rule?.message || "This field is required."
    );
  }
}

type FileInfo = { name?: string; type?: string; size?: number };

class FileValidationStrategy extends BaseValidationStrategy {
  private toList(value: any): any[] {
    if (value === undefined || value === null || value === "") return [];
    if (this.isArray(value)) return value;
    if (typeof FileList !== "undefined" && value instanceof FileList)
      return Array.from(value);
    // An empty plain object is the file field's "nothing selected" fallback.
    if (
      typeof value === "object" &&
      !(value instanceof Blob) &&
      !(value instanceof ArrayBuffer) &&
      Object.keys(value).length === 0
    )
      return [];
    return [value];
  }

  private getInfo(item: any): FileInfo {
    if (typeof Blob !== "undefined" && item instanceof Blob)
      return {
        name: (item as File).name,
        type: item.type,
        size: item.size,
      };
    if (item instanceof ArrayBuffer) return { size: item.byteLength };
    if (typeof item === "string") {
      const dataUrl = /^data:([^;,]*)(;[^,]*)?,(.*)$/s.exec(item);
      if (!dataUrl) return {};
      const [, type, params = "", payload] = dataUrl;
      const isBase64 = /;base64/i.test(params);
      const padding = isBase64 ? (payload.match(/=+$/)?.[0].length ?? 0) : 0;
      return {
        type,
        size: isBase64
          ? Math.floor((payload.length * 3) / 4) - padding
          : decodeURIComponent(payload).length,
      };
    }
    if (item && typeof item === "object")
      return { name: item.name, type: item.type, size: item.size };
    return {};
  }

  private matchesType(info: FileInfo, accepted: string): boolean {
    const pattern = accepted.trim().toLowerCase();
    if (!pattern) return false;
    if (pattern.startsWith("."))
      return !!info.name && info.name.toLowerCase().endsWith(pattern);
    const type = (info.type || "").toLowerCase();
    if (pattern.endsWith("/*")) return type.startsWith(pattern.slice(0, -1));
    return type === pattern;
  }

  validate(value: any, rule: ValidationRule): ValidationResponseType {
    const files = this.toList(value);
    // Emptiness is the required rule's job.
    if (!files.length) return this.createResponse(true);

    if (rule.minFiles !== undefined && files.length < rule.minFiles) {
      return this.createResponse(
        false,
        rule.message ||
          `Select at least ${rule.minFiles} file${rule.minFiles === 1 ? "" : "s"}.`
      );
    }

    for (const file of files) {
      const info = this.getInfo(file);
      const label = info.name ? `"${info.name}"` : "A file";

      if (
        rule.maxSizeMB !== undefined &&
        info.size !== undefined &&
        info.size > rule.maxSizeMB * 1024 * 1024
      ) {
        return this.createResponse(
          false,
          rule.message ||
            `${label} is larger than the ${rule.maxSizeMB} MB limit.`
        );
      }

      const hasTypeInfo = info.type !== undefined || info.name !== undefined;
      if (
        rule.fileTypes?.length &&
        hasTypeInfo &&
        !rule.fileTypes.some((accepted) => this.matchesType(info, accepted))
      ) {
        return this.createResponse(
          false,
          rule.message ||
            `${label} is not an allowed file type (${rule.fileTypes.join(", ")}).`
        );
      }
    }

    return this.createResponse(true);
  }
}

export class ValidationEngine {
  private static instance: ValidationEngine;
  private strategies: Record<string, ValidationStrategy> = {};

  private constructor() {
    this.registerDefaultStrategies();
  }

  private registerDefaultStrategies() {
    this.registerStrategy("type", new TypeValidationStrategy());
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
      const ruleType = this.determineRuleType(rule);
      const strategy = this.strategies[ruleType];

      if (strategy) {
        const result = await Promise.resolve(
          strategy.validate(value, rule, context)
        );
        if (!result.isValid) return result;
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
