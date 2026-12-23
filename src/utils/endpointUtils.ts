import { FormFieldType } from "@/types";

export const withBaseUrl = (url: string, baseUrl?: string) =>
  !baseUrl || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(url)
    ? url
    : `${baseUrl.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`;

// Fields with the same id share a value, so one of another type hides nothing.
export const isPasswordField = (
  fieldId: string,
  fields: FormFieldType[] = []
): boolean =>
  fields.some(
    (field) =>
      // An id written as a number is the same key as its text.
      (String(field.fieldId) === fieldId && field.type === "password") ||
      isPasswordField(fieldId, field.fields)
  );
