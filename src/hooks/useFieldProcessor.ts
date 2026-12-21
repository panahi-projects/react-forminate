import { FormFieldType, ProcessedFieldProps } from "@/types";
import { useFormWatch, useProcessedField } from "./formStoreHooks";

export const useFieldProcessor = <T extends FormFieldType>(
  field: T
): ProcessedFieldProps<T> =>
  useProcessedField(useFormWatch(), field).processedProps;
