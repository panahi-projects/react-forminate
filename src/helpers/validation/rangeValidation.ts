import {
  ValidationResponseType,
  ValidationRule,
  ValidationStrategy,
} from "@/types";
import { isConvertableToNumber } from "@/utils/globalUtils";
import {
  isString,
  numberToText,
  respond,
  wrongKind,
} from "./validationStrategies";

const isNumber = (value: any): boolean =>
  typeof value === "number" || isConvertableToNumber(value);

const isDate = (value: any): boolean => !isNaN(new Date(value).getTime());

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

export const length: ValidationStrategy["validate"] = (value, rule) => {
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
};

export const number: ValidationStrategy["validate"] = (value, rule) => {
  if (!isNumber(value)) return wrongKind(rule, "a number");

  const numValue = typeof value === "string" ? parseFloat(value) : value;
  return checkRange(numValue, [rule.min, rule.max], rule, "Value must be", [
    `minimum ${rule.min}`,
    `maximum ${rule.max}`,
  ]);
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

export const date: ValidationStrategy["validate"] = (value, rule) => {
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
};

export const array: ValidationStrategy["validate"] = (value, rule) => {
  if (!Array.isArray(value)) return wrongKind(rule, "an array");

  return checkRange(
    value.length,
    [rule.minItems, rule.maxItems],
    rule,
    "Array must contain",
    [`minimum ${rule.minItems} items`, `maximum ${rule.maxItems} items`]
  );
};
