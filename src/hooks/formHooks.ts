// formHooks.ts
import {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import type { SupportedTypes, FieldIdType, FormContextType } from "@/types";
import {
  FormActionsContext,
  FormContext,
  FormErrorsContext,
  FormMetaContext,
  FormRegistryContext,
  FormValuesContext,
} from "@/context";
import type { FormContextMap } from "@/context";
import {
  FormRegistryStoreContext,
  FormState,
  FormStoreContext,
  FormStoreReader,
} from "@/context/formStore";

type FormActions = FormContextMap[string]["actions"];

const noopSubscribe = () => () => {};

// The registered form for formId; re-renders the caller when it changes.
const useRegisteredForm = (formId: string) => {
  const registry = useContext(FormRegistryStoreContext);
  // An app can provide FormRegistryContext itself, without our registry.
  if (!registry) return useContext(FormRegistryContext)?.forms?.[formId];
  const read = () => registry.getForms()[formId];
  return useSyncExternalStore(registry.subscribe, read, read);
};

// The form's actions. Most components only call them from event handlers, so
// a state change re-renders the caller only once it has read an action that
// can shape what it renders.
const useTrackedActions = (
  subscribe: (listener: () => void) => () => void,
  getActions: () => FormActions | undefined
): FormActions | undefined => {
  const tracked = useRef<{
    inUse: boolean;
    from?: () => FormActions | undefined;
    actions?: FormActions;
  }>({ inUse: false }).current;
  const read = () => {
    const next = getActions();
    // setValue is the same for the life of a form, so a different one means
    // another form registered with the same id.
    if (
      tracked.inUse ||
      tracked.from !== getActions ||
      next?.setValue !== tracked.actions?.setValue
    ) {
      tracked.from = getActions;
      tracked.actions = next;
    }
    return tracked.actions;
  };
  const actions = useSyncExternalStore(subscribe, read, read);
  return useMemo(
    () =>
      actions && {
        ...actions,
        get getFieldSchema() {
          tracked.inUse = true;
          return actions.getFieldSchema;
        },
        get shouldShowField() {
          tracked.inUse = true;
          return actions.shouldShowField;
        },
      },
    [actions, tracked]
  );
};

// One entry of the enclosing form's state, re-rendering only when it changes.
const useOwnFormEntry = <S extends "values" | "errors">(
  store: FormStoreReader | undefined,
  slice: S,
  key: string
) => {
  const read = () =>
    store?.getState()[slice][key] as FormState[S][string] | undefined;
  return useSyncExternalStore(store?.subscribe ?? noopSubscribe, read, read);
};

// Values hooks
export const useFormValues = (
  formId?: string
): Record<string, SupportedTypes> => {
  if (formId) {
    return useRegisteredForm(formId)?.values || {};
  }
  return useContext(FormValuesContext);
};

export const useFormValue = (
  fieldId: string,
  formId?: string
): SupportedTypes => {
  const store = formId ? undefined : useContext(FormStoreContext)?.store;
  const value = useOwnFormEntry(store, "values", fieldId);
  if (store) return value;
  const values = useFormValues(formId);
  return values[fieldId];
};

// Actions hooks
export const useFormActions = (formId?: string): FormActions => {
  if (formId) {
    const registry = useContext(FormRegistryStoreContext);
    const actions = registry
      ? useTrackedActions(
          registry.subscribe,
          useCallback(
            () => registry.getForms()[formId]?.actions,
            [registry, formId]
          )
        )
      : useContext(FormRegistryContext)?.forms?.[formId]?.actions;
    return actions || ({} as FormActions);
  }
  const form = useContext(FormStoreContext);
  if (!form) return useContext(FormActionsContext);
  const actions = useTrackedActions(form.store.subscribe, form.currentActions);
  return form.overridden ? form.actions : actions!;
};

// Errors hooks
export const useFormErrors = (formId?: string): Record<string, string> => {
  if (formId) {
    return useRegisteredForm(formId)?.errors || {};
  }
  return useContext(FormErrorsContext);
};

export const useFormError = (fieldId: string, formId?: string): string => {
  const store = formId ? undefined : useContext(FormStoreContext)?.store;
  const error = useOwnFormEntry(store, "errors", fieldId);
  if (store) return error || "";
  const errors = useFormErrors(formId);
  return errors[fieldId] || "";
};

// Meta hooks
export const useFormMeta = (formId?: string) => {
  if (formId) {
    return useRegisteredForm(formId)?.meta || {};
  }
  return useContext(FormMetaContext);
};

// Legacy hook (backwards compatibility)
export const useForm = (formId?: string): FormContextType => {
  if (formId) {
    const ctx = useRegisteredForm(formId);
    if (ctx) {
      return {
        values: ctx.values,
        errors: ctx.errors,
        dynamicOptions: ctx.meta.dynamicOptions,
        formSchema: ctx.meta.formSchema,
        observer: ctx.actions.observer,
        formOptions: ctx.meta.formOptions,
        touched: ctx.meta.touched,
        blurred: ctx.meta.blurred,
        setTouched: ctx.actions.setTouched,
        setBlurred: ctx.actions.setBlurred,
        setValue: ctx.actions.setValue,
        validateField: ctx.actions.validateField,
        validateForm: ctx.actions.validateForm,
        shouldShowField: ctx.actions.shouldShowField,
        fetchDynamicOptions: ctx.actions.fetchDynamicOptions,
        getFieldSchema: ctx.actions.getFieldSchema,
        resetForm: ctx.actions.resetForm,
      };
    }
  }
  const context = useContext(FormContext);
  if (!context) {
    throw new Error("useForm must be used within a FormProvider");
  }
  return context;
};

// Convenience hooks
export const useFormTouched = (
  formId?: string
): Record<FieldIdType, boolean> => {
  const meta = useFormMeta(formId);
  return meta.touched;
};

export const useFormBlurred = (
  formId?: string
): Record<FieldIdType, boolean> => {
  const meta = useFormMeta(formId);
  return meta.blurred;
};

export const useFormSchema = (formId?: string) => {
  const meta = useFormMeta(formId);
  return meta.formSchema;
};

export const useFormOptions = (formId?: string) => {
  const meta = useFormMeta(formId);
  return meta.formOptions;
};

export const useFormDynamicOptions = (formId?: string) => {
  const meta = useFormMeta(formId);
  return meta.dynamicOptions;
};

export const useFormObserver = (formId?: string) => {
  const actions = useFormActions(formId);
  return actions.observer;
};

export const useFormFieldSchema = (fieldId: string, formId?: string) => {
  const actions = useFormActions(formId);
  return actions.getFieldSchema(fieldId);
};

export const useShouldShowField = (fieldId: string, formId?: string) => {
  const actions = useFormActions(formId);
  const fieldSchema = actions.getFieldSchema(fieldId);
  return fieldSchema ? actions.shouldShowField(fieldSchema) : false;
};
