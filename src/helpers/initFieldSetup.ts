import { FieldTypeType } from "@/types";
import { getValidJSXProps } from "@/utils";

const EXCLUDED_PROPS = ["required", "options", "labelClassName"];
const TYPES_WITH_OWN_TEST_ID = [
  "email",
  "password",
  "number",
  "tel",
  "url",
  "search",
  "radio",
  "checkbox",
  "file",
];

const testIdOf = (type: FieldTypeType) =>
  type === "select"
    ? "select-select-field"
    : `input-${TYPES_WITH_OWN_TEST_ID.includes(type) ? type : "text"}-field`;

export const initFieldSetup = (
  fieldType: FieldTypeType,
  props: Record<string, any>,
  isTouched?: boolean,
  hasError?: boolean
): Partial<Record<string, any>> => ({
  ...getValidJSXProps(props, EXCLUDED_PROPS),
  ...(props.styles && { style: { ...props.styles, ...props.style } }),
  id: props.fieldId || props.id || "",
  "data-testid": testIdOf(fieldType),
  "data-touched": isTouched,
  "data-error": hasError,
});
