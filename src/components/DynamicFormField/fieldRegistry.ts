//External libraries & tools import
import { ComponentType, useSyncExternalStore } from "react";

//Relative internal import
import CheckboxField from "../Fields/CheckboxField";
import DatePickerField from "../Fields/DatePickerField";
import InputField from "../Fields/InputField";
import RadioField from "../Fields/RadioField";
import SelectField from "../Fields/SelectField";
import TextareaField from "../Fields/TextareaField";

type FieldComponent = ComponentType<any>;
/** Has the component as the default, or by the name of its type. */
type FieldLoader = () => Promise<Record<string, FieldComponent>>;

// The types most forms use are bundled, so a form made of them renders
// completely in its first commit. The others are imported on demand, once per
// type, and rendered only after they have loaded. React.lazy is deliberately
// not used: a lazy component suspends on its first render even when its module
// is already loaded, and React 19 then holds the revealed fields back for up
// to 300 ms after the fallback appeared.
const components = new Map<string, FieldComponent>([
  ["text", InputField],
  ["number", InputField],
  ["email", InputField],
  ["tel", InputField],
  ["url", InputField],
  ["password", InputField],
  ["search", InputField],
  ["date", DatePickerField],
  ["select", SelectField],
  ["radio", RadioField],
  ["checkbox", CheckboxField],
  ["textarea", TextareaField],
]);

const layoutFields = () => import("../Fields/layoutFields");
const loaders = new Map<string, FieldLoader>([
  ["group", layoutFields],
  ["container", layoutFields],
  ["gridview", () => import("../Fields/GridViewField")],
  ["spacer", layoutFields],
  ["file", () => import("../Fields/InputFileField")],
  ["content", layoutFields],
  ["multiSelect", () => import("../Fields/MultiSelectField")],
  ["button", () => import("../Fields/ButtonField")],
  ["multiStep", () => import("../Fields/MultiStepField")],
  ["stepper", () => import("../Fields/StepperField")],
]);

const started = new Set<string>();
const loadErrors = new Map<string, unknown>();
const listeners = new Set<() => void>();
// A registered component may be React.lazy or suspend for its own data, so
// DynamicFormField keeps a Suspense boundary around these types only.
const registeredTypes = new Set<string>();

const isLoading = (type: string) =>
  !components.has(type) && !loadErrors.has(type) && loaders.has(type);

const load = (type: string) => {
  if (!started.has(type)) {
    started.add(type);
    loaders.get(type)!()
      .then(
        (module) => {
          // A registerField call made while this was loading wins.
          if (!components.has(type))
            components.set(type, module.default ?? module[type]);
        },
        (error) => {
          loadErrors.set(type, error);
        }
      )
      .then(() => listeners.forEach((listener) => listener()));
  }
};

// Plugin extension mechanism
export const registerField = (type: string, component: FieldComponent) => {
  components.set(type, component);
  registeredTypes.add(type);
};

export const unregisterField = (type: string) => {
  components.delete(type);
  loaders.delete(type);
  registeredTypes.delete(type);
};

/** Every type that is built in or was registered. */
export const knownFieldTypes = () => [...components.keys(), ...loaders.keys()];

export const isRegisteredField = (type: string) => registeredTypes.has(type);

/**
 * The component that renders a field type, or undefined for an unknown type.
 * If the type's chunk failed to load, the error is thrown to the nearest error
 * boundary, as React.lazy did.
 */
export const getFieldComponent = (type: string): FieldComponent | undefined => {
  if (loadErrors.has(type)) throw loadErrors.get(type);
  return components.get(type);
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const isOnDemand = (type: string) =>
  loaders.has(type) && !registeredTypes.has(type);

/**
 * Whether the components for all these field types can be rendered now.
 * Starts importing the missing ones and re-renders the caller once all of them
 * have loaded (or failed).
 */
export const useFieldComponents = (types: readonly string[]): boolean => {
  // Imports start during render rather than in an effect so they are already
  // in flight before the first commit; load() is idempotent.
  types.filter(isLoading).forEach(load);

  return useSyncExternalStore(
    subscribe,
    () => !types.some(isLoading),
    // A server that has rendered such a type before has it loaded, a browser
    // that hydrates the page does not. Both must render the same.
    () => !types.some(isOnDemand)
  );
};
