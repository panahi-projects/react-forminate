import { FormFieldType } from "@/types";
import { allFields } from "./fieldUtils";

export const withBaseUrl = (url: string, baseUrl?: string) =>
  !baseUrl || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(url)
    ? url
    : `${baseUrl.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`;

/**
 * Whether a schema may have the browser load it. Resolved as fetch does it, so
 * "//host", "/\\host" and a URL typed into a {{placeholder}} are judged by where
 * they really lead.
 */
export const isAllowedUrl = (url: string, sites?: string[]) => {
  if (!sites) return true;
  const originOf = (address: string) =>
    new URL(address, document.baseURI).origin;
  try {
    const origin = originOf(url);
    return (
      origin === location.origin ||
      sites.some((allowed) => originOf(allowed) === origin)
    );
  } catch {
    return false;
  }
};

// Fields with the same id share a value, so one of another type hides nothing.
export const isPasswordField = (
  fieldId: string,
  fields?: FormFieldType[]
): boolean =>
  allFields(fields).some(
    (field) =>
      // An id written as a number is the same key as its text.
      String(field.fieldId) === fieldId && field.type === "password"
  );
