import type { FormInternals, FormStoreContextValue } from "@/context/formStore";
import { isRegisteredField } from "@/components/DynamicFormField/fieldRegistry";
import {
  EventAction,
  EventActions,
  FormDataCollectionType,
  FormFieldType,
} from "@/types";
import { allFields, findFieldById, isChoiceField } from "@/utils";
import { evaluateCondition } from "@/utils/conditionUtils";
import { isMarker, sameShape, shallowEqual } from "@/utils/globalUtils";
import { Answer, createReader, isPlain } from "./placeholders";
import { msOf, sendRequest } from "./sendRequest";

const MAX_REQUESTS = 10;
const MAX_ACTIONS = 1000;
// How often an event may start its actions without any input by the user. What
// a run leads to can take any time, through options that load or a field that
// appears and takes the focus, so a clock can't tell an endless chain.
const MAX_RUNS = 20;
const INPUTS = ["keydown", "pointerdown", "click", "input", "change"];
let inputs = 0;
const countInput = () => void inputs++;
// More would keep the browser busy for seconds.
const MAX_ITEMS = 5000;

const ACTIONS: Record<keyof EventAction, 1> = {
  request: 1,
  onSuccess: 1,
  onError: 1,
  set: 1,
  setOptions: 1,
  message: 1,
  tone: 1,
  if: 1,
  then: 1,
  else: 1,
  run: 1,
};
const TONES = ["info", "success", "error"];
const DEFAULT_ON_ERROR: EventAction = {
  message: "The request failed. Please try again.",
  tone: "error",
};

type Values = Record<string, any>;
type Run = {
  controller: AbortController;
  values: Values;
  requests: number;
  actions: number;
};
export type Note = {
  text: string;
  tone: string;
  /** The value that the field had: another one makes the text outdated. */
  value: unknown;
  /** The run that still waits, for a text about that. */
  waiting?: Run;
};
/** What the mounted status of a field knows about its surroundings. */
export type Place = {
  context: FormStoreContextValue;
  formData?: FormDataCollectionType | null;
  form?: Element | null;
};

/** The runs and messages of all fields that share one state. */
export class FormRuns {
  readonly notes = new Map<string, Note>();
  readonly places = new Map<string, Place>();
  readonly runs = new Map<string, Run>();
  private counts = new Map<
    string,
    { inputs: number; at: string; runs: number }
  >();
  private listeners = new Set<() => void>();
  private fieldsWithOptions = new Set<string>();
  /** All that the form's own values have been. */
  private seen = new WeakSet<object>();

  constructor(readonly internals: FormInternals) {
    const { store } = internals;
    this.seen.add(store.getState().values);
    // The same function each time, so it is added only once.
    for (const type of INPUTS) window.addEventListener(type, countInput, true);
    let { resets } = store;
    store.subscribe(() => {
      this.seen.add(store.getState().values);
      if (store.resets === resets) return;
      resets = store.resets;
      this.runs.forEach((run) => run.controller.abort());
      this.notes.clear();
      this.fieldsWithOptions.forEach((id) => this.replaceOptions(id));
      this.fieldsWithOptions.clear();
      this.notify();
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private notify() {
    this.listeners.forEach((listener) => listener());
  }

  /** Counts a run, and tells whether there were too many without the user. */
  isEndless(key: string, cause?: any) {
    // From another window, which the listeners don't cover.
    if (INPUTS.includes(cause?.type)) countInput();
    // A field that appears below a resting pointer gets a mouse event as well.
    const at = `${cause?.screenX} ${cause?.screenY}`;
    const last = this.counts.get(key);
    const runs = last?.inputs === inputs && last.at === at ? last.runs + 1 : 1;
    this.counts.set(key, { inputs, at, runs });
    return runs > MAX_RUNS;
  }

  setNote(fieldId: string, note?: Note) {
    if (note) this.notes.set(fieldId, note);
    else this.notes.delete(fieldId);
    this.notify();
  }

  replaceOptions(fieldId: string, options?: unknown[]) {
    if (options) this.fieldsWithOptions.add(fieldId);
    this.internals.latest.current.dropDynamicOptions(
      fieldId,
      undefined,
      options
    );
  }

  /** The values as of now, or those of a context that the app put over them. */
  valuesOf({ formContext, store }: FormStoreContextValue): Values {
    const { values } = formContext ?? store.getState();
    // Its own ones can be newer than what was last rendered.
    return this.seen.has(values)
      ? this.internals.store.getState().values
      : values;
  }

  /** Ends the runs of a field, e.g. when the form is gone. */
  stop(fieldId: string) {
    this.runs.forEach((run, key) => {
      if (key.slice(key.indexOf("/") + 1) === fieldId) run.controller.abort();
    });
  }
}

const allRuns = new WeakMap<object, FormRuns>();
export const runsOf = ({
  formContext,
  actions,
}: FormStoreContextValue): FormRuns | undefined => {
  const form = (formContext?.observer ?? actions.observer)?.form;
  if (!form) return;
  let runs = allRuns.get(form.store);
  if (!runs) allRuns.set(form.store, (runs = new FormRuns(form)));
  return runs;
};

const isPrimitive = (value: unknown) =>
  value === null || ["string", "number", "boolean"].includes(typeof value);

const checkLength = (items: unknown[]) => {
  if (items.length > MAX_ITEMS)
    throw new Error(`the list has more than ${MAX_ITEMS} items`);
};

/** The value as the field can show it: some would take the form down. */
const fitValue = (field: FormFieldType, value: unknown): unknown => {
  const { type, options, dynamicOptions } = field as Values;
  if (isRegisteredField(type)) return value;
  const isList =
    type === "multiSelect" ||
    (type === "checkbox" && (options || dynamicOptions));
  const isEmpty = value == null || value === "";
  if (isList && Array.isArray(value)) checkLength(value);
  if (isList && isEmpty) return [];
  if (isEmpty) return "";
  const fits = isList
    ? Array.isArray(value) && value.every(isPrimitive)
    : isPrimitive(value) && type !== "file";
  if (!fits)
    throw new Error(
      `the value does not fit a "${type}" field, which takes ${isList ? "a list" : type === "file" ? 'only ""' : "a single value"}`
    );
  return value;
};

/** Only what an option consists of; the rest of an answer is left out. */
const toOption = (option: unknown) => {
  if (typeof option === "string") return option;
  if (typeof option === "number") return { value: option, label: option };
  if (isPlain(option)) {
    const { value, label = value, disabled } = option;
    if ([value, label].every((part) => part !== null && isPrimitive(part)))
      return { value, label, ...(disabled === true && { disabled }) };
  }
  throw new Error("an option has to be text or an object with value and label");
};

/**
 * Does what the actions of a field event say. Never rejects: what can't be done
 * is explained in the console and leaves the form as it is.
 */
export const runActions = async (
  firstContext: FormStoreContextValue,
  fieldId: string,
  event: string,
  given: unknown,
  cause?: any
): Promise<void> => {
  const explain = (problem: unknown) =>
    console.error(`react-forminate: ${event} of "${fieldId}":`, problem);
  const forms = runsOf(firstContext);
  if (!forms)
    return explain("Its actions need the FormProvider of the package.");

  const place = () => forms.places.get(fieldId);
  const context = () => place()?.context ?? firstContext;
  const values = () => forms.valuesOf(context());
  const { store, latest } = forms.internals;
  /** Whether a form with this state has rendered such a field. */
  const wasShown = (type: string, id: string) =>
    forms.internals.shown.has(`${type}/${id}`);
  const isGone = () => {
    const form = place()?.form;
    return form
      ? !form.isConnected
      : // Gone while this code was loading.
        cause?.target?.isConnected === false &&
          !document.getElementById(fieldId);
  };
  const schemas = () => [
    place()?.formData,
    context().formSchema,
    latest.current.formSchema,
  ];
  const fieldOf = (id: string) => {
    for (const schema of schemas()) {
      const field = findFieldById(id, schema?.fields);
      if (field) return field;
    }
  };
  /** The value, if every field that has this id can show it. */
  const fitAll = (field: FormFieldType, value: unknown) => {
    const { fieldId: id } = field;
    // One of another form with the same provider.
    if (wasShown("file", id)) fitValue({ type: "file" } as any, value);
    for (const schema of schemas())
      for (const other of allFields(schema?.fields))
        if (String(other.fieldId) === String(id)) fitValue(other, value);
    return fitValue(field, value);
  };
  const isPassword = (id: string) =>
    wasShown("password", id) ||
    schemas().some((schema) =>
      allFields(schema?.fields).some(
        // An id written as a number is the same key as its text.
        (field) => field.type === "password" && String(field.fieldId) === id
      )
    );

  if (isGone()) return;
  const key = `${event}/${fieldId}`;
  const earlier = forms.runs.get(key);
  // A second click with nothing changed: the first one is still at work.
  if (
    earlier &&
    !earlier.controller.signal.aborted &&
    shallowEqual(earlier.values, values())
  )
    return;
  earlier?.controller.abort();
  if (forms.isEndless(key, cause))
    return explain(
      "It is part of an endless chain of events, which ends here."
    );
  const controller = new AbortController();
  const { signal } = controller;
  const run: Run = {
    controller,
    values: values(),
    requests: 0,
    actions: 0,
  };
  forms.runs.set(key, run);
  if (forms.notes.get(fieldId)?.waiting?.controller.signal.aborted !== false)
    forms.setNote(fieldId);

  const say = (text: string, tone: string, waiting?: Run) =>
    forms.setNote(
      fieldId,
      text ? { text, tone, value: values()[fieldId], waiting } : undefined
    );
  const stopWaiting = () => {
    if (forms.notes.get(fieldId)?.waiting === run) forms.setNote(fieldId);
  };
  signal.addEventListener("abort", stopWaiting);

  /** `isOwn`: written in the schema, not put together by a function. */
  const readerFor = (answer: Answer, isOwn: boolean, used?: Values) =>
    createReader(answer, (id) => {
      if (!isOwn) {
        // It could be text that the server sent, to get at this value.
        explain(
          `"{{${id}}}" is not filled in in what "run" gives back. Use "values" in the function.`
        );
        return undefined;
      }
      if (isPassword(id)) {
        explain(`The password "${id}" is never used.`);
        return undefined;
      }
      const all = values();
      const isThere = Object.prototype.hasOwnProperty.call(all, id);
      if (!isThere && !fieldOf(id))
        explain(`There is no field for "{{${id}}}", so it stays empty.`);
      const value = isThere ? all[id] : undefined;
      if (used) used[id] = value;
      return value;
    });

  const send = async (
    request: NonNullable<EventAction["request"]>,
    answer: Answer,
    isOwn: boolean
  ) => {
    if (++run.requests > MAX_REQUESTS)
      throw new Error(`It sends more than ${MAX_REQUESTS} requests.`);
    const used: Values = Object.create(null);
    // An answer about other values than the current ones helps nobody.
    const stopWatching = store.subscribe(() => {
      const now = values();
      if (Object.keys(used).some((id) => !Object.is(now[id], used[id])))
        controller.abort();
    });
    try {
      return await sendRequest(request, {
        reader: readerFor(answer, isOwn, used),
        access: latest.current.access,
        baseUrl: context().formSchema.baseUrl,
        signal,
      });
    } finally {
      stopWatching();
    }
  };

  /** Whether an action is one, so that a typing mistake doesn't do half of it. */
  const check = (action: unknown): action is EventAction => {
    if (!isPlain(action)) {
      explain("An action has to be an object.");
      return false;
    }
    const unknown = Object.keys(action).filter((name) => !(name in ACTIONS));
    const problem = unknown.length
      ? `There is no action "${unknown[0]}".`
      : !("request" in action) && ("onSuccess" in action || "onError" in action)
        ? '"onSuccess" and "onError" need a "request" beside them.'
        : !("if" in action) && ("then" in action || "else" in action)
          ? '"then" and "else" need an "if" beside them.'
          : undefined;
    if (problem) explain(problem);
    return !problem;
  };

  const each = (
    targets: unknown,
    apply: (field: FormFieldType, template: unknown) => void
  ) => {
    for (const [id, template] of Object.entries(targets ?? {}))
      try {
        const field = fieldOf(id);
        if (!field) throw new Error("there is no such field");
        apply(field, template);
        // Not a change by the user, which would start this again.
        run.values = values();
      } catch (error) {
        explain(`"${id}" stays as it is: ${(error as Error).message}.`);
      }
  };

  const setValue = (id: string, value: unknown) => {
    const { formContext, actions } = context();
    (formContext ?? actions).setValue(id, value);
  };

  const perform = async (
    list: unknown,
    answer: Answer,
    isOwn = true
  ): Promise<void> => {
    for (const action of [list].flat()) {
      if (isGone()) controller.abort();
      if (signal.aborted) return;
      if (++run.actions > MAX_ACTIONS)
        throw new Error(`It does more than ${MAX_ACTIONS} things.`);
      if (action == null || !check(action)) continue;
      const { fill, valueOf } = readerFor(answer, isOwn);

      each(action.set, (field, template) =>
        setValue(field.fieldId, fitAll(field, fill(template)))
      );
      each(action.setOptions, (field, template) => {
        const { fieldId: id, type, dynamicOptions } = field as Values;
        if (isRegisteredField(type) || !isChoiceField(field))
          throw new Error(`a "${type}" field has no options`);
        if (dynamicOptions)
          throw new Error("its own dynamicOptions would replace them");
        const filled = fill(template);
        if (!Array.isArray(filled)) throw new Error("the options are no list");
        checkLength(filled);
        const options = filled.map(toOption);
        forms.replaceOptions(id, options);
        // Don't submit a choice that is no longer there.
        const offered = options.map((option) =>
          String(typeof option === "string" ? option : option.value)
        );
        const chosen = values()[id];
        if (Array.isArray(chosen)) {
          const kept = chosen.filter((item) => offered.includes(String(item)));
          if (kept.length < chosen.length) setValue(id, kept);
        } else if ((chosen ?? "") !== "" && !offered.includes(String(chosen)))
          setValue(id, "");
      });

      if ("message" in action) {
        const text = fill(action.message);
        const tone = action.tone ?? "info";
        if (text != null && !["string", "number"].includes(typeof text))
          explain("A message has to be text.");
        else say(String(text ?? ""), TONES.includes(tone) ? tone : "info");
      }

      if (action.run != null) {
        if (typeof action.run !== "function")
          explain(
            isMarker(action.run)
              ? '"run" holds a stored function, which works only in a schema that went through parseSchema.'
              : '"run" has to be a function.'
          );
        else {
          const all = values();
          const visible = Object.fromEntries(
            Object.entries(all).filter(([id]) => !isPassword(id))
          );
          const next: EventActions | void = await action.run({
            fieldId,
            value: visible[fieldId],
            values: visible,
            ...answer,
            signal,
          });
          await perform(next, answer, false);
          if (signal.aborted) return;
        }
      }

      if ("if" in action) {
        const holds = evaluateCondition(
          action.if,
          new Proxy(
            {},
            {
              // No placeholder: these are only compared, not sent.
              get: (_, name) =>
                isOwn || String(name).startsWith("$")
                  ? valueOf(String(name))
                  : readerFor(answer, true).valueOf(String(name)),
            }
          )
        );
        if (holds === undefined) throw new Error('"if" holds no condition.');
        await perform(holds ? action.then : action.else, answer, isOwn);
        if (signal.aborted) return;
      }

      if ("request" in action) {
        const { request } = action;
        if (!isPlain(request)) {
          explain('"request" has to be an object.');
          continue;
        }
        const delay = msOf(request.delay, 0);
        if (delay)
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, delay);
            signal.addEventListener("abort", () => {
              clearTimeout(timer);
              resolve();
            });
          });
        if (isGone()) controller.abort();
        if (signal.aborted) return;
        if (typeof request.loadingText === "string")
          say(request.loadingText, "loading", run);
        const { error, ...next } = await send(request as any, answer, isOwn);
        if (isGone()) controller.abort();
        if (signal.aborted) return;
        stopWaiting();
        // A status such as 404 can be an answer like any other.
        if (error && !(next.status! >= 300 && action.onError))
          explain(["The request failed.", error].join(" "));
        await perform(
          error ? (action.onError ?? DEFAULT_ON_ERROR) : action.onSuccess,
          next,
          isOwn
        );
      }
    }
  };

  try {
    // The functions in it are those of an earlier render, if the schema is
    // written inside a component.
    const current = (fieldOf(fieldId)?.events as Values | undefined)?.[event];
    await perform(sameShape(current, given) ? current : given, {});
  } catch (error) {
    if (!signal.aborted) explain(error);
  } finally {
    stopWaiting();
    if (forms.runs.get(key) === run) forms.runs.delete(key);
  }
};
