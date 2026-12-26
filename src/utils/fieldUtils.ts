import { CHOICE_FIELD_TYPES, JSX_ATTRIBUTES } from "@/constants";
import {
  FieldTypes,
  FormDataCollectionType,
  FormFieldType,
  SelectFieldType,
} from "@/types";
import { pickProps } from "./globalUtils";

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

export function isChoiceField(field: FormFieldType): field is SelectFieldType {
  return CHOICE_FIELD_TYPES.includes(field.type);
}

// A fixed list, so the server and the browser render the same attributes.
const validAttributes = new Set<string>(JSX_ATTRIBUTES);

export function getValidJSXProps(
  props: Record<string, any>,
  excludeKeys: string[] = []
): Record<string, any> {
  return pickProps(
    props,
    (key) =>
      !excludeKeys.includes(key) &&
      (validAttributes.has(key) || /^(data|aria)-/.test(key))
  );
}

export const findFieldById = (
  fieldId: string,
  fields?: FormFieldType[] | null
): FormFieldType | null => {
  for (const field of fields ?? []) {
    const found =
      field.fieldId === fieldId ? field : findFieldById(fieldId, field.fields);
    if (found) return found;
  }
  return null;
};

/**
 * How long to wait after a change of the field, in milliseconds, if the schema
 * says so.
 */
export const debounceOf = (
  field: FormFieldType | null,
  { options }: FormDataCollectionType
): number | undefined =>
  [field?.debounce, options?.debounce].find(
    (ms) => typeof ms === "number" && ms >= 0
  );

/** The fields and, after each one, the fields in it. */
export const allFields = (fields?: FormFieldType[] | null): FormFieldType[] =>
  (fields ?? []).flatMap((field) => [field, ...allFields(field.fields)]);

export const extractFieldTypes = (
  formSchema: FormDataCollectionType
): FieldTypes[] => [
  ...new Set(
    allFields(formSchema.fields)
      .map((field) => field.type)
      .filter((type) => typeof type === "string")
  ),
];

export const DEFAULT_DEBOUNCE = 500;

/** The element itself, or the first one in it, that can take the focus. */
export const focusableIn = (element: HTMLElement): HTMLElement | null => {
  const focusable =
    'input, select, textarea, button, [tabindex]:not([tabindex="-1"])';
  return element.matches(focusable)
    ? element
    : element.querySelector(focusable);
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
    focusableIn(fieldElement)?.focus({ preventScroll: true });
  }
};
