import { EventActions } from "./eventTypes";
import { FormFieldType } from "./fieldTypes";
import { FormDataCollectionType } from "./formTypes";
import { FieldIdType, FormErrorsType, SupportedTypes } from "./primitiveTypes";

export type SetValueType = (field: string, value: any) => void;
export type ValidateFieldType = (
  field: FieldIdType,
  value: SupportedTypes,
  formSchema: FormDataCollectionType,
  values: Record<string, SupportedTypes>,
  setErrors: (
    update:
      | Record<string, string>
      | ((prev: Record<string, string>) => Record<string, string>)
  ) => void
) => void;
export type ValidateFieldParams = (
  fieldId: FieldIdType,
  value: SupportedTypes
) => void;
/** With `fieldIds`, checks only these fields and keeps the other errors. */
export type ValidateFormType = (
  form: FormDataCollectionType,
  fieldIds?: FieldIdType[]
) => Promise<boolean>;
export type ShouldShowFieldType = (field: FormFieldType) => boolean;
export type FetchDynamicOptionsType = (
  fieldId: FieldIdType,
  allValues?: Record<string, any>,
  pagination?: { page?: number; limit?: number }
) => Promise<any[] | void>;
export type GetFieldSchemaType = (fieldId: FieldIdType) => FormFieldType | null;
/**
 * Can return a promise: until it settles, the form ignores another submit.
 */
export type OnSubmitType = (values: any, isValid: boolean) => void;
export type IsLoadingType = boolean;

export type FormEventHandler<E> = (
  e: E,
  fieldId: FieldIdType,
  values: Record<string, any>,
  fieldSchema?: FormFieldType,
  formSchema?: FormDataCollectionType,
  // Not passed to onCustomFocus and onCustomBlur
  errors?: FormErrorsType
) => void;

export type CustomEventHandlers = {
  events?: Partial<{
    [K in
      | "onCustomChange"
      | "onCustomBlur"
      | "onCustomFocus"
      | "onCustomKeyDown"
      | "onCustomKeyUp"
      | "onCustomClick"
      | "onCustomMouseEnter"
      | "onCustomMouseLeave"
      | "onCustomMouseDown"
      | "onCustomContextMenu"
      | "onCustomUpload"
      | "onCustomChangeItems"
      | "onCustomAddItems"
      | "onCustomRemoveItems"
      | "onCustomSearch"
      | "onCustomRemove"]: FormEventHandler<any> | EventActions;
  }>;
};

export type FieldPropFunctionReturnParams = {
  fieldId: FieldIdType;
  values: Record<string, SupportedTypes>;
  fieldSchema: FormFieldType;
  formSchema: FormDataCollectionType;
};

export interface FieldPropFunction<P> {
  (params: FieldPropFunctionReturnParams): P;
}

export type FieldPropValue<T> =
  | T
  | {
      fn: FieldPropFunction<T>;
      dependsOn?: string[];
      defaultValue?: T;
      /** @deprecated Has no effect: `fn` has to return its value directly. */
      isAsync?: boolean;
    };

export type ProcessedFieldProps<T> = {
  [K in keyof T]: T[K] extends FieldPropFunction<infer U>
    ? U
    : T[K] extends FieldPropValue<infer V>
      ? V
      : T[K];
};
