import { Observer } from "@/helpers";
import { ComponentType, ReactElement } from "react";
import { FormFieldType } from "./fieldTypes";
import {
  FetchDynamicOptionsType,
  GetFieldSchemaType,
  IsLoadingType,
  OnSubmitType,
  SetValueType,
  ShouldShowFieldType,
  ValidateFieldParams,
  ValidateFormType,
} from "./functionTypes";
import { FormTheme } from "./themeTypes";
import {
  BaseUrlType,
  ChildrenType,
  Condition,
  DebounceType,
  DescriptionType,
  DynamicOptionsStateType,
  FieldClassNameType,
  FieldDisableDefaultStyling,
  FieldDynamicOptionsType,
  FieldIdType,
  FieldStyleType,
  FormErrorsType,
  FormIdType,
  FormValuesType,
  FunctionOrValue,
  OptionsStatusType,
  ShowSkeletonLoadingType,
  SupportedTypes,
  TitleType,
} from "./primitiveTypes";

export type SubmitDetailsType = {
  visible?: boolean;
  text?: string;
  className?: FieldClassNameType;
  styles?: FieldStyleType;
  containerClassName?: FieldClassNameType;
  containerStyles?: FieldStyleType;
  component?: React.ReactNode;
  /** While true, the form can't be submitted in any way. */
  disabled?: FunctionOrValue<boolean | Condition, FormPropContext>;
  /**
   * Shown while the form's `isLoading` is set, instead of "Submitting...".
   * With it, the button is also busy while the promise of onSubmit is pending.
   */
  loadingText?: string;
};
export type CustomProviderType = React.FC<FormProviderType>;

export interface FormOptions {
  validateFieldsOnBlur?: boolean;
  disableDefaultStyling?: FieldDisableDefaultStyling;
  theme?: FormTheme;
  scrollOnErrorValidation?: boolean;
  debounce?: DebounceType; // Default: 500
  dynamicOptionsStatus?: OptionsStatusType;
  skeleton?: {
    visible?: ShowSkeletonLoadingType;
    component?: ChildrenType;
  };
  submit?: SubmitDetailsType;
  loading?: {
    visible?: boolean;
    component?: ReactElement | ComponentType<{}>;
  };
  layout?: {
    layoutType: "grid" | "flex" | "block";
    layoutConfig?: React.CSSProperties & {
      // Grid system
      gridTemplateColumns?: string;
      gridTemplateRows?: string;
      gridTemplateAreas?: string;
      gap?: string;
      columnGap?: string;
      rowGap?: string;

      // Flex system
      alignItems?: string;
      justifyItems?: string;
      alignContent?: string;
      justifyContent?: string;
      alignSelf?: string;
      justifySelf?: string;
      flexDirection?: string;
      flexWrap?: string;
      flexGrow?: string;
      flexShrink?: string;
      flexBasis?: string;
      flex?: string;
      flexFlow?: string;
    };
  };
}

export interface FormDataCollectionType {
  formId: FormIdType;
  title?: TitleType;
  fields: FormFieldType[];
  baseUrl?: BaseUrlType;
  description?: DescriptionType;
  options?: FormOptions;
}

export interface FormContextType {
  values: FormValuesType;
  errors: FormErrorsType;
  dynamicOptions: FieldDynamicOptionsType;
  /** Of the fields whose options are being loaded or failed to load. */
  dynamicOptionsState?: DynamicOptionsStateType;
  formSchema: FormDataCollectionType;
  observer: Observer;
  formOptions?: FormOptions;
  touched: Record<FieldIdType, boolean>;
  setTouched: (fieldId: FieldIdType, isTouched: boolean) => void;
  blurred: Record<FieldIdType, boolean>;
  setBlurred: (fieldId: FieldIdType, isTouched: boolean) => void;
  setValue: SetValueType;
  validateField: ValidateFieldParams;
  validateForm: ValidateFormType;
  shouldShowField: ShouldShowFieldType;
  fetchDynamicOptions: FetchDynamicOptionsType;
  getFieldSchema: GetFieldSchemaType;
  resetForm: () => void;
}

/**
 * Origins, such as "https://api.example.com", that dynamicOptions may request
 * besides the page's own. Without it every address is allowed.
 */
export type AllowedOriginsType = string[];

export interface FormProviderType {
  formId?: FormIdType;
  formSchema: FormDataCollectionType;
  allowedOrigins?: AllowedOriginsType;
  children: ChildrenType;
}

export interface DynamicFormType {
  formId?: FormIdType;
  formData: FormDataCollectionType;
  onSubmit?: OnSubmitType;
  isLoading?: IsLoadingType;
  customProvider?: CustomProviderType;
  allowedOrigins?: AllowedOriginsType;
}

export interface FieldPropContext {
  fieldId: FieldIdType;
  values: Record<string, SupportedTypes>;
  fieldSchema: FormFieldType;
  formSchema: FormDataCollectionType;
}
export type FormPropContext = Pick<FieldPropContext, "values" | "formSchema">;

export interface CustomChangeEvent<T = any> {
  target: {
    value: T;
    name: string;
    type: string;
  };
  currentTarget: {
    value: T;
    name: string;
  };
  nativeEvent: Event;
  preventDefault: () => void;
  stopPropagation: () => void;
  isDefaultPrevented: () => boolean;
  isPropagationStopped: () => boolean;
  persist: () => void;
  type: string;
  timeStamp: number;
}
