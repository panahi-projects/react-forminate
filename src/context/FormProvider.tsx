import {
  Observer,
  setDefaultsRecursively,
  shouldShowField,
  validateField as validateFieldOriginal,
  validateForm,
} from "@/helpers";
import {
  dependencyValues,
  haveDependenciesChanged,
  shouldRefetchOptions,
} from "@/helpers";
import { rangeRules } from "@/helpers/validation/validationStrategies";
import { useDynamicOptions } from "@/hooks";
import {
  DynamicOptionsCache,
  FieldIdType,
  FormDataCollectionType,
  FormFieldType,
  FormProviderType,
  SupportedTypes,
  SelectFieldType,
} from "@/types";
import {
  allFields,
  collectFieldDependencies,
  debounceOf,
  DEFAULT_DEBOUNCE,
  fieldProcessor,
  findFieldById,
  isChoiceField,
  pickProps,
  withValidFields,
} from "@/utils";
import { formOf, shownOf } from "@/utils/links";
import {
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  FormActionsContext,
  FormContext,
  FormContextMap,
  FormErrorsContext,
  FormMetaContext,
  FormRegistryContext,
  FormValuesContext,
} from "./FormRegistryContext";
import {
  createFormStore,
  FormState,
  FormStore,
  FormRegistry,
  FormRegistryStoreContext,
  FormStoreContext,
  ownContextValues,
  ownProvider,
  warnUnusedAccess,
} from "./formStore";

const ActionsProvider = ownProvider(FormActionsContext);
const ValuesProvider = ownProvider(FormValuesContext);
const ErrorsProvider = ownProvider(FormErrorsContext);
const MetaProvider = ownProvider(FormMetaContext);
const LegacyProvider = ownProvider(FormContext);

type FormActions = FormContextMap[string]["actions"];
type FormMeta = FormContextMap[string]["meta"];
type Latest = {
  current: {
    registry: Pick<FormRegistry, "registerForm" | "unregisterForm">;
    formSchema: FormDataCollectionType;
  } & Pick<
    ReturnType<typeof useDynamicOptions>,
    | "access"
    | "fetchDynamicOptions"
    | "cancelDynamicOptions"
    | "dropDynamicOptions"
  >;
};

// Rebuilds a value only when one of the things it is built from changes.
const memoizeLatest = <D extends unknown[], R>(build: (...deps: D) => R) => {
  let last: { deps: D; result: R } | undefined;
  return (...deps: D): R => {
    if (!last || deps.some((dep, i) => dep !== last!.deps[i]))
      last = { deps, result: build(...deps) };
    return last.result;
  };
};

// The actions are created once per form and read the latest state from the
// store, so their identities never change and calling one re-renders nothing
// beyond what the state change itself affects.
const createFormController = (
  store: FormStore,
  observer: Observer,
  latest: Latest
) => {
  const form = (observer.form = { store, latest, shown: new Set<string>() });
  const schema = () => latest.current.formSchema;
  const setErrors = (
    update: (prev: Record<string, string>) => Record<string, string>
  ) => store.set("errors", update);
  const timers = new Map<FieldIdType, ReturnType<typeof setTimeout>>();
  const pending = store.pending!;

  let mapsFor: FormDataCollectionType | undefined;
  let dependencyMap: Record<string, string[]> = {};
  // Fields whose `options` are computed from other values.
  let computedOptions: FormFieldType[] = [];
  let delays: Record<string, number | undefined> = {};
  const dependencyMaps = () => {
    const formSchema = schema();
    const { fields } = formSchema;
    if (formSchema !== mapsFor) {
      mapsFor = formSchema;
      delays = {};
      dependencyMap = collectFieldDependencies(fields);
      computedOptions = allFields(fields).filter((field) => {
        const { options } = field as { options?: unknown };
        return options && !Array.isArray(options);
      });
    }
    return { dependencyMap, computedOptions };
  };

  const fetchDynamicOptions: FormActions["fetchDynamicOptions"] = (...args) =>
    latest.current.fetchDynamicOptions(...args);

  // The latest validation of each field: an older one that finishes later must
  // not replace its result.
  // `checks` are the values that a running check of the form is about. The key
  // stays afterwards: such a check does not skip a field for being untouched.
  type Run = { checks?: FormState["values"] };
  const runs = new Map<FieldIdType, Run>();
  let formRun: Run | undefined;
  const runOf = (fieldId: FieldIdType) => runs.get(fieldId) ?? formRun;
  const checkField = (
    fieldId: FieldIdType,
    value: SupportedTypes,
    force = false
  ) => {
    const { values, touched } = store.getState();
    // The debounced check of a change that the form is being checked with would
    // only take the error away from the submit that waits for it.
    if (runOf(fieldId)?.checks === values && values[fieldId] === value) return;
    const run: Run = force ? { checks: undefined } : {};
    runs.set(fieldId, run);
    validateFieldOriginal(
      fieldId,
      value,
      schema(),
      values,
      (update) => {
        if (runs.get(fieldId) === run) setErrors(update);
      },
      touched,
      force
    );
  };

  // After a dependency change re-fetched a field's options, drop a selection
  // that is no longer among them (e.g. a city of the previous country).
  const clearValueMissingFromOptions = (
    fieldId: FieldIdType,
    fetchedOptions: unknown[]
  ) => {
    const current = store.getState().values[fieldId];
    if (current === undefined || current === null || current === "") return;
    const allowed = new Set(
      fetchedOptions.map((option) =>
        String(
          option && typeof option === "object" && "value" in option
            ? (option as { value: unknown }).value
            : option
        )
      )
    );
    if (Array.isArray(current)) {
      const kept = current.filter((item) => allowed.has(String(item)));
      if (kept.length !== current.length) setValue(fieldId, kept);
    } else if (!allowed.has(String(current))) {
      setValue(fieldId, "");
    }
  };

  const caches = new Map<FieldIdType, DynamicOptionsCache>();
  const loading = new Map<
    FieldIdType,
    { key: string; request: Promise<unknown> }
  >();
  // An answer for other values than the current ones would replace the options
  // and drop a choice that is offered. The first listener, so that the ones
  // that request options for the new values find it done.
  store.subscribe(() =>
    loading.forEach(({ key }, fieldId) => {
      const field = findFieldById(fieldId, schema().fields) as SelectFieldType;
      if (
        field &&
        JSON.stringify(dependencyValues(field, store.getState().values)) !== key
      ) {
        loading.delete(fieldId);
        // Without options of the previous values, those are requested again.
        if (!latest.current.cancelDynamicOptions(fieldId))
          caches.delete(fieldId);
      }
    })
  );
  // clearMissing: true drops a choice that is no longer offered, false keeps
  // it, and without it only a changed dependency drops it.
  const fetchIfStale = async (
    fieldId: string,
    values: Record<string, any>,
    clearMissing?: boolean
  ) => {
    const field = findFieldById(fieldId, schema().fields);
    if (!field || !isChoiceField(field) || !field.dynamicOptions) return;

    const lastValues = dependencyValues(field, values);
    // With fetchOnInit it follows every change at once, unless the schema asks
    // to wait: afterChange calls this again then.
    if (
      clearMissing === undefined &&
      Object.keys(lastValues).some((id) => pending.has(id))
    )
      return;
    const key = JSON.stringify(lastValues);
    const cache = caches.get(fieldId) ?? {};
    let current = loading.get(fieldId);
    // A request for the same values is left to finish.
    if (current?.key !== key) {
      if (!shouldRefetchOptions(field, cache, values)) return;
      current = { key, request: fetchDynamicOptions(fieldId, values) };
      loading.set(fieldId, current);
    }
    const changed = haveDependenciesChanged(field, cache, values);
    const isFirst = !cache.lastFetchTime;

    try {
      const options = await current!.request;
      const isLatest = loading.get(fieldId) === current;
      if (isLatest) {
        loading.delete(fieldId);
        caches.set(fieldId, { lastFetchTime: Date.now(), lastValues });
      }
      if (Array.isArray(options)) {
        if (clearMissing ?? changed)
          clearValueMissingFromOptions(fieldId, options);
      } else if (
        isLatest &&
        (changed || (clearMissing && isFirst && key !== "{}"))
      ) {
        // The request failed. What is there belongs to the previous values.
        latest.current.dropDynamicOptions(fieldId, "failed");
        if (clearMissing !== false)
          clearValueMissingFromOptions(
            fieldId,
            Array.isArray(field.options) ? field.options : []
          );
      }
    } catch (error) {
      loading.delete(fieldId);
      console.error(`Failed to fetch dynamicOptions for ${fieldId}`, error);
    }
  };

  const afterChange = (fieldId: FieldIdType, value: SupportedTypes) => {
    const formSchema = schema();
    const { values, errors, blurred } = store.getState();
    const { dependencyMap } = dependencyMaps();
    const dependents = dependencyMap[fieldId];
    if (dependents?.length) {
      dependents.forEach((dep) => observer.notify(dep));
    }

    const hasError = errors[fieldId] !== undefined;
    if (
      formSchema.options?.validateFieldsOnBlur === false ||
      blurred[fieldId] ||
      hasError
    ) {
      checkField(fieldId, value, hasError);
    }

    // An error can depend on this value too, e.g. through a computed required.
    Object.keys(errors).forEach((id) => {
      if (id === fieldId) return;
      const field = findFieldById(id, formSchema.fields);
      if (
        field &&
        fieldProcessor.readsValue(field, fieldId, values, formSchema)
      )
        checkField(id, values[id], true);
    });

    // Fields whose rules look at this value. They were not checked if nothing
    // has asked for the code of such rules.
    rangeRules?.then(
      ({ recheck }) =>
        recheck(fieldId, schema(), store.getState(), runOf, checkField),
      () => {}
    );

    // Only fetch for dependent fields
    return Promise.all(
      dependents?.map((dependentId) =>
        fetchIfStale(dependentId, values, true)
      ) ?? []
    );
  };

  const setValue = (fieldId: FieldIdType, value: SupportedTypes) => {
    // Only selections can be dropped, so forms without computed options skip it.
    const optionsOf = (field: FormFieldType): unknown =>
      (
        fieldProcessor.process(field, store.getState().values, schema()) as {
          options?: unknown;
        }
      ).options;
    const { computedOptions } = dependencyMaps();
    if (!(fieldId in delays))
      delays[fieldId] = debounceOf(
        findFieldById(fieldId, schema().fields),
        schema()
      );

    // One timer per field: typing in another field must not cancel the
    // checks still pending for this one.
    const stop = () => clearTimeout(timers.get(fieldId));
    const run = async () => {
      stop();
      await afterChange(fieldId, value);
      // Unless the value has changed again.
      if (pending.get(fieldId) === run) pending.delete(fieldId);
    };
    stop();
    timers.set(fieldId, setTimeout(run, delays[fieldId] ?? DEFAULT_DEBOUNCE));
    if (delays[fieldId] !== undefined) pending.set(fieldId, run);

    const optionsBefore = computedOptions.map(optionsOf);
    store.setKey("values", fieldId, value);

    // Drop a selection the new value no longer offers in the same update, so
    // that it can never be submitted.
    computedOptions.forEach((field, i) => {
      const options = optionsOf(field);
      if (options !== optionsBefore[i] && Array.isArray(options))
        clearValueMissingFromOptions(field.fieldId, options);
    });
  };

  const cancelPending = () => {
    timers.forEach(clearTimeout);
    timers.clear();
    pending.clear();
    runs.clear();
    formRun = undefined;
  };

  const actions: FormActions = {
    setValue,
    validateField: (fieldId, value) => checkField(fieldId, value),
    validateForm: async (_form, fieldIds) => {
      const { values, touched } = store.getState();
      const run: Run = { checks: values };
      if (fieldIds) fieldIds.forEach((id) => runs.set(id, run));
      else {
        runs.clear();
        formRun = run;
      }
      return await validateForm(
        schema(),
        values,
        (errors) => {
          run.checks = undefined;
          if (!fieldIds && run !== formRun) return;
          // Fields checked since then, or not at all, keep what they have.
          const isLatest = (id: string) => runs.get(id) === (fieldIds && run);
          store.set("errors", (prev) => ({
            ...pickProps(errors, isLatest),
            ...pickProps(prev, (id) => !isLatest(id)),
          }));
        },
        touched,
        true,
        fieldIds
      );
    },
    setTouched: (fieldId: string, isTouched: boolean) =>
      store.setKey("touched", fieldId, isTouched),
    setBlurred: (fieldId: string, isBlurred: boolean) =>
      store.setKey("blurred", fieldId, isBlurred),
    fetchDynamicOptions,
    getFieldSchema: (fieldId: string) => {
      const field = findFieldById(fieldId, schema().fields);
      return (
        field &&
        (fieldProcessor.process(
          field,
          store.getState().values,
          schema()
        ) as FormFieldType)
      );
    },
    shouldShowField: (field: FormFieldType) => {
      // Every field asks when it renders, also one of a form whose schema is
      // not known here.
      form.shown.add(`${field.type}/${field.fieldId}`);
      return shouldShowField(field, store.getState().values, schema());
    },
    observer,
    resetForm: () => {
      const requested = new Set([...caches.keys(), ...loading.keys()]);
      cancelPending();
      store.reset({
        ...store.getState(),
        values: setDefaultsRecursively(schema().fields),
        errors: {},
        touched: {},
        blurred: {},
      });
      // Options loaded for the values from before the reset.
      const { values } = store.getState();
      requested.forEach((fieldId) => {
        const field = findFieldById(fieldId, schema().fields) as
          | SelectFieldType
          | undefined;
        const parents = field
          ? Object.values(dependencyValues(field, values))
          : [];
        if (
          parents.length &&
          !field?.dynamicOptions?.fetchOnInit &&
          parents.every((value) => (value ?? "") === "")
        ) {
          // As before the first choice: nothing to ask for.
          caches.delete(fieldId);
          loading.delete(fieldId);
          latest.current.dropDynamicOptions(fieldId);
        } else fetchIfStale(fieldId, values, false);
      });
    },
  };

  // Everything the public contexts and the registry carry is replaced when the
  // state behind it changes, so that code comparing it (an effect or a memo
  // that depends on shouldShowField, say) runs again.
  const selectActions = memoizeLatest(
    (
      _values: FormState["values"],
      _touched: FormState["touched"],
      _formSchema: FormDataCollectionType
    ): FormActions => ({
      ...actions,
      validateField: (...args) => actions.validateField(...args),
      validateForm: (...args) => actions.validateForm(...args),
      getFieldSchema: (...args) => actions.getFieldSchema(...args),
      shouldShowField: (...args) => actions.shouldShowField(...args),
    })
  );
  const currentActions = () => {
    const { values, touched } = store.getState();
    return selectActions(values, touched, schema());
  };

  const selectMeta = memoizeLatest(
    (
      dynamicOptions: FormState["dynamicOptions"],
      dynamicOptionsState: FormState["dynamicOptionsState"],
      formSchema: FormDataCollectionType,
      touched: FormState["touched"],
      blurred: FormState["blurred"]
    ): FormMeta => ({
      dynamicOptions,
      dynamicOptionsState,
      formSchema,
      formOptions: formSchema.options,
      touched,
      blurred,
    })
  );
  const currentMeta = () => {
    const { dynamicOptions, dynamicOptionsState, touched, blurred } =
      store.getState();
    return selectMeta(
      dynamicOptions,
      dynamicOptionsState,
      schema(),
      touched,
      blurred
    );
  };

  return {
    actions,
    currentActions,
    currentMeta,
    fetchIfStale,
    dispose: cancelPending,
  };
};

type FormController = ReturnType<typeof createFormController>;

// Keeps the public contexts current for code that reads them directly. The
// built-in fields subscribe to the store instead, so a change here re-renders
// only those consumers.
const LegacyContexts = ({
  store,
  controller,
  children,
}: {
  store: FormStore;
  controller: FormController;
  children: ReactNode;
}) => {
  const state = useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState
  );
  const actions = controller.currentActions();
  const meta = controller.currentMeta();
  const legacy = useMemo(() => {
    const value = {
      ...actions,
      ...meta,
      values: state.values,
      errors: state.errors,
    };
    ownContextValues.set(value, [actions, state.values, state.errors, meta]);
    return value;
  }, [state, actions, meta]);

  return (
    <ActionsProvider value={actions}>
      <ValuesProvider value={state.values}>
        <ErrorsProvider value={state.errors}>
          <MetaProvider value={meta}>
            {/* Legacy context provider for backwards compatibility */}
            <LegacyProvider value={legacy}>{children}</LegacyProvider>
          </MetaProvider>
        </ErrorsProvider>
      </ValuesProvider>
    </ActionsProvider>
  );
};

const FormStateProvider: React.FC<FormProviderType> = ({
  children,
  formId: ownFormId,
  formSchema: givenSchema,
  ...ownAccess
}) => {
  const formSchema = useMemo(
    () => withValidFields(givenSchema, true),
    [givenSchema]
  );
  // An app can provide FormRegistryContext itself, without our registry.
  const registry =
    useContext(FormRegistryStoreContext) ?? useContext(FormRegistryContext);
  const [store] = useState(() =>
    createFormStore({
      values: setDefaultsRecursively(formSchema.fields),
      errors: {},
      touched: {},
      blurred: {},
      dynamicOptions: {},
      dynamicOptionsState: {},
    })
  );
  const [observer] = useState(() => new Observer());
  const { dynamicOptions, dynamicOptionsState, ...requests } =
    useDynamicOptions(formSchema, undefined, ownAccess);
  // Published after the commit, as the contexts did before the store: code
  // that awaits fetchDynamicOptions and then sets state from a stale closure
  // relies on an effect correcting it afterwards (GridViewField does).
  useEffect(() => {
    store.set("dynamicOptions", dynamicOptions);
    store.set("dynamicOptionsState", dynamicOptionsState);
  }, [store, dynamicOptions, dynamicOptionsState]);

  const latest: Latest = useRef(null!);
  latest.current = {
    registry,
    formSchema,
    ...requests,
  };

  const controller = useMemo(
    () => createFormController(store, observer, latest),
    [store, observer]
  );
  const { actions, currentActions, fetchIfStale } = controller;
  useEffect(() => controller.dispose, [controller]);

  // Fields can be added to the schema later; their defaults still count.
  useEffect(() => {
    const { values } = store.getState();
    const added = Object.entries(
      setDefaultsRecursively(formSchema.fields)
    ).filter(([fieldId]) => !(fieldId in values));
    if (added.length)
      store.set("values", { ...values, ...Object.fromEntries(added) });
  }, [store, formSchema.fields]);

  // Options with fetchOnInit load on mount, and again on later changes once
  // a value they depend on changed or their cache expired.
  useEffect(() => {
    const ids = allFields(formSchema.fields)
      .filter(
        (field) => isChoiceField(field) && field.dynamicOptions?.fetchOnInit
      )
      .map((field) => field.fieldId);
    if (!ids.length) return;
    let lastState: unknown;
    const fetchAll = () => {
      const { values, dynamicOptionsState } = store.getState();
      // Loading, or failing to load, is no reason to load again.
      if (dynamicOptionsState !== (lastState ??= dynamicOptionsState)) {
        lastState = dynamicOptionsState;
        return;
      }
      ids.forEach((fieldId) => fetchIfStale(fieldId, values));
    };
    fetchAll();
    return store.subscribe(fetchAll);
  }, [store, fetchIfStale, formSchema.fields]);

  const formId = ownFormId ?? formSchema.formId;
  useEffect(() => {
    const register = () => {
      const { values, errors } = store.getState();
      latest.current.registry.registerForm(formId, {
        values,
        errors,
        actions: controller.currentActions(),
        meta: controller.currentMeta(),
      });
    };
    register();
    const unsubscribe = store.subscribe(register);
    return () => {
      unsubscribe();
      latest.current.registry.unregisterForm(formId);
    };
  }, [formId, store, controller]);

  const form = observer.form!;
  const shown = shownOf.get(formSchema) ?? form.shown;
  form.shown.forEach((key) => shown.add(key));
  shownOf.set(formSchema, (form.shown = shown));
  formOf.set(formSchema, form);
  const storeContext = useMemo(
    () => ({
      store,
      actions,
      currentActions,
      formSchema,
      formOptions: formSchema.options,
    }),
    [store, actions, currentActions, formSchema]
  );

  return (
    <FormStoreContext.Provider value={storeContext}>
      <LegacyContexts store={store} controller={controller}>
        {children}
      </LegacyContexts>
    </FormStoreContext.Provider>
  );
};

export const FormProvider: React.FC<FormProviderType> = (props) => {
  // A provider inside another form's provider shares that form's state.
  const existingContext = useContext(FormContext);
  if (existingContext) {
    warnUnusedAccess(props);
    return <>{props.children}</>;
  }
  return <FormStateProvider {...props} />;
};
