// Internal hooks: not exported from the package.
import {
  FormActionsContext,
  FormContext,
  FormErrorsContext,
  FormMetaContext,
  FormValuesContext,
} from "@/context/FormRegistryContext";
import {
  FormSlice,
  FormState,
  FormStoreContext,
  FormStoreContextValue,
  FormStoreReader,
  NOT_PROVIDED,
  ownContextValues,
} from "@/context/formStore";
import { FormFieldType, ProcessedFieldProps } from "@/types";
import { FieldProcessor } from "@/utils";
import { useContext, useMemo, useRef, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

// The form as the public contexts carry it, for a provider that supplies or
// overrides them: each part comes from the context its consumers have always
// read, or from FormContext if only that one is provided. The contexts
// re-render their consumers themselves, so each state gets a store of its own.
const usePublicFormStore = (): FormStoreContextValue => {
  const formContext = useContext(FormContext);
  const actions = useContext(FormActionsContext) ?? formContext;
  const meta = useContext(FormMetaContext) ?? formContext;
  let values = useContext(FormValuesContext);
  let errors = useContext(FormErrorsContext);
  if (formContext) {
    if (values === NOT_PROVIDED) values = formContext.values;
    if (errors === NOT_PROVIDED) errors = formContext.errors;
  }
  if (!actions || !meta)
    throw new Error("Form fields must be used within a FormProvider");
  return useMemo(() => {
    const { touched, blurred, dynamicOptions, formSchema, formOptions } = meta;
    const state = { values, errors, touched, blurred, dynamicOptions };
    return {
      store: { getState: () => state, subscribe: noopSubscribe },
      actions,
      currentActions: () => actions,
      formSchema,
      formOptions,
      overridden: true,
      formContext,
    };
  }, [formContext, actions, meta, values, errors]);
};

// For a form inside a provider that is not its own default one: the form's
// store, or the public contexts while one of them is overridden. That can
// change at any time, so it is the value that switches, not the hooks used.
export const useOverridableFormStore = (): FormStoreContextValue => {
  const form = useContext(FormStoreContext);
  const publicForm = usePublicFormStore();
  const own = ownContextValues.get(useContext(FormContext)!);
  const overridden = [
    useContext(FormActionsContext),
    useContext(FormValuesContext),
    useContext(FormErrorsContext),
    useContext(FormMetaContext),
  ].some((value, i) => value !== own?.[i]);
  return form && !overridden ? form : publicForm;
};

// Whether the internal context is null depends only on which providers are
// above a component, so the branch stays the same while it is mounted.
export const useFormStore = (): FormStoreContextValue =>
  useContext(FormStoreContext) ?? usePublicFormStore();

// One per subscribed component, so it is kept small: the watched entries are
// two parallel arrays (a whole slice has key undefined) and the methods live
// on the prototype.
export class FormWatcher {
  store: FormStoreReader;
  private snapshot: FormState;
  private slices: FormSlice[] = [];
  private keys: (string | undefined)[] = [];

  constructor(public context: FormStoreContextValue) {
    this.store = context.store;
    this.snapshot = context.store.getState();
  }

  // Stays the same object until something this component watches changes.
  getSnapshot = () => {
    const next = this.store.getState();
    if (next !== this.snapshot && this.changed(next)) this.snapshot = next;
    return this.snapshot;
  };

  private changed(next: FormState) {
    for (let i = 0; i < this.slices.length; i++) {
      const prev = this.snapshot[this.slices[i]];
      const curr = next[this.slices[i]];
      if (prev === curr) continue;
      const key = this.keys[i];
      if (key === undefined || !Object.is(prev[key], curr[key])) return true;
    }
    return false;
  }

  watch(slice: FormSlice, key?: string) {
    for (let i = 0; i < this.slices.length; i++) {
      if (
        this.slices[i] === slice &&
        (this.keys[i] === undefined || this.keys[i] === key)
      ) {
        return;
      }
    }
    this.slices.push(slice);
    this.keys.push(key);
    // Compare the new entry from what this render reads, not from an older
    // state it was not watched in.
    this.snapshot = this.store.getState();
  }

  // Read the latest state, re-rendering when the entry (or slice) changes.
  get(slice: FormSlice, key: string): any {
    this.watch(slice, key);
    return this.store.getState()[slice][key];
  }

  all<S extends FormSlice>(slice: S): FormState[S] {
    this.watch(slice);
    return this.store.getState()[slice];
  }
}

// Subscribes the component to the form store; it re-renders only for the
// entries it reads through the returned watcher.
export const useFormWatch = (): FormWatcher => {
  const context = useFormStore();
  const ref = useRef<FormWatcher | null>(null);
  if (ref.current?.store !== context.store)
    ref.current = new FormWatcher(context);
  const watcher = ref.current;
  watcher.context = context;
  useSyncExternalStore(
    context.store.subscribe,
    watcher.getSnapshot,
    watcher.getSnapshot
  );
  return watcher;
};

// The values a field's processed props and visibility are computed from:
// those its computed props declare (the processor caches on exactly these)
// plus the field its visibility condition reads.
const renderDependencies = (field: FormFieldType): string[] => {
  const deps = FieldProcessor.getInstance().getFieldDependencies(field);
  const visibility = field.visibility;
  if (
    visibility &&
    typeof visibility === "object" &&
    "dependsOn" in visibility &&
    typeof visibility.dependsOn === "string"
  ) {
    deps.push(visibility.dependsOn);
  }
  return deps;
};

export const useProcessedField = <T extends FormFieldType>(
  watcher: FormWatcher,
  field: T
) => {
  const { formSchema, actions } = watcher.context;
  renderDependencies(field).forEach((key) => watcher.watch("values", key));
  const { values } = watcher.store.getState();
  const processedProps: ProcessedFieldProps<T> = useMemo(
    () => FieldProcessor.getInstance().process(field, values, formSchema),
    [field, values, formSchema]
  );
  return {
    processedProps,
    isVisible: actions.shouldShowField(processedProps as FormFieldType),
  };
};
