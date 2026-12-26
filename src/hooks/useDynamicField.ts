import { FormFieldType, ProcessedFieldProps } from "@/types";
import { useFormWatch, useProcessedField } from "./formStoreHooks";

export const useDynamicField = <T extends FormFieldType>(fieldProps: T) => {
  const watcher = useFormWatch();
  const fieldErrors: string = watcher.get("errors", fieldProps.fieldId) || "";

  // Process props by evaluating functions or using default values
  const { processedProps, isVisible } = useProcessedField(watcher, fieldProps);

  return {
    processedProps: processedProps as ProcessedFieldProps<T>,
    fieldErrors,
    isVisible,
  };
};
