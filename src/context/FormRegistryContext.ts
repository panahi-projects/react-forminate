import { FormContextType, SupportedTypes } from "@/types";
import { createContext, useContext } from "react";
import {
  FormRegistryStoreContext,
  FormStoreContext,
  NOT_PROVIDED,
  overridable,
} from "./formStore";

// Create a map of form contexts keyed by formId
export type FormContextMap = {
  [formId: string]: {
    actions: Pick<
      FormContextType,
      | "setValue"
      | "validateField"
      | "validateForm"
      | "setTouched"
      | "setBlurred"
      | "fetchDynamicOptions"
      | "getFieldSchema"
      | "shouldShowField"
      | "observer"
      | "resetForm"
    >;
    values: Record<string, SupportedTypes>;
    errors: Record<string, string>;
    meta: Pick<
      FormContextType,
      | "dynamicOptions"
      | "dynamicOptionsState"
      | "formSchema"
      | "formOptions"
      | "touched"
      | "blurred"
    >;
  };
};

export const FormRegistryContext = overridable(
  createContext<{
    forms: FormContextMap;
    registerForm: (formId: string, context: FormContextMap[string]) => void;
    unregisterForm: (formId: string) => void;
  }>({
    forms: {},
    registerForm: () => {},
    unregisterForm: () => {},
  }),
  FormRegistryStoreContext
);

export const useFormReg = () => {
  const context = useContext(FormRegistryContext);
  if (!context) {
    throw new Error("useFormReg must be used within a FormRegistryProvider");
  }
  return context.forms;
};

// Keep existing contexts for backwards compatibility
export const FormActionsContext = overridable(
  createContext<FormContextMap[string]["actions"]>(null!),
  FormStoreContext
);
export const FormValuesContext = overridable(
  createContext<Record<string, SupportedTypes>>(NOT_PROVIDED),
  FormStoreContext
);
export const FormErrorsContext = overridable(
  createContext<Record<string, string>>(NOT_PROVIDED),
  FormStoreContext
);
export const FormMetaContext = overridable(
  createContext<FormContextMap[string]["meta"]>(null!),
  FormStoreContext
);
export const FormContext = overridable(
  createContext<FormContextType | undefined>(undefined),
  FormStoreContext
);
