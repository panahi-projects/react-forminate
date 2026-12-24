import { ValidationResponseType, ValidationRule } from "@/types";
import {
  isEmpty,
  isString,
  respond,
  VALID,
  wrongKind,
} from "./validationStrategies";

const DEFAULT_SPECIAL_CHARS = /[!@#$%^&*(),.?":{}|<>]/;

export const validate = (
  value: any,
  rule: ValidationRule
): ValidationResponseType => {
  if (isEmpty(value)) return VALID;
  if (!isString(value)) return wrongKind(rule, "a string");

  const requirements = {
    minLength: rule.minLength ?? 8,
    requireUpperCase: rule.requireUpperCase ?? true,
    requireLowerCase: rule.requireLowerCase ?? true,
    requireNumber: rule.requireNumber ?? true,
    requireSpecialChar: rule.requireSpecialChar ?? true,
    specialChars: rule.specialCharsPattern ?? DEFAULT_SPECIAL_CHARS,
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

  return respond(false, rule, `Password must contain ${messages.join(", ")}.`);
};
