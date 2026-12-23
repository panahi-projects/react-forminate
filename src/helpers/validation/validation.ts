import { validationEngine } from "@/helpers";
import {
  CheckboxFieldType,
  FieldIdType,
  FormDataCollectionType,
  FormFieldType,
  InputFileType,
  SetErrorsFn,
  SupportedTypes,
  TFieldRequiredMessage,
  ValidationContext,
  ValidationRule,
} from "@/types";
import { FieldProcessor, findFieldById, isConvertableToNumber } from "@/utils";

// Helper functions
const isInactive = (
  processedField: FormFieldType,
  values: Record<string, any>,
  formSchema: FormDataCollectionType
) =>
  processedField.disabled === true ||
  !shouldShowField(processedField, values, formSchema);

const shouldSkipValidation = (
  field: FormFieldType,
  value: SupportedTypes,
  context: ValidationContext,
  processedField: FormFieldType,
  formSchema: FormDataCollectionType
): boolean => {
  const { touchedFields, forceValidate, validateFieldsOnBlur } = context;

  // Skip if not touched and not forcing validation
  if (
    validateFieldsOnBlur !== false &&
    !forceValidate &&
    touchedFields &&
    !touchedFields[field.fieldId]
  ) {
    return true;
  }

  // Skip if hidden or disabled
  if (isInactive(processedField, context.values, formSchema)) return true;

  // Skip empty non-required fields
  const isEmpty =
    (!value && value !== 0 && value !== false) ||
    (Array.isArray(value) && value.length === 0);
  return isEmpty && !processedField.required;
};

// A required checkbox has to be ticked, whatever it stores when it is not.
const valueToValidate = (
  processedField: FormFieldType,
  value: SupportedTypes
) =>
  processedField.type === "checkbox" &&
  processedField.required &&
  (value === false ||
    value === (processedField as CheckboxFieldType).singleNegativeAnswerValue)
    ? ""
    : value;

const prepareValidationRules = (
  field: FormFieldType,
  values: Record<string, any>
): ValidationRule[] => {
  const rules: ValidationRule[] = [];

  if (field.required) {
    rules.push({
      type: "required",
      message: (field.requiredMessage as TFieldRequiredMessage) || undefined,
    });
  }

  if (field.type === "file") {
    const { maxSizeMB, minFiles, fileTypes } = field as InputFileType;
    if (maxSizeMB !== undefined || minFiles !== undefined || fileTypes?.length)
      rules.push({ type: "file", maxSizeMB, minFiles, fileTypes });
  }

  if (field.validation?.length) {
    rules.push(
      ...field.validation.map((rule) =>
        typeof rule.equalTo === "string" && rule.equalTo.startsWith("{{")
          ? { ...rule, equalTo: values[rule.equalTo.replace(/[{}]/g, "")] }
          : rule
      )
    );
  }

  return rules;
};

// Main validation functions
export const validateField = async (
  fieldId: FieldIdType,
  value: SupportedTypes,
  formSchema: FormDataCollectionType,
  values: Record<string, any>,
  setErrors: SetErrorsFn,
  touchedFields?: Record<string, boolean>,
  forceValidate: boolean = false
) => {
  const field = findFieldById(fieldId, formSchema.fields, values, formSchema);
  if (!field) return;

  const context: ValidationContext = {
    values,
    touchedFields,
    forceValidate,
    validateFieldsOnBlur: formSchema.options?.validateFieldsOnBlur,
  };

  const processedField = FieldProcessor.getInstance().process(
    field,
    values,
    formSchema
  );
  value = valueToValidate(processedField as FormFieldType, value);

  if (shouldSkipValidation(field, value, context, processedField, formSchema)) {
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[fieldId];
      return newErrors;
    });
    return;
  }

  const rules = prepareValidationRules(processedField, values);
  if (!rules.length) {
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[fieldId];
      return newErrors;
    });
    return;
  }

  const { isValid, message } = await validationEngine.validate(
    value,
    rules,
    values
  );
  setErrors((prev) => {
    const newErrors = { ...prev };
    if (isValid) {
      delete newErrors[fieldId];
    } else {
      newErrors[fieldId] = message || "Invalid value";
    }
    return newErrors;
  });
};

export const validateForm = async (
  formSchema: FormDataCollectionType,
  values: Record<string, SupportedTypes>,
  setErrors: (errors: Record<string, string>) => void,
  touchedFields?: Record<string, boolean>,
  forceValidateAll: boolean = false
) => {
  const errors: Record<string, string> = {};
  const processor = FieldProcessor.getInstance();
  const context: ValidationContext = {
    values,
    touchedFields,
    forceValidate: forceValidateAll,
    validateFieldsOnBlur: formSchema.options?.validateFieldsOnBlur,
  };

  const validateFields = async (fields: FormFieldType[]): Promise<boolean> => {
    let isValid = true;

    for (const field of fields) {
      const processedField = processor.process(field, values, formSchema);
      if (field.fields?.length) {
        // The children of a hidden or disabled parent are out of reach.
        if (!isInactive(processedField as FormFieldType, values, formSchema))
          isValid = (await validateFields(field.fields)) && isValid;
        continue;
      }

      const value = valueToValidate(
        processedField as FormFieldType,
        values[field.fieldId]
      );

      if (
        shouldSkipValidation(field, value, context, processedField, formSchema)
      ) {
        continue;
      }

      const rules = prepareValidationRules(processedField, values);
      if (!rules.length) continue;

      const { isValid: fieldValid, message } = await validationEngine.validate(
        value,
        rules,
        values
      );
      if (!fieldValid) {
        errors[field.fieldId] = message || "Invalid value";
        isValid = false;
      }
    }

    return isValid;
  };

  await validateFields(formSchema.fields);
  setErrors(errors);
  return Object.keys(errors).length === 0;
};

const isNumeric = (value: unknown): value is string | number =>
  isConvertableToNumber(value as string | number);

// Text and number count as the same when both hold the same number: a select
// stores the text of a numeric option.
const isSame = (a: unknown, b: unknown) =>
  a === b ||
  (typeof a !== typeof b && isNumeric(a) && isNumeric(b) && +a === +b);

const includes = (list: unknown[], value: unknown) =>
  list.some((item) => isSame(item, value));

// Field visibility and state utilities
export const shouldShowField = (
  field: FormFieldType,
  values: Record<string, any>,
  formSchema: FormDataCollectionType
): boolean => {
  const fieldVisibility = field.visibility;

  // Handle boolean case
  if (typeof fieldVisibility === "boolean") return fieldVisibility;

  // Handle undefined case
  if (typeof fieldVisibility === "undefined") return true;

  // Handle function case
  if (typeof fieldVisibility === "function") {
    return fieldVisibility({
      fieldId: field.fieldId,
      values,
      fieldSchema: field,
      formSchema,
    }) as boolean;
  }

  // Handle ComputedValue case
  if (
    fieldVisibility &&
    typeof fieldVisibility === "object" &&
    "fn" in fieldVisibility
  ) {
    return fieldVisibility.fn({
      fieldId: field.fieldId,
      values,
      fieldSchema: field,
      formSchema,
    }) as boolean;
  }

  // Handle object case with proper type guard
  if (
    fieldVisibility &&
    typeof fieldVisibility === "object" &&
    "dependsOn" in fieldVisibility &&
    "condition" in fieldVisibility &&
    "value" in fieldVisibility
  ) {
    const { dependsOn, condition, value } = fieldVisibility;
    const parentValue = Array.isArray(dependsOn)
      ? dependsOn.map((dep) => values[dep])
      : values[dependsOn];

    // If parentValue is null/undefined, don't show the field
    if (parentValue === null || parentValue === undefined) return false;

    const compareValues = (a: any, b: any): number | null => {
      // If either value is null/undefined, comparison is impossible
      if (a === null || a === undefined || b === null || b === undefined) {
        return null;
      }
      // Handle numeric comparison, of numbers in text too
      if (isNumeric(a) && isNumeric(b)) {
        return +a - +b;
      }
      // Nothing was entered, so there is nothing to compare with a number
      if (a === "" && isNumeric(b)) return null;
      // Handle date comparison
      if (a instanceof Date && b instanceof Date) {
        return a.getTime() - b.getTime();
      }
      // Fallback to string comparison
      return String(a).localeCompare(String(b));
    };

    const handleComparison = (
      comparisonResult: number | null,
      operator: string
    ): boolean => {
      if (comparisonResult === null) return false;
      switch (operator) {
        case ">":
          return comparisonResult > 0;
        case ">=":
          return comparisonResult >= 0;
        case "<":
          return comparisonResult < 0;
        case "<=":
          return comparisonResult <= 0;
        default:
          return false;
      }
    };

    // A list contains whole items, a text contains parts of itself.
    const hasValue = (current: unknown) =>
      Array.isArray(current)
        ? includes(current, value)
        : String(current).includes(String(value));
    const containsValue = (current: unknown) =>
      Array.isArray(dependsOn)
        ? (current as unknown[]).some(hasValue)
        : hasValue(current);

    switch (condition) {
      case "equals":
        return Array.isArray(parentValue)
          ? parentValue.some((val) => isSame(val, value))
          : isSame(parentValue, value);
      case "not_equals":
        return Array.isArray(parentValue)
          ? parentValue.every((val) => !isSame(val, value))
          : !isSame(parentValue, value);
      case "greater_than":
        return Array.isArray(parentValue)
          ? parentValue.some((val) =>
              handleComparison(compareValues(val, value), ">")
            )
          : handleComparison(compareValues(parentValue, value), ">");
      case "greater_than_or_equal":
        return Array.isArray(parentValue)
          ? parentValue.some((val) =>
              handleComparison(compareValues(val, value), ">=")
            )
          : handleComparison(compareValues(parentValue, value), ">=");
      case "less_than":
        return Array.isArray(parentValue)
          ? parentValue.some((val) =>
              handleComparison(compareValues(val, value), "<")
            )
          : handleComparison(compareValues(parentValue, value), "<");
      case "less_than_or_equal":
        return Array.isArray(parentValue)
          ? parentValue.some((val) =>
              handleComparison(compareValues(val, value), "<=")
            )
          : handleComparison(compareValues(parentValue, value), "<=");
      case "contains":
        if (parentValue === "" || value === "") return false;
        return containsValue(parentValue);
      case "not_contains":
        if (parentValue === "" || value === "") return true;
        return !containsValue(parentValue);
      case "in":
        if (!Array.isArray(value)) return false;
        return Array.isArray(parentValue)
          ? parentValue.some((val) => includes(value, val))
          : includes(value, parentValue);
      case "not_in":
        if (!Array.isArray(value)) return true;
        return Array.isArray(parentValue)
          ? parentValue.every((val) => !includes(value, val))
          : !includes(value, parentValue);
      default:
        return false; // Changed from true to false for safety
    }
  }

  return true;
};
