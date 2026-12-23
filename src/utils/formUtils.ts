import {
  BaseField,
  FieldIdType,
  FieldPropValue,
  FormDataCollectionType,
  FormFieldType,
  ProcessedFieldProps,
  SupportedTypes,
} from "@/types";
import { getPropValue } from "./fieldUtils";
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

export function flattenSchema(fields: FormFieldType[]): {
  fieldIds: FieldIdType[];
  fields: FormFieldType[];
} {
  const fieldIds: FieldIdType[] = [];
  const flatFields: FormFieldType[] = [];

  const traverse = (fieldList: FormFieldType[]) => {
    for (const field of fieldList) {
      fieldIds.push(field.fieldId);

      if (Array.isArray(field.fields) && field.fields.length > 0) {
        traverse(field.fields); // Recurse into nested group fields
      } else {
        flatFields.push(field); // Only push non-group fields
      }
    }
  };

  traverse(fields);

  return { fieldIds, fields: flatFields };
}

export const processFieldProps = <T extends BaseField>(
  fieldProps: FormFieldType & T,
  fieldId: FieldIdType,
  values: Record<string, SupportedTypes> = {},
  formSchema: FormDataCollectionType
): ProcessedFieldProps<T> => {
  return Object.entries(fieldProps).reduce((acc, [key, prop]) => {
    const evaluatedValue = getPropValue(prop as FieldPropValue<any>, {
      fieldId,
      values,
      fieldSchema: fieldProps,
      formSchema,
    });

    return {
      ...acc,
      [key]: evaluatedValue,
    };
  }, {} as ProcessedFieldProps<T>);
};

export const getFieldDependencies = (field: FormFieldType): FieldIdType[] => {
  if (!field || typeof field !== "object") return [];

  const dependencies = new Set<FieldIdType>();

  // Check dynamicOptions first
  if ("dynamicOptions" in field) {
    if (field.dynamicOptions?.dependsOn) {
      const deps = Array.isArray(field.dynamicOptions.dependsOn)
        ? field.dynamicOptions.dependsOn
        : [field.dynamicOptions.dependsOn];
      deps.forEach((dep) => dependencies.add(dep));
    }
  }

  // Recursively check all object properties
  const checkObject = (obj: any) => {
    if (!obj || typeof obj !== "object") return;

    // Check for explicit dependsOn
    if (Array.isArray(obj.dependsOn)) {
      obj.dependsOn.forEach((dep: FieldIdType) => dependencies.add(dep));
    }

    // Check for function dependencies
    if (typeof obj === "function") {
      const funcStr = obj.toString();
      const matches = funcStr.match(/(?:values|formValues)\.([a-zA-Z0-9_]+)/g);
      if (matches) {
        matches.forEach((match: string) => {
          const dep = match.split(".")[1];
          dependencies.add(dep);
        });
      }
    }

    // Recurse into nested objects
    Object.values(obj).forEach((val) => {
      if (val && typeof val === "object") {
        checkObject(val);
      }
    });
  };

  checkObject(field);
  return Array.from(dependencies);
};

export const collectFieldDependencies = (
  formFields: FormFieldType[],
  parentMap: Record<string, Set<string>> = {}
): Record<string, string[]> => {
  function extractDependsOn(field: any): string[] {
    const deps: string[] = [];
    for (const key in field) {
      const dependsOn = field[key]?.dependsOn;
      // dynamicOptions also takes a single id; the others take a list.
      if (Array.isArray(dependsOn)) deps.push(...dependsOn);
      else if (key === "dynamicOptions" && dependsOn) deps.push(dependsOn);
    }
    return deps;
  }

  function traverse(fields: FormFieldType[]) {
    for (const field of fields) {
      if (!field.fieldId) continue;

      const dependencies = extractDependsOn(field);
      for (const dep of dependencies) {
        if (!parentMap[dep]) {
          parentMap[dep] = new Set();
        }
        parentMap[dep].add(field.fieldId);
      }

      if (Array.isArray(field.fields)) {
        traverse(field.fields);
      }
    }
  }

  traverse(formFields);

  // Convert sets to arrays
  const result: Record<string, string[]> = {};
  for (const key in parentMap) {
    result[key] = Array.from(parentMap[key]);
  }

  return result;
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
