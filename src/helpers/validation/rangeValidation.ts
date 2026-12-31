import type { FormState } from "@/context/formStore";
import {
  FieldIdType,
  FieldValidationRule,
  FormDataCollectionType,
  FormFieldType,
  SupportedTypes,
  ValidationResponseType,
  ValidationRule,
  ValidationStrategy,
} from "@/types";
import { evaluateCondition, fieldProcessor } from "@/utils";
import {
  asList,
  shallowEqual,
  isConvertableToNumber,
  isMarker,
  warnOnce,
} from "@/utils/globalUtils";
import { schemaOf } from "@/utils/links";
import { isInactive } from "./validation";
import {
  dependentRule,
  isEmpty,
  isString,
  numberToText,
  rangeStrategies,
  respond,
  VALID,
  validationEngine,
  wrongKind,
} from "./validationStrategies";

type Validate = ValidationStrategy["validate"];

const isNumber = (value: any): boolean =>
  typeof value === "number" || isConvertableToNumber(value);

const isDate = (value: any): boolean => !isNaN(new Date(value).getTime());

/** The field that `"{{fieldId}}"` stands for. */
const referenceIn = (limit: unknown): string | undefined =>
  isString(limit) ? /^\{\{([^{}]+)\}\}$/.exec(limit)?.[1] : undefined;

/** A limit, or the value of the field it refers to. An empty one sets none. */
const limitOf = (limit: any, values: any) => {
  const id = referenceIn(limit);
  if (id === undefined) return limit;
  const value =
    values && Object.prototype.hasOwnProperty.call(values, id)
      ? values[id]
      : undefined;
  return isEmpty(value) || (Array.isArray(value) && !value.length)
    ? undefined
    : value;
};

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

const isSame = (value: any, other: any, rule: ValidationRule) =>
  (rule.caseSensitive ?? true)
    ? value === other
    : String(value).toLowerCase() === String(other).toLowerCase();

/** The value must not pass because a function was never made. */
const unbound = (rule: ValidationRule) => {
  warnOnce(
    "A rule holds { $fn } or { $host } where nothing replaced it, so nothing passes it. Give the schema to parseSchema first. It takes functions in custom, equalTo and notEqualTo."
  );
  const { message } = rule;
  return {
    isValid: false,
    message: (!isMarker(message) && message) || "Custom validation failed.",
  };
};

// Its `{{fieldId}}` is already filled in, for strategies of the app as well.
export const equalTo: Validate = (value, rule, context) => {
  if (isEmpty(value)) return VALID;

  const compareValue =
    typeof rule.equalTo === "function" ? rule.equalTo(context) : rule.equalTo;

  if (compareValue === undefined) return VALID;

  return respond(
    isSame(value, compareValue, rule),
    rule,
    "Values do not match."
  );
};

export const notEqualTo: Validate = (value, rule, context) => {
  const other =
    typeof rule.notEqualTo === "function"
      ? rule.notEqualTo(context)
      : limitOf(rule.notEqualTo, context);
  // A select stores the text of a number, a number field the number itself.
  const isEqual = isSame(numberToText(value), numberToText(other), rule);
  return respond(
    isEmpty(value) || other === undefined || !isEqual,
    rule,
    "Values must not match."
  );
};

export const length: Validate = (value, rule, context) => {
  value = numberToText(value);
  if (!isString(value)) return wrongKind(rule, "a string");

  const min = limitOf(rule.minLength, context);
  const max = limitOf(rule.maxLength, context);
  return checkRange(value.length, [min, max], rule, "Length must be", [
    `minimum ${min} characters`,
    `maximum ${max} characters`,
  ]);
};

// 0.3 / 0.1 is 2.9999999999999996, so a quotient may be off by its rounding.
const isMultiple = (value: number, step: number) => {
  if (Number.isInteger(value) && Number.isInteger(step))
    return value % step === 0;
  const times = value / step;
  return (
    Math.abs(times - Math.round(times)) <= Math.abs(times) * 2 * Number.EPSILON
  );
};

export const number: Validate = (value, rule, context) => {
  const { integer } = rule;
  const step = limitOf(rule.multipleOf, context);
  if (isEmpty(value) && (integer || rule.multipleOf !== undefined))
    return VALID;
  if (!isNumber(value)) return wrongKind(rule, "a number");

  const numValue = typeof value === "string" ? parseFloat(value) : value;
  if (integer && !Number.isInteger(numValue))
    return wrongKind(rule, "a whole number");
  if (step !== undefined && !isMultiple(numValue, +step))
    return wrongKind(rule, `a multiple of ${step}`);

  const min = limitOf(rule.min, context);
  const max = limitOf(rule.max, context);
  return checkRange(numValue, [min, max], rule, "Value must be", [
    `minimum ${min}`,
    `maximum ${max}`,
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

export const date: Validate = (value, rule, context) => {
  const dateValue = toDate(value);
  if (!isDate(dateValue)) return respond(false, rule, "Invalid date format.");

  const min = limitOf(rule.minDate, context);
  const max = limitOf(rule.maxDate, context);
  const limit = (date?: string) =>
    date === undefined ? undefined : toDate(date);
  return checkRange(dateValue, [limit(min), limit(max)], rule, "Date must be", [
    `after ${min}`,
    `before ${max}`,
  ]);
};

export const array: Validate = (value, rule, context) => {
  if (!Array.isArray(value)) return wrongKind(rule, "an array");

  const min = limitOf(rule.minItems, context);
  const max = limitOf(rule.maxItems, context);
  return checkRange(value.length, [min, max], rule, "Array must contain", [
    `minimum ${min} items`,
    `maximum ${max} items`,
  ]);
};

// The last function that each `custom` rule was turned into, and the values it
// got: the results of slow rules are kept per function.
const bound = new WeakMap<
  object,
  {
    listed: Record<string, any>;
    custom: Validate;
    schema?: FormDataCollectionType;
  }
>();

const withListed = (rule: ValidationRule, values: any): ValidationRule => {
  const { custom, dependsOn } = rule;
  if (!dependsOn || typeof custom !== "function") return rule;
  const listed = Object.fromEntries(
    [dependsOn].flat().map((id) => [id, values?.[id]])
  );
  let last = bound.get(custom);
  if (!last || !shallowEqual(last.listed, listed)) {
    const next: NonNullable<typeof last> = {
      listed,
      custom: (value) => {
        const given = { ...listed };
        if (next.schema) schemaOf.set(given, next.schema);
        return custom(value, given);
      },
    };
    bound.set(custom, (last = next));
  }
  last.schema = values && schemaOf.get(values);
  return { ...rule, custom: last.custom };
};

/** Checks a rule with `when` or `dependsOn`. */
export const dependent: Validate = (value, given, values) => {
  if ([given, ...Object.values(given)].some(isMarker)) return unbound(given);
  const { when, ...rule } = given;
  if (when && evaluateCondition(when, values) === false) return VALID;
  const { dependsOn: _, ...plain } = withListed(rule, values);
  return validationEngine.strategyFor(plain)!.validate(value, plain, values);
};

const LIMITS = [
  "min",
  "max",
  "multipleOf",
  "minLength",
  "maxLength",
  "minDate",
  "maxDate",
  "minItems",
  "maxItems",
  "notEqualTo",
] as const;

/** Whether a rule looks at the value of this field, `equalTo` left aside. */
const readsField = (
  rule: FieldValidationRule,
  id: FieldIdType,
  values: Record<string, any>
): boolean => {
  const strategy = validationEngine.strategyFor(rule);
  if (strategy === dependentRule) {
    const { when, dependsOn, ...plain } = rule;
    const reads = new Set<string | undefined>([dependsOn].flat());
    evaluateCondition(when, values, reads);
    return reads.has(id) || readsField(plain, id, values);
  }
  // A strategy of the app can mean something else by such a text.
  return (
    Object.values(rangeStrategies).includes(strategy!) &&
    LIMITS.some((name) => referenceIn(rule[name]) === id)
  );
};

type Run = { checks?: unknown };

/**
 * After a change, checks the fields again whose rules look at the changed one,
 * if they were checked before.
 */
export const recheck = (
  changedId: FieldIdType,
  formSchema: FormDataCollectionType,
  { values, errors, touched, blurred }: FormState,
  runOf: (fieldId: FieldIdType) => Run | undefined,
  check: (fieldId: FieldIdType, value: SupportedTypes, force: true) => void
) => {
  const processed = (field: FormFieldType) =>
    fieldProcessor.process(field, values, formSchema) as FormFieldType;

  // The user has been in the field, or it already shows an error.
  const wasSeen = (id: FieldIdType) => blurred[id] || errors[id] !== undefined;
  // A check of the whole form counts too, but not one that was skipped because
  // the user has not been in the field.
  const wasChecked = (id: FieldIdType) => {
    const run = runOf(id);
    return (
      wasSeen(id) ||
      (run &&
        ("checks" in run ||
          touched[id] ||
          formSchema.options?.validateFieldsOnBlur === false))
    );
  };

  const compares = ({ validation }: FormFieldType) =>
    asList(validation as FieldValidationRule[]).some(
      ({ equalTo }) =>
        isString(equalTo) &&
        equalTo.startsWith("{{") &&
        equalTo.replace(/[{}]/g, "") === changedId
    );
  // Computed props only as far as needed: their functions can be slow.
  const reads = (field: FormFieldType) => {
    const { validation } = field;
    const rules =
      !validation || Array.isArray(validation)
        ? validation
        : processed(field).validation;
    return asList(rules as FieldValidationRule[]).some((rule) => {
      try {
        return readsField(rule, changedId, values);
      } catch {
        return false; // malformed
      }
    });
  };
  // The children of a hidden or disabled parent are out of reach.
  const isActive = (parent: FormFieldType) =>
    !isInactive(processed(parent), values, formSchema);

  const visit = (fields: FormFieldType[], parents: FormFieldType[]) =>
    fields.forEach((field) => {
      const { fieldId, fields: nested } = field;
      const isLeaf = !nested?.length;
      if (
        (wasSeen(fieldId) && compares(field)) ||
        (isLeaf &&
          fieldId !== changedId &&
          wasChecked(fieldId) &&
          reads(field) &&
          parents.every(isActive))
      )
        check(fieldId, values[fieldId], true);
      if (!isLeaf) visit(nested!, [...parents, field]);
    });
  visit(formSchema.fields, []);
};

// Not a rule, but as rarely needed, and too small for a file of its own.
export { scrollToFirstError } from "@/utils/scrollToFirstError";
