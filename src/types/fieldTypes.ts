import {
  HTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { dynamicOptionsType } from "./apiTypes";
import { CustomEventHandlers } from "./functionTypes";
import {
  BaseFieldParams,
  ChildrenType,
  ColumnsType,
  ComputedValue,
  DebounceType,
  ExtractFieldIds,
  FieldAsHTMLContainerTagType,
  FieldAutoCapitalizeType,
  FieldAutoCorrectType,
  FieldAutoFocusType,
  FieldButtonType,
  FieldCheckboxType,
  FieldClassNameType,
  FieldContainerType,
  FieldContentType,
  FieldDatepickerType,
  FieldDefaultValueType,
  FieldDescriptionType,
  FieldDisableDefaultStyling,
  FieldDisabledType,
  FieldGridViewType,
  FieldGroupType,
  FieldIdType,
  FieldInputFileType,
  FieldInputType,
  FieldLabelType,
  FieldLayout,
  FieldMultiStepType,
  FieldPlaceholderType,
  FieldRadioType,
  FieldRequiredMessageType,
  FieldRequiredType,
  FieldSelectType,
  FieldSingleNegativeAnswerValue,
  FieldSinglePositiveAnswerValue,
  FieldSpacerType,
  FieldSpellCheckType,
  FieldStepType,
  FieldStepperType,
  FieldStyleType,
  FieldTextareaColsType,
  FieldTextareaRowsType,
  FieldTextareaType,
  FieldTypeType,
  FieldVisibilityType,
  FileAcceptType,
  FileFileTypesType,
  FileMaxSizeMBType,
  FileMinFilesType,
  FileMultipleType,
  FilePresignedUrlFnType,
  FilePreviewType,
  FileRenameFileType,
  FileStorageFormatType,
  FileStoreLocallyType,
  FileUploadHeadersType,
  FileUploadMethodType,
  FileUploadUrlType,
  FormValuesType,
  FunctionalChildrenType,
  FunctionOrValue,
  GapType,
  HeightType,
  OptionsType,
  WidthType,
} from "./primitiveTypes";
import { FieldPropContext } from "./formTypes";
import { FormClassNames } from "./themeTypes";
import { FieldValidationRule } from "./validationsTypes";

export type FieldValueType =
  | string
  | number
  | boolean
  | readonly string[]
  | File
  | null
  | undefined;

export type SelectValueType = string | number | readonly string[] | undefined;
export type FileValueType =
  | File
  | File[]
  | FileList
  | string
  | string[]
  | ArrayBuffer
  | { [key: string]: any }
  | null;

export type FieldTypes =
  | FieldInputType
  | "select"
  | "checkbox"
  | "radio"
  | "container"
  | "group"
  | "multiStep"
  | "stepper"
  | "date"
  | "gridview"
  | "file"
  | "spacer"
  | "textarea"
  | "content"
  | string;

export type ExtraProps = {
  // Arbitrary key-value support
  [key: string]: unknown;
};

export interface BaseField extends CustomEventHandlers {
  fieldId: FieldIdType; // Unique identifier for the field (e.g., "user.email")
  type: FieldTypeType; // Field type (e.g., "text", "select", "file")

  // Presentation
  label?: FieldLabelType; // Display text or dynamic label function
  description?: FieldDescriptionType; // Help text shown below field

  // Validation
  required?: FieldRequiredType; // Whether field is mandatory
  requiredMessage?: FieldRequiredMessageType; // Custom required error message
  validation?: FieldValidationRule[]; // Array of validation rules

  // Layout & Styling
  className?: FieldClassNameType; // CSS classes for input element
  containerClassName?: FieldClassNameType; // CSS classes for wrapper div
  style?: FieldStyleType; // Inline styles for input element
  styles?: FieldStyleType; // Inline styles for input element
  containerStyles?: FieldStyleType; // Inline styles for wrapper
  labelClassName?: FieldClassNameType; // CSS classes for label
  labelStyles?: FieldStyleType; // Inline styles for label
  classNames?: FormClassNames; // CSS classes per part, added to the theme's
  disableDefaultStyling?: FieldDisableDefaultStyling;

  // Behavior
  visibility?: FieldVisibilityType; // Conditional display rules
  disabled?: FieldDisabledType; // Disabled state (static or dynamic)
  debounce?: DebounceType; // Over the form's options.debounce

  // Advanced
  fields?: FormFieldType[]; // Child fields (for group/container types)
  _defaultValue?: FieldDefaultValueType; // Initial value (internal use)
  params?: BaseFieldParams;

  // Accessibility additions
  ariaLabel?: string; // Alternative to visible label
  ariaLabelledby?: string; // ID reference for labeling element
  ariaDescribedby?: string; // ID reference for description
  ariaInvalid?: boolean | "true" | "false" | "grammar" | "spelling";
  ariaRequired?: boolean | "true" | "false";
  ariaDisabled?: boolean | "true" | "false";
  ariaHidden?: boolean | "true" | "false";
  ariaLive?: "off" | "assertive" | "polite";
  role?: string; // For custom widget roles

  // Customizable error and description props
  errorClassName?: string;
  errorStyles?: React.CSSProperties;
  descriptionClassName?: string;
  descriptionStyles?: React.CSSProperties;
  errorComponent?: React.ComponentType<{ error: string }>;
  descriptionComponent?: React.ComponentType<{
    description: FieldDescriptionType;
  }>;

  //additional props
  extraProps?: ExtraProps; //this will be used for the plug-in packages fields
  meta?: ExtraProps;

  // Grid system
  gridColumn?: number | string;
  gridRow?: number | string;
  offsetColumnStart?: number | string;
  offsetColumnEnd?: number | string;
  offsetColumnStartStyles?: FieldStyleType;
  offsetColumnEndStyles?: FieldStyleType;
  offsetStartChildren?: ChildrenType;
  offsetEndChildren?: ChildrenType;
}

export type ExcludingAttributes = "required" | "disabled" | "value" | "role";

export interface TextFieldType
  extends BaseField,
    Omit<InputHTMLAttributes<HTMLInputElement>, ExcludingAttributes> {
  type: FieldInputType;
  placeholder?: FieldPlaceholderType;
  autoCorrect?: FieldAutoCorrectType;
  autoCapitalize?: FieldAutoCapitalizeType;
  spellCheck?: FieldSpellCheckType;
  autoFocus?: FieldAutoFocusType;
  step?: FieldStepType;
  value?: FieldValueType;
}

export interface DateFieldType
  extends BaseField,
    Omit<InputHTMLAttributes<HTMLInputElement>, ExcludingAttributes> {
  type: FieldDatepickerType;
}

export interface SelectFieldType
  extends BaseField,
    Omit<SelectHTMLAttributes<HTMLSelectElement>, ExcludingAttributes> {
  type: FieldSelectType;
  options?: OptionsType[];
  dynamicOptions?: dynamicOptionsType;
  placeholder?: FieldPlaceholderType;
  value?: SelectValueType; // Add explicit value type
  validateOnChange?: boolean;
}

/** A React element or component, or text. In JSON, `{ "$host": "name" }`. */
export type FieldIcon = React.ReactNode | React.ComponentType<any>;

export interface MultiSelectFieldType extends SelectFieldType {
  /** In place of the arrow, the cross of a tag and the mark of an option. */
  icons?: Partial<Record<"chevron" | "remove" | "check", FieldIcon>>;
  debounceSearch?: number;
  showClearAll?: boolean;
}

export interface RadioFieldType extends BaseField {
  type: FieldRadioType;
  options: OptionsType[];
  dynamicOptions?: dynamicOptionsType;
  itemsClassName?: FieldClassNameType;
  innerItemsClassName?: FieldClassNameType;
  itemsStyles?: FieldStyleType;
  innerItemsStyles?: FieldStyleType;
  layout?: FieldLayout;
}

export interface CheckboxFieldType
  extends BaseField,
    Omit<SelectHTMLAttributes<HTMLSelectElement>, ExcludingAttributes> {
  type: FieldCheckboxType;
  options?: OptionsType[];
  dynamicOptions?: dynamicOptionsType;
  itemsClassName?: FieldClassNameType;
  itemsStyles?: FieldStyleType;
  singlePositiveAnswerValue?: FieldSinglePositiveAnswerValue;
  singleNegativeAnswerValue?: FieldSingleNegativeAnswerValue;
  layout?: FieldLayout;
}

export interface TextareaFieldType
  extends BaseField,
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, ExcludingAttributes> {
  type: FieldTextareaType;
  placeholder?: FieldPlaceholderType;
  rows?: FieldTextareaRowsType;
  cols?: FieldTextareaColsType;
  autoCorrect?: FieldAutoCorrectType;
  autoCapitalize?: FieldAutoCapitalizeType;
  spellCheck?: FieldSpellCheckType;
  autoFocus?: FieldAutoFocusType;
}

export interface GroupFieldType extends BaseField {
  type: FieldGroupType;
  as?: FieldAsHTMLContainerTagType | "fieldset";
  label: FieldLabelType;
  legendClassName?: FieldClassNameType;
  legendStyles?: FieldStyleType;
  styles?: FieldStyleType;
  /**
   * Only for a step of a `multiStep` field: while this holds, "Next" stops before
   * the step, and on it too if it gets locked there. It is no protection, so a server has to check it too.
   */
  stepLocked?: FieldDisabledType;
}

/** Shows its `fields`, each a group or container, one after the other. */
export interface MultiStepFieldType extends BaseField {
  type: FieldMultiStepType;
  fields: FormFieldType[];
  /** Default: "Next". The last step shows the form's submit button instead. */
  nextText?: string;
  /** Default: "Back". */
  backText?: string;
  /**
   * Default: "Step {{current}} of {{total}}". `{{label}}` is the label of the
   * step; an empty text hides the line.
   */
  progressText?: string;
  /** The `fieldId` of the step to start with. Read once, and after a reset. */
  initialStep?: FieldIdType;
  /**
   * Beside "Next" or the submit button while a locked step stops the user.
   * Default: "You can't continue yet: a step is locked."
   */
  lockedText?: string;
  /**
   * Called with the step on screen: when it is first shown, and whenever one of
   * these values changes. It can't change the step.
   */
  onStepChange?: (step: {
    stepId: string;
    current: number;
    total: number;
  }) => void;
}

/**
 * Shows the steps of a `multiStep` field and opens them. Its default look is
 * not in the main stylesheet: import `react-forminate/extras.css`.
 */
export interface StepperFieldType extends BaseField {
  type: FieldStepperType;
  /** The `fieldId` of the `multiStep` field. Default: the only one there is. */
  for?: FieldIdType;
  /** Default: "horizontal". The variant "bar" is always horizontal. */
  orientation?: "horizontal" | "vertical";
  /** Default: "numbers". */
  variant?: "numbers" | "dots" | "bar" | "tabs";
  /**
   * The steps that a click opens. Default: "visited", the earlier ones and
   * those already seen; "any" adds the later ones up to a locked one. The steps
   * on the way to a later one are checked as with "Next".
   */
  allow?: "none" | "visited" | "any";
  /** For screen readers, on a step that passed. Default: "completed". */
  doneText?: string;
  /** For screen readers, on a step with an error. Default: "has errors". */
  errorText?: string;
  /** For screen readers, on a locked step. Default: "locked". */
  lockedText?: string;
}

export interface GridViewFieldType extends BaseField {
  type: FieldGridViewType;
  required?: FieldRequiredType;
  dynamicOptions?: dynamicOptionsType;
  itemsClassName?: FieldClassNameType;
  itemsStyles?: FieldStyleType;
  styles?: FieldStyleType;
}

export interface SpacerFieldType extends BaseField {
  type: FieldSpacerType;
  as: FieldAsHTMLContainerTagType;
  width?: WidthType;
  height?: HeightType;
  children?: ChildrenType;
}

export interface ButtonFieldType extends BaseField {
  type: FieldButtonType;
  text: FieldLabelType;
  onClick: (
    event: React.MouseEvent<HTMLButtonElement>,
    formValues: FormValuesType,
    isValid?: boolean
  ) => void;
  disabled?: FieldDisabledType;
  loading?: boolean;
  size?: "small" | "medium" | "large";
  variant?: "primary" | "secondary" | "tertiary" | "link";
  buttonType?: "button" | "submit" | "reset";
  icon?: React.ReactNode | string;
  iconPosition?: "left" | "right";
  iconSize?: number;
  iconColor?: string;
  iconBackgroundColor?: string;
}

export interface FileMetadata {
  name: string;
  type: string;
  size: number;
  lastModified: number;
  [key: string]: any; // Allow additional custom metadata
}

export type FileValue =
  | File // Native File object
  | FileList // Native FileList
  | string // Base64 or blob URL
  | ArrayBuffer // Binary data
  | FileMetadata // Custom metadata object
  | File[] // Array of File objects
  | string[] // Array of URLs/base64 strings
  | ArrayBuffer[] // Array of ArrayBuffers
  | FileMetadata[] // Array of metadata objects
  | null;

export interface InputFileType
  extends BaseField,
    Omit<
      InputHTMLAttributes<HTMLInputElement>,
      | ExcludingAttributes
      | "value"
      | "accept"
      | "onUpload"
      | "onRemove"
      | "onError"
    > {
  type: FieldInputFileType;
  /** One beside the input, and one in place of "Remove". */
  icons?: Partial<Record<"upload" | "remove", FieldIcon>>;
  accept?: FileAcceptType;
  multiple?: FileMultipleType;
  maxSizeMB?: FileMaxSizeMBType;
  minFiles?: FileMinFilesType;
  preview?: FilePreviewType;
  /** @deprecated Has no effect. Upload the file in `onSubmit` or `onUpload`. */
  uploadUrl?: FileUploadUrlType;
  /** @deprecated Has no effect. Upload the file in `onSubmit` or `onUpload`. */
  uploadHeaders?: FileUploadHeadersType;
  /** @deprecated Has no effect. Upload the file in `onSubmit` or `onUpload`. */
  uploadMethod?: FileUploadMethodType;
  /** @deprecated Has no effect. Upload the file in `onSubmit` or `onUpload`. */
  presignedUrlFn?: FilePresignedUrlFnType;
  fileTypes?: FileFileTypesType;
  /** @deprecated Has no effect. */
  renameFile?: FileRenameFileType;
  /** @deprecated Has no effect. */
  storeLocally?: FileStoreLocallyType;
  storageFormat?: FileStorageFormatType;
  value?: FileValueType;
  onUpload?: (files: FileValue[], fieldId: string) => void;
  onRemove?: (file: FileValue, fieldId: string) => void;
  onError?: (error: Error, file: File) => void;
}

export type ProcessedFileValue<T extends FileStorageFormatType> =
  T extends "file"
    ? File
    : T extends "fileList"
      ? FileList
      : T extends "base64"
        ? string
        : T extends "blobUrl"
          ? string
          : T extends "arrayBuffer"
            ? ArrayBuffer
            : T extends "remoteUrl"
              ? File
              : T extends "metadata"
                ? FileMetadata
                : never;

export interface BaseContainerField<T extends FormFieldType[]>
  extends Omit<BaseField, "fields" | "as"> {
  type: FieldContainerType;
  as: FieldAsHTMLContainerTagType | React.ComponentType<any>;
  columns?: ColumnsType;
  gap?: GapType;
  fields: T;
  styles?: FieldStyleType;
  itemsStyles?: FieldStyleType;
  itemsClassName?: FieldClassNameType;
  children?: ChildrenType;
  header?: ChildrenType;
  footer?: ChildrenType;
  itemsParentAttributes?: {
    [K in ExtractFieldIds<T>]?: HTMLAttributes<HTMLElement> & {
      colSpan?: number;
      [key: string]: any;
    };
  };
  /**
   * Only for a step of a `multiStep` field: while this holds, "Next" stops before
   * the step, and on it too if it gets locked there. It is no protection, so a server has to check it too.
   */
  stepLocked?: FieldDisabledType;
}

export type ContainerFieldType = BaseContainerField<FormFieldType[]>;

export interface ContentFieldType extends BaseField {
  type: FieldContentType;
  as?: React.ElementType;
  content?: FunctionalChildrenType;
  /**
   * Shows an image: an address with http or https, a relative one, or a
   * `data:image/…` one. It is used as it is, without placeholders. With
   * `allowedOrigins`, `allowedEndpoints` or `onRequest`, only the sites that
   * `dynamicOptions` may use work.
   */
  src?: string;
  /** What the image says, for who can't see it; "" if it only decorates. */
  alt?: string;
  width?: WidthType;
  height?: HeightType;
}

type WithComputedOptions<T extends { options?: unknown }> = Omit<
  T,
  "options"
> & {
  options:
    | ComputedValue<OptionsType[]>
    | ((context: FieldPropContext) => OptionsType[]);
};

/** Fields whose options are computed from other values. */
export type ComputedOptionsFieldType =
  | WithComputedOptions<SelectFieldType>
  | WithComputedOptions<MultiSelectFieldType>
  | WithComputedOptions<RadioFieldType>
  | WithComputedOptions<CheckboxFieldType>;

type WithComputedPlaceholder<T extends { placeholder?: unknown }> = Omit<
  T,
  "placeholder"
> & {
  placeholder:
    | ComputedValue<FieldPlaceholderType>
    | ((context: FieldPropContext) => FieldPlaceholderType);
};

/** Fields whose placeholder is computed from other values. */
export type ComputedPlaceholderFieldType =
  | WithComputedPlaceholder<TextFieldType>
  | WithComputedPlaceholder<TextareaFieldType>
  | WithComputedPlaceholder<SelectFieldType>
  | WithComputedPlaceholder<MultiSelectFieldType>;

type PlainFieldType =
  | BaseField
  | TextFieldType
  | DateFieldType
  | SelectFieldType
  | RadioFieldType
  | CheckboxFieldType
  | GroupFieldType
  | MultiStepFieldType
  | StepperFieldType
  | GridViewFieldType
  | ContainerFieldType
  | TextareaFieldType
  | SpacerFieldType
  | InputFileType
  | ContentFieldType
  | MultiSelectFieldType
  | ButtonFieldType
  | ComputedOptionsFieldType
  | ComputedPlaceholderFieldType;

// The props that a component can read as plain values, because they are computed
// before it renders. So only a schema's type accepts them computed.
type WithComputedProps<T> = {
  [K in keyof T]: K extends
    | "className"
    | "labelClassName"
    | "description"
    | "validation"
    | "options"
    | "placeholder"
    ? FunctionOrValue<T[K]>
    : T[K];
};

/** Fields with any of these props computed from other values. */
export type ComputedPropsFieldType = WithComputedProps<PlainFieldType>;

export type FormFieldType = PlainFieldType | ComputedPropsFieldType;
