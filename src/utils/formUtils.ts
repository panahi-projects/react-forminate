import { FormFieldType } from "@/types";
import { asList, shallowEqual } from "./globalUtils";

/**
 * The schema with a list of objects in every `fields`, so that a malformed one
 * can't take the page down. A valid schema comes back as the same object.
 */
export const withValidFields = <T extends { fields?: FormFieldType[] }>(
  node: T,
  isForm = false
): T => {
  const { fields } = node;
  if (!fields && !isForm) return node;
  if (!Array.isArray(fields))
    console.error('react-forminate: "fields" has to be a list', node);
  const valid = asList(fields)
    .filter((field) => typeof field === "object")
    .map((field) => withValidFields(field));
  return Array.isArray(fields) && shallowEqual(valid as any, fields as any)
    ? node
    : { ...node, fields: valid };
};

/** Maps a field id to the ids of the fields that declare it in a `dependsOn`. */
export const collectFieldDependencies = (
  formFields: FormFieldType[],
  // Without a prototype, so that an id like "constructor" is not in it.
  map: Record<string, string[]> = Object.create(null)
): Record<string, string[]> => {
  for (const field of formFields) {
    if (!field.fieldId) continue;
    for (const key in field) {
      const dependsOn = (field as any)[key]?.dependsOn;
      // dynamicOptions also takes a single id; the others take a list.
      if (!Array.isArray(dependsOn) && key !== "dynamicOptions") continue;
      for (const id of [dependsOn].flat()) {
        // An object is no id, and maybe nothing that can be a key.
        if (!id || typeof id === "object") continue;
        const dependents = (map[id] ??= []);
        if (!dependents.includes(field.fieldId)) dependents.push(field.fieldId);
      }
    }
    if (Array.isArray(field.fields))
      collectFieldDependencies(field.fields, map);
  }
  return map;
};

/**
 * Maps a field id to the ids of fields whose `equalTo: "{{fieldId}}"` rule
 * compares against it.
 */
export const collectEqualToDependents = (
  formFields: FormFieldType[],
  map: Record<string, string[]> = {}
): Record<string, string[]> => {
  for (const field of formFields) {
    if (Array.isArray(field.validation)) {
      for (const rule of field.validation) {
        if (typeof rule.equalTo === "string" && rule.equalTo.startsWith("{{")) {
          const target = rule.equalTo.replace(/[{}]/g, "");
          (map[target] ||= []).push(field.fieldId);
        }
      }
    }
    if (Array.isArray(field.fields))
      collectEqualToDependents(field.fields, map);
  }
  return map;
};
