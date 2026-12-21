import { JSX_ATTRIBUTES, TAG_TO_ELEMENT_TAG } from "@/constants";
import {
  FieldPropFunction,
  FieldPropFunctionReturnParams,
  FieldPropValue,
  FieldTypes,
  FormDataCollectionType,
  FormFieldType,
  SelectFieldType,
  SupportedTypes,
} from "@/types";
import { processFieldProps } from "./formUtils";

export const fallbackValue: { [key: string]: unknown } = {
  checkbox: [],
  number: "",
  tel: "",
  text: "",
  email: "",
  url: "",
  password: "",
  search: "",
  date: "",
  radio: "",
  select: "",
  textarea: "",
  gridview: [],
  container: {},
  spacer: "",
  group: [],
  file: {},
  // Add other field types as needed
};

export function isSelectField(field: FormFieldType): field is SelectFieldType {
  return field.type === "select" || field.type === "multiSelect";
}

// Collecting an element's attributes walks every property of a new element,
// and the result never changes, so it is done once per tag.
const validAttributesByTag = new Map<string, Set<string>>();

const validAttributesOf = (tag: keyof HTMLElementTagNameMap) => {
  let validAttributes = validAttributesByTag.get(tag);
  if (!validAttributes) {
    validAttributes = new Set<string>(JSX_ATTRIBUTES);
    for (const key in document.createElement(tag)) {
      validAttributes.add(key);
    }
    validAttributesByTag.set(tag, validAttributes);
  }
  return validAttributes;
};

export function getValidJSXProps<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  props: Record<string, any>,
  excludeKeys: string[] = [] // ← new parameter to blacklist certain keys
): Partial<Record<string, any>> {
  const validAttributes = validAttributesOf(
    TAG_TO_ELEMENT_TAG[tagName] || "div"
  );

  const isValidAttr = (attr: string) =>
    !excludeKeys.includes(attr) &&
    (validAttributes.has(attr) ||
      attr.startsWith("data-") ||
      attr.startsWith("aria-"));

  return Object.fromEntries(
    Object.entries(props).filter(([key]) => isValidAttr(key))
  );
}

export const getPropValue = <P>(
  prop: FieldPropValue<P>,
  functionParams: FieldPropFunctionReturnParams,
  defaultValue?: P
): P => {
  if (
    prop &&
    typeof prop === "object" &&
    "fn" in prop &&
    typeof prop.fn === "function"
  ) {
    try {
      return (prop.fn as FieldPropFunction<P>)({
        fieldId: functionParams?.fieldId,
        values: functionParams?.values,
        fieldSchema: functionParams.fieldSchema, //getFieldSchema(functionParams?.fieldId),
        formSchema: functionParams?.formSchema,
      });
    } catch (error) {
      console.error("Error in field prop function:", error);
      return defaultValue as P;
    }
  }
  // If prop is a function, call it with the provided parameters
  if (typeof prop === "function") {
    try {
      return (prop as FieldPropFunction<P>)({ ...functionParams });
    } catch (error) {
      console.error("Error in field prop function:", error);
      return defaultValue as P;
    }
  }
  return prop !== undefined ? (prop as P) : (defaultValue as P);
}; // Function to evaluate field prop values, handling functions and defaults

export const findFieldById = (
  fieldId: string,
  fields: FormFieldType[] = [],
  values: Record<string, SupportedTypes> = {},
  formSchema?: FormDataCollectionType
): FormFieldType | null => {
  for (const field of fields) {
    if (field.fieldId === fieldId) {
      return field;
    }
    if (field.fields && field.fields.length > 0) {
      const found = findFieldById(fieldId, field.fields, values, formSchema);
      if (found) {
        return found;
      }
    }
  }
  return null;
};

export const findProcessedFieldById = (
  fieldId: string,
  fields: FormFieldType[] = [],
  values: Record<string, SupportedTypes> = {},
  formSchema?: FormDataCollectionType
): FormFieldType | null => {
  for (const field of fields) {
    if (field.fieldId === fieldId) {
      const processedField = processFieldProps(
        field,
        fieldId,
        values,
        formSchema as FormDataCollectionType
      );
      if (processedField) return processedField;
    }
    if (field.fields && field.fields.length > 0) {
      const found = findProcessedFieldById(
        fieldId,
        field.fields,
        values,
        formSchema
      );
      if (found) {
        return found;
      }
    }
  }
  return null;
};

export const extractFieldTypes = (
  formSchema: FormDataCollectionType
): FieldTypes[] => {
  if (!formSchema?.fields) return []; // Handle undefined/null

  const types = new Set<FieldTypes>();

  // Iterative stack-based approach avoids recursion limits
  const stack = [...formSchema.fields];

  while (stack.length) {
    const field = stack.pop()!;

    if (typeof field?.type === "string") {
      // Validate field shape
      types.add(field.type);
      if (Array.isArray(field.fields)) {
        stack.push(...field.fields);
      }
    }
  }

  return Array.from(types);
};

/**
 * Scrolls to the first field with a validation error
 * @param errors - Object containing field errors
 */
export const scrollToFirstError = (errors: Record<string, string>): void => {
  if (!errors || Object.keys(errors).length === 0) return;

  // Get the first field ID that has an error
  const firstErrorFieldId = Object.keys(errors)[0];

  // Find the field element by ID
  const fieldElement = document.getElementById(firstErrorFieldId);

  if (fieldElement) {
    // Scroll to the field with smooth behavior
    fieldElement.scrollIntoView({
      behavior: "smooth",
      block: "center",
      inline: "nearest",
    });

    // Focus the field itself, or the first focusable control inside it.
    // preventScroll keeps the smooth scroll above from being cut short.
    const focusable =
      'input, select, textarea, button, [tabindex]:not([tabindex="-1"])';
    const focusableElement = fieldElement.matches(focusable)
      ? fieldElement
      : fieldElement.querySelector(focusable);
    if (focusableElement && focusableElement instanceof HTMLElement) {
      focusableElement.focus({ preventScroll: true });
    }
  }
};
