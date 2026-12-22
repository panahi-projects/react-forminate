import { DynamicOptionsCache, SelectFieldType } from "@/types";

const dependenciesOf = (field: SelectFieldType) =>
  [field.dynamicOptions?.dependsOn ?? []].flat();

/** The values a field's options are fetched for. */
export const dependencyValues = (
  field: SelectFieldType,
  values: Record<string, any>
): Record<string, any> =>
  Object.fromEntries(dependenciesOf(field).map((dep) => [dep, values[dep]]));

export const haveDependenciesChanged = (
  field: SelectFieldType,
  cache: DynamicOptionsCache,
  values: Record<string, any>
): boolean =>
  !!cache.lastFetchTime &&
  dependenciesOf(field).some((dep) => values[dep] !== cache.lastValues?.[dep]);

export const shouldRefetchOptions = (
  field: SelectFieldType,
  cache: DynamicOptionsCache,
  values: Record<string, any>
): boolean => {
  // Always fetch if forced
  if (field.dynamicOptions?.forceRefresh) {
    field.dynamicOptions.forceRefresh = false;
    return true;
  }
  const cacheTime = field.dynamicOptions?.cacheTime || 30000;
  return (
    !cache.lastFetchTime ||
    Date.now() - cache.lastFetchTime > cacheTime ||
    haveDependenciesChanged(field, cache, values)
  );
};
