import type {
  DynamicOptionsStateType,
  FieldDynamicOptionsType,
  FieldIdType,
  FormContextType,
  FormDataCollectionType,
  RequestAccessProps,
  SupportedTypes,
} from "@/types";
import { shallowEqual } from "@/utils/globalUtils";
import { Context, createContext, createElement, Provider } from "react";
import type { FormContextMap } from "./FormRegistryContext";

// Internal: not exported from the package. Fields subscribe to the parts of
// this state they show, so a keystroke re-renders the typed field and its
// dependents instead of every consumer of the form contexts.
export type FormState = {
  values: Record<string, SupportedTypes>;
  errors: Record<string, string>;
  touched: Record<FieldIdType, boolean>;
  blurred: Record<FieldIdType, boolean>;
  dynamicOptions: FieldDynamicOptionsType;
  dynamicOptionsState: DynamicOptionsStateType;
};
export type FormSlice = keyof FormState;

export type FormStoreReader = {
  getState: () => FormState;
  subscribe: (listener: () => void) => () => void;
  /** How often the form was reset; unknown for an overridden form. */
  resets?: number;
  /**
   * What still has to follow a change of a value with a `debounce`, as `run`
   * per source. A submit runs it first, or it could send a choice that is no
   * longer offered.
   */
  pending?: Map<unknown, () => Promise<unknown>>;
};

export type FormStore = FormStoreReader & {
  set: <K extends FormSlice>(
    slice: K,
    next: FormState[K] | ((prev: FormState[K]) => FormState[K])
  ) => void;
  setKey: <K extends FormSlice>(
    slice: K,
    key: string,
    value: FormState[K][string]
  ) => void;
  reset: (state: FormState) => void;
};

export const createFormStore = (initial: FormState): FormStore => {
  let state = initial;
  const listeners = new Set<() => void>();
  const commit = (next: FormState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const store: FormStore = {
    resets: 0,
    pending: new Map(),
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (slice, next) => {
      const prev = state[slice];
      const value =
        typeof next === "function"
          ? (next as (p: typeof prev) => typeof prev)(prev)
          : next;
      // Validation rebuilds the errors object even when nothing changed.
      if (!shallowEqual(prev, value)) commit({ ...state, [slice]: value });
    },
    setKey: (slice, key, value) => {
      const prev = state[slice];
      if (key in prev && Object.is(prev[key], value)) return;
      commit({ ...state, [slice]: { ...prev, [key]: value } });
    },
    reset: (next) => {
      store.resets!++;
      commit(next);
    },
  };
  return store;
};

type FormActions = FormContextMap[string]["actions"];

export type FormStoreContextValue = {
  store: FormStoreReader;
  // The same functions for the life of the form.
  actions: FormActions;
  // What the public contexts carry: a new object, with new functions for the
  // state-dependent actions, whenever the state those read changes.
  currentActions: () => FormActions;
  formSchema: FormDataCollectionType;
  formOptions: FormContextType["formOptions"];
  // Set when all of this comes from the public contexts (usePublicFormStore).
  // FormContext can then differ from the contexts the rest was read from.
  overridden?: boolean;
  formContext?: FormContextType;
};

export const FormStoreContext = createContext<FormStoreContextValue | null>(
  null
);

// For each FormContext value FormProvider created, the values it gave the
// actions, values, errors and meta contexts along with it. Anything else in
// one of those contexts comes from a provider that overrides it.
export const ownContextValues = new WeakMap<object, unknown[]>();

// The default of the contexts whose default is not null.
export const NOT_PROVIDED = {};

const ownProviders = new Map<unknown, unknown>();

// Whatever an app provides through a public context overrides the form's own
// state for everything below it. Its Provider therefore clears the internal
// context, which makes the hooks below read the public contexts, without them
// having to subscribe to those in every form.
export const overridable = <T>(
  context: Context<T>,
  internal: Context<any>
): Context<T> => {
  const Own = context.Provider;
  ownProviders.set(context, Own);
  context.Provider = (({ value, children }) =>
    createElement(Own, {
      value,
      children: createElement(internal.Provider, { value: null, children }),
    })) as Provider<T>;
  return context;
};

// The Provider for the library's own values, which override nothing.
export const ownProvider = <T>(context: Context<T>) =>
  ownProviders.get(context) as Provider<T>;

export type FormRegistry = {
  getForms: () => FormContextMap;
  subscribe: (listener: () => void) => () => void;
  registerForm: (formId: string, form: FormContextMap[string]) => void;
  unregisterForm: (formId: string) => void;
};

export const createFormRegistry = (): FormRegistry => {
  let forms: FormContextMap = {};
  const listeners = new Set<() => void>();
  const commit = (next: FormContextMap) => {
    forms = next;
    listeners.forEach((listener) => listener());
  };
  return {
    getForms: () => forms,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    registerForm: (formId, form) => commit({ ...forms, [formId]: form }),
    unregisterForm: (formId) => {
      const next = { ...forms };
      delete next[formId];
      commit(next);
    },
  };
};

// The registry behind FormRegistryContext. That context's value changes with
// every form's state, for the components that read it directly; this one never
// changes, so forms and the formId hooks subscribe only to what they need.
export const FormRegistryStoreContext = createContext<FormRegistry | null>(
  null
);

export type RequestAccess = RequestAccessProps & {
  /** The sites that dynamicOptions and images may use; any, if not set. */
  sites?: string[];
};

/** Set by DynamicForm, read by the FormProvider that sends the requests. */
export const RequestAccessContext = createContext<RequestAccess>({});

// The form's state, and with it every request, belongs to the outermost
// provider; an allowedOrigins below it would protect nothing. Without
// allowedEndpoints there, a refused request says so.
export const warnUnusedAccess = ({
  allowedOrigins,
  onRequest,
}: RequestAccess) =>
  (allowedOrigins || onRequest) &&
  console.error(
    "react-forminate: allowedOrigins only works on the outermost FormProvider, onRequest too."
  );

/** What the code for the actions of events, a chunk of its own, works with. */
export type FormInternals = {
  store: FormStore;
  /** Each `type/fieldId` that was rendered, of every form that shares the state. */
  shown: Set<string>;
  latest: {
    current: {
      formSchema: FormDataCollectionType;
      access: RequestAccess;
      dropDynamicOptions: (
        fieldId: FieldIdType,
        state?: "failed",
        options?: unknown[]
      ) => void;
    };
  };
};
