import { ElementType } from "react";

/** The parts of a form that can be given classes. */
export type FormSlot =
  // form
  | "form"
  | "fields"
  | "submitContainer"
  | "submit"
  // fields with dynamicOptions
  | "optionsStatus"
  | "optionsRetry"
  // what the actions of an event say below the field
  | "eventMessage"
  // multiStep
  | "stepProgress"
  | "stepNav"
  | "stepLocked"
  // stepper
  | "stepper"
  | "stepperList"
  | "stepperItem"
  | "stepperButton"
  | "stepperMarker"
  | "stepperLabel"
  // every field
  | "container"
  | "label"
  | "required"
  | "description"
  | "error"
  // Takes the place of an error; without it the form moves when one comes or
  // goes, which can happen in the middle of a click.
  | "errorPlaceholder"
  // text, number, email, date, select, textarea, multiSelect, file...
  | "input"
  | "inputError"
  // checkbox and radio
  | "options"
  | "option"
  | "optionInput"
  | "optionLabel"
  // button
  | "button"
  // group
  | "group"
  | "legend"
  // multiSelect
  | "tag"
  | "tagRemove"
  | "clearAll"
  | "chevron"
  | "placeholder"
  | "dropdown"
  | "search"
  | "searchInput"
  | "dropdownOption"
  // gridview
  | "grid"
  | "gridItem"
  | "gridImage"
  | "gridLabel"
  | "gridPrice"
  | "pagination"
  | "pageButton"
  // file
  | "uploadIcon"
  | "filePreview"
  | "fileRemove";

export type FormClassNames = Partial<Record<FormSlot, string>>;

/** Native controls that a design system's components can replace. */
export type FormControl =
  | "input"
  | "textarea"
  | "select"
  | "checkbox"
  | "radio"
  | "button";

export interface FormTheme {
  /** Classes per part, for every field. */
  classNames?: FormClassNames;
  /** Classes per part for one field type; they replace the ones above. */
  fields?: Record<string, FormClassNames>;
  /** Leave out all default classes. */
  unstyled?: boolean;
  /**
   * Joins classes, e.g. tailwind-merge's twMerge. Default: a space.
   * Define it outside your component: a new function re-renders the fields.
   */
  mergeClassNames?: (...classNames: string[]) => string;
  /** Components to render instead of the native controls. */
  components?: Partial<Record<FormControl, ElementType>>;
}
