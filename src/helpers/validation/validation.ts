import { validationEngine } from "@/helpers";
import { processProp } from "@/helpers/propertyProcessor";
import { loadRangeRules } from "@/helpers/validation/validationStrategies";
import {
  CheckboxFieldType,
  ComputedValue,
  FieldIdType,
  FieldValidationRule,
  FormDataCollectionType,
  FormFieldType,
  InputFileType,
  SetErrorsFn,
  SupportedTypes,
  TFieldRequiredMessage,
  ValidationContext,
} from "@/types";
import {
  evaluateCondition,
  fieldProcessor,
  findFieldById,
  isSingleCondition,
} from "@/utils";
import { schemaOf } from "@/utils/links";

// Helper functions
export const isInactive = (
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
): FieldValidationRule[] => {
  const rules: FieldValidationRule[] = [];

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

  const validation: any = field.validation;
  if (Array.isArray(validation)) {
    rules.push(
      ...validation.map((rule) => {
        if (typeof rule.equalTo !== "string" || !rule.equalTo.startsWith("{{"))
          return rule;
        // The new check after a change of the other field is in there, which a
        // rule of the app needs too.
        loadRangeRules();
        return { ...rule, equalTo: values[rule.equalTo.replace(/[{}]/g, "")] };
      })
    );
  } else if (validation) {
    // Fails if it is a stored function; checks nothing if it is anything else.
    rules.push({ custom: validation.fn ?? validation });
  }

  return rules;
};

// What there is to check for a field: no rules if it is skipped.
const prepare = (
  field: FormFieldType,
  value: SupportedTypes,
  context: ValidationContext,
  formSchema: FormDataCollectionType
) => {
  const { values } = context;
  schemaOf.set(values, formSchema);
  const processedField = fieldProcessor.process(field, values, formSchema);
  value = valueToValidate(processedField as FormFieldType, value);
  const rules = shouldSkipValidation(
    field,
    value,
    context,
    processedField,
    formSchema
  )
    ? []
    : prepareValidationRules(processedField, values);
  return { value, rules };
};

const errorOf = async (
  value: SupportedTypes,
  rules: FieldValidationRule[],
  values: Record<string, any>
): Promise<string | undefined> => {
  const { isValid, message } = await validationEngine.validate(
    value,
    rules,
    values
  );
  return isValid ? undefined : message || "Invalid value";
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
  const field = findFieldById(fieldId, formSchema.fields);
  if (!field) return;

  const { value: checked, rules } = prepare(
    field,
    value,
    {
      values,
      touchedFields,
      forceValidate,
      validateFieldsOnBlur: formSchema.options?.validateFieldsOnBlur,
    },
    formSchema
  );
  // Without rules the error goes away at once.
  const error = rules.length && (await errorOf(checked, rules, values));
  setErrors((prev) => {
    const newErrors = { ...prev };
    if (error) newErrors[fieldId] = error;
    else delete newErrors[fieldId];
    return newErrors;
  });
};

export const validateForm = async (
  formSchema: FormDataCollectionType,
  values: Record<string, SupportedTypes>,
  setErrors: (errors: Record<string, string>) => void,
  touchedFields?: Record<string, boolean>,
  forceValidateAll: boolean = false,
  fieldIds?: FieldIdType[]
) => {
  const errors: Record<string, string> = {};
  const context: ValidationContext = {
    values,
    touchedFields,
    forceValidate: forceValidateAll,
    validateFieldsOnBlur: formSchema.options?.validateFieldsOnBlur,
  };

  const validateFields = async (fields: FormFieldType[]) => {
    for (const field of fields) {
      if (field.fields?.length) {
        const parent = fieldProcessor.process(field, values, formSchema);
        // The children of a hidden or disabled parent are out of reach.
        if (!isInactive(parent as FormFieldType, values, formSchema))
          await validateFields(field.fields);
        continue;
      }
      if (fieldIds && !fieldIds.includes(field.fieldId)) continue;
      const { value, rules } = prepare(
        field,
        values[field.fieldId],
        context,
        formSchema
      );
      const error = rules.length && (await errorOf(value, rules, values));
      if (error) errors[field.fieldId] = error;
    }
  };

  await validateFields(formSchema.fields);
  setErrors(errors);
  return Object.keys(errors).length === 0;
};

// Field visibility and state utilities
export const shouldShowField = (
  field: FormFieldType,
  values: Record<string, any>,
  formSchema: FormDataCollectionType
): boolean => {
  const { fieldId, visibility } = field;
  if (
    typeof visibility === "function" ||
    typeof (visibility as Partial<ComputedValue<boolean>> | null | undefined)
      ?.fn === "function"
  )
    return processProp(
      visibility,
      { fieldId, values, fieldSchema: field, formSchema },
      new Set(),
      "visibility"
    ) as boolean;

  if (visibility && typeof visibility === "object")
    return (
      evaluateCondition(visibility, values) ??
      // An unknown operator hides the field, a condition of no known shape
      // does not.
      !isSingleCondition(visibility)
    );

  return visibility !== false;
};
