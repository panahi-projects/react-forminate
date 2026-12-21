import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import React, { useContext, useState } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DynamicForm, registerField } from "../src/components";
import {
  FormActionsContext,
  FormContext,
  FormErrorsContext,
  FormMetaContext,
  FormProvider,
  FormRegistryContext,
  FormRegistryProvider,
  FormValuesContext,
} from "../src/context";
import {
  useField,
  useForm,
  useFormActions,
  useFormError,
  useFormValue,
  useFormValues,
  useOptimizedField,
} from "../src/hooks";
import {
  FormContextType,
  FormDataCollectionType,
  FormProviderType,
} from "../src/types";

// A provider can wrap FormProvider and override any of the five public
// contexts. Each consumer must read the context it read before the form state
// moved into a store. The expected results were recorded by running this file
// on commit 35e2d67, the last one without the store.

const contexts = {
  FormContext,
  FormActionsContext,
  FormMetaContext,
  FormValuesContext,
  FormErrorsContext,
} as Record<string, React.Context<any>>;

let events: Record<string, string> = {};
let actions: string[] = [];
const brief = (value: any): string => {
  if (value instanceof File) return value.name;
  if (Array.isArray(value)) return `[${value.map(brief)}]`;
  return value && typeof value === "object"
    ? (value.formId ?? value.fieldId ?? "{}")
    : String(value);
};
// Overrides an action: records the call, then passes it on.
const spy = (name: string) => (current: any) => ({
  ...current,
  [name]: (...args: any[]) => {
    const call = `${name}(${args.map(brief)})`;
    if (!actions.includes(call)) actions.push(call);
    return current[name](...args);
  },
});
const set = (patch: Record<string, unknown>) => (current: any) => ({
  ...current,
  ...patch,
});
const nested = (key: string, patch: Record<string, unknown>) => (c: any) => ({
  ...c,
  [key]: { ...c[key], ...patch },
});
const tagObserver = (c: any) => ({
  ...c,
  observer: Object.assign(Object.create(c.observer), { tag: "override" }),
});
const alwaysShow = set({ shouldShowField: () => true });
const fixedSchema = set({ getFieldSchema: () => ({ fieldId: "override" }) });
// The grid reads its page limit from the schema.
const otherSchema = (c: any) => ({
  ...c,
  formSchema: {
    ...c.formSchema,
    formId: "override",
    fields: c.formSchema.fields.map((field: any) =>
      field.fieldId === "grid"
        ? {
            ...field,
            dynamicOptions: {
              ...field.dynamicOptions,
              pagination: { maxPage: 1 },
            },
          }
        : field
    ),
  },
});

type Override = {
  context: string;
  name: string;
  apply: (current: any) => any;
  // What it changes compared to the baseline.
  changes: Record<string, unknown>;
};
const nothing: Override = {
  context: "FormContext",
  name: "nothing",
  apply: (c) => c,
  changes: {},
};
const overrides: Override[] = [
  {
    context: "FormContext",
    name: "values",
    apply: nested("values", { name: "forced", grid: "g1" }),
    changes: {
      "load.grid": "G1 selected G1",
      "load.formContext": "forced||||grid|form|0||false|name",
      "typed.grid": "G1 selected G1",
      "typed.formContext": "forced|short|||grid|form|0||false|name",
      "name.onCustomFocus": "forced|form",
      "name.onCustomBlur": "forced|form",
      "city.onCustomChange": "forced|city|form|short",
      toolbar: "show|short|forced|false|name ",
    },
  },
  {
    context: "FormContext",
    name: "errors",
    apply: nested("errors", { name: "server" }),
    changes: {
      "load.formContext": "|server|||grid|form|0||false|name",
      "typed.formContext": "show|server|||grid|form|0||false|name",
      "name.onCustomChange": "show|name|form|server",
      "name.onCustomClick": "show|name|form|server",
      "city.onCustomChange": "show|city|form|server",
    },
  },
  {
    context: "FormContext",
    name: "touched",
    apply: nested("touched", { probe: true }),
    changes: {
      "load.formContext": "||true||grid|form|0||false|name",
      "typed.formContext": "show|short|true||grid|form|0||false|name",
    },
  },
  {
    context: "FormContext",
    name: "blurred",
    apply: nested("blurred", { probe: true }),
    changes: {
      "load.formContext": "|||true|grid|form|0||false|name",
      "typed.formContext": "show|short||true|grid|form|0||false|name",
    },
  },
  {
    context: "FormContext",
    name: "dynamicOptions",
    apply: nested("dynamicOptions", {
      city: ["x"],
      grid: [{ label: "G2", value: "g2" }],
    }),
    changes: {
      "load.grid": "G2 selected ",
      "load.formContext": "||||grid,city|form|0||false|name",
      "typed.grid": "G2 selected ",
      "typed.formContext": "show|short|||grid,city|form|0||false|name",
      submitted: "name=show,city=b,grid=g2,doc=a.txt,probe=set valid=false",
    },
  },
  {
    context: "FormContext",
    name: "formSchema",
    apply: otherSchema,
    changes: {
      "load.lastPage": true,
      "load.formContext": "||||grid|override|0||false|name",
      "typed.lastPage": true,
      "typed.formContext": "show|short|||grid|override|0||false|name",
      "name.onCustomChange": "show|name|override|",
      "name.onCustomClick": "show|name|override|",
      "city.onCustomChange": "show|city|override|short",
    },
  },
  {
    context: "FormContext",
    name: "formOptions",
    apply: set({
      formOptions: { validateFieldsOnBlur: false, disableDefaultStyling: true },
    }),
    changes: {
      "load.formContext": "||||grid|form|2||false|name",
      "typed.formContext": "show|short|||grid|form|2||false|name",
    },
  },
  {
    context: "FormContext",
    name: "setValue",
    apply: spy("setValue"),
    changes: {
      actions: ["setValue(name,show)", "setValue(city,b)", "setValue(grid,g1)"],
    },
  },
  {
    context: "FormContext",
    name: "setTouched",
    apply: spy("setTouched"),
    changes: { actions: ["setTouched(name,true)", "setTouched(city,true)"] },
  },
  {
    context: "FormContext",
    name: "setBlurred",
    apply: spy("setBlurred"),
    changes: { actions: ["setBlurred(name,true)", "setBlurred(city,true)"] },
  },
  {
    context: "FormContext",
    name: "validateField",
    apply: spy("validateField"),
    changes: { actions: ["validateField(probe,ctx)"] },
  },
  {
    context: "FormContext",
    name: "validateForm",
    apply: spy("validateForm"),
    changes: {},
  },
  {
    context: "FormContext",
    name: "resetForm",
    apply: spy("resetForm"),
    changes: { actions: ["resetForm()"] },
  },
  {
    context: "FormContext",
    name: "fetchDynamicOptions",
    apply: spy("fetchDynamicOptions"),
    changes: {
      actions: [
        "fetchDynamicOptions(grid,{},{})",
        "fetchDynamicOptions(probe,{})",
      ],
    },
  },
  {
    context: "FormContext",
    name: "shouldShowField",
    apply: alwaysShow,
    changes: {
      "load.formContext": "||||grid|form|0||true|name",
      "typed.formContext": "show|short|||grid|form|0||true|name",
    },
  },
  {
    context: "FormContext",
    name: "getFieldSchema",
    apply: fixedSchema,
    changes: {
      "load.formContext": "||||grid|form|0||false|override",
      "typed.formContext": "show|short|||grid|form|0||false|override",
      "name.onCustomChange": "show|override|form|",
      "name.onCustomClick": "show|override|form|",
      "city.onCustomChange": "show|override|form|short",
    },
  },
  {
    context: "FormContext",
    name: "observer",
    apply: tagObserver,
    changes: {
      "load.formContext": "||||grid|form|0|override|false|name",
      "typed.formContext": "show|short|||grid|form|0|override|false|name",
    },
  },
  {
    context: "FormActionsContext",
    name: "setValue",
    apply: spy("setValue"),
    changes: {
      actions: ["setValue(doc,a.txt)", "setValue(probe,set)"],
      toolbar: "show|short|show|false|name setValue(toolbar,x)",
    },
  },
  {
    context: "FormActionsContext",
    name: "setTouched",
    apply: spy("setTouched"),
    changes: {
      actions: [
        "setTouched(name,true)",
        "setTouched(city,true)",
        "setTouched(doc,true)",
      ],
    },
  },
  {
    context: "FormActionsContext",
    name: "setBlurred",
    apply: spy("setBlurred"),
    changes: { actions: ["setBlurred(doc,true)"] },
  },
  {
    context: "FormActionsContext",
    name: "validateField",
    apply: spy("validateField"),
    changes: {
      actions: [
        "validateField(name,show)",
        "validateField(city,b)",
        "validateField(probe,set)",
      ],
    },
  },
  {
    context: "FormActionsContext",
    name: "validateForm",
    apply: spy("validateForm"),
    changes: { actions: ["validateForm(form)"] },
  },
  {
    context: "FormActionsContext",
    name: "resetForm",
    apply: spy("resetForm"),
    changes: {},
  },
  {
    context: "FormActionsContext",
    name: "fetchDynamicOptions",
    apply: spy("fetchDynamicOptions"),
    changes: { actions: ["fetchDynamicOptions(probe,{})"] },
  },
  {
    context: "FormActionsContext",
    name: "shouldShowField",
    apply: alwaysShow,
    changes: {
      "load.extra": true,
      "load.actions": "|true|name",
      "typed.actions": "|true|name",
      toolbar: "show|short|show|true|name ",
    },
  },
  {
    context: "FormActionsContext",
    name: "getFieldSchema",
    apply: fixedSchema,
    changes: {
      "load.actions": "|false|override",
      "typed.actions": "|false|override",
      toolbar: "show|short|show|false|override ",
    },
  },
  {
    context: "FormActionsContext",
    name: "observer",
    apply: tagObserver,
    changes: {
      "load.field": "|||false|grid|form|override",
      "load.actions": "override|false|name",
      "typed.field": "|show|short|false|grid|form|override",
      "typed.actions": "override|false|name",
    },
  },
  {
    context: "FormMetaContext",
    name: "touched",
    apply: nested("touched", { probe: true }),
    changes: {
      "load.field": "|||true|grid|form|",
      "load.optimized": "|true|",
      "typed.field": "|show|short|true|grid|form|",
      "typed.optimized": "|true|",
    },
  },
  {
    context: "FormMetaContext",
    name: "blurred",
    apply: nested("blurred", { probe: true }),
    changes: { "load.optimized": "||true", "typed.optimized": "||true" },
  },
  {
    context: "FormMetaContext",
    name: "dynamicOptions",
    apply: nested("dynamicOptions", {
      city: ["x"],
      grid: [{ label: "G2", value: "g2" }],
    }),
    changes: {
      "load.city": " of ,x",
      "load.field": "|||false|grid,city|form|",
      "typed.city": " of ,x",
      "typed.field": "|show|short|false|grid,city|form|",
      submitted: "name=show,city=,grid=g1,doc=a.txt,probe=set valid=false",
    },
  },
  {
    context: "FormMetaContext",
    name: "formSchema",
    apply: otherSchema,
    changes: {
      "load.label": "undefined@override",
      "load.field": "|||false|grid|override|",
      "typed.label": "show@override",
      "typed.field": "|show|short|false|grid|override|",
      "name.onCustomFocus": "|override",
      "name.onCustomBlur": "show|override",
      "city.onCustomFocus": "show|override",
      "city.onCustomBlur": "show|override",
    },
  },
  {
    context: "FormMetaContext",
    name: "formOptions",
    apply: set({
      formOptions: { validateFieldsOnBlur: false, disableDefaultStyling: true },
    }),
    changes: {
      "load.styled": false,
      "typed.alerts": "",
      "typed.styled": false,
      "typed.field": "|show||false|grid|form|",
      "typed.formContext": "show||||grid|form|0||false|name",
      "city.onCustomChange": "show|city|form|",
      toolbar: "show||show|false|name ",
    },
  },
  {
    context: "FormValuesContext",
    name: "values",
    apply: set({ name: "forced", grid: "g1" }),
    changes: {
      "load.name": "forced",
      "load.label": "forced@form",
      "load.field": "|forced||false|grid|form|",
      "typed.name": "forced",
      "typed.label": "forced@form",
      "typed.field": "|forced|short|false|grid|form|",
      submitted: "name=forced,city=b,grid=g1,doc=a.txt,probe=set valid=false",
      reset: "forced",
      "name.onCustomClick": "forced|name|form|",
      "city.onCustomFocus": "forced|form",
      "city.onCustomBlur": "forced|form",
      "plain.onClick": "forced",
      "check.onClick": "forced|false",
      toolbar: "forced|short|show|false|name ",
    },
  },
  {
    context: "FormErrorsContext",
    name: "errors",
    apply: set({ name: "server" }),
    changes: {
      "load.alerts": "server",
      "load.field": "||server|false|grid|form|",
      "typed.alerts": "server",
      "typed.field": "|show|server|false|grid|form|",
      alerts: "server",
      toolbar: "show|server|show|false|name ",
    },
  },
  {
    context: "FormContext",
    name: "an object that inherits everything",
    apply: (c) => Object.create(c),
    changes: {},
  },
  {
    context: "FormActionsContext",
    name: "an object that inherits everything",
    apply: (c) => Object.create(c),
    changes: {},
  },
];

// Probe strings:
//   field        value|values.name|errors.name|touched|dynamicOptions|formId|observer
//   optimized    value|touched|blurred
//   formContext  name|error|touched|blurred|dynamicOptions|formId|options|observer|shows a hidden field|schema
//   actions      observer|shows a hidden field|schema
//   toolbar      useFormValue|useFormError|useForm().values|shows a hidden field|schema, then its calls
const baseline: Record<string, unknown> = {
  "load.name": "",
  "load.label": "undefined@form",
  "load.alerts": "",
  "load.styled": true,
  "load.city": " of ,a,b",
  "load.grid": "G1 selected ",
  "load.lastPage": false,
  "load.extra": false,
  "load.field": "|||false|grid|form|",
  "load.optimized": "||",
  "load.formContext": "||||grid|form|0||false|name",
  "load.actions": "|false|name",
  "typed.name": "show",
  "typed.label": "show@form",
  "typed.alerts": "short",
  "typed.styled": true,
  "typed.city": " of ,a,b",
  "typed.grid": "G1 selected ",
  "typed.lastPage": false,
  "typed.extra": true,
  "typed.field": "|show|short|false|grid|form|",
  "typed.optimized": "||",
  "typed.formContext": "show|short|||grid|form|0||false|name",
  "typed.actions": "|false|name",
  probe: "set",
  alerts: "short",
  submitted: "name=show,city=b,grid=g1,doc=a.txt,probe=set valid=false",
  reset: "",
  "name.onCustomFocus": "|form",
  "name.onCustomChange": "show|name|form|",
  "name.onCustomClick": "show|name|form|",
  "name.onCustomBlur": "show|form",
  "city.onCustomFocus": "show|form",
  "city.onCustomChange": "show|city|form|short",
  "city.onCustomBlur": "show|form",
  "plain.onClick": "show",
  "check.onClick": "show|false",
  actions: [],
  toolbar: "show|short|show|false|name ",
};

const handlers = (id: string) => ({
  ...Object.fromEntries(
    ["onCustomChange", "onCustomClick"].map((event) => [
      event,
      (
        _e: any,
        _id: string,
        values: any,
        field: any,
        schema: any,
        errors: any
      ) => {
        events[`${id}.${event}`] = [
          values.name,
          brief(field),
          schema.formId,
          errors.name,
        ].join("|");
      },
    ])
  ),
  ...Object.fromEntries(
    ["onCustomFocus", "onCustomBlur"].map((event) => [
      event,
      (_e: any, _id: string, values: any, _field: any, schema: any) => {
        events[`${id}.${event}`] = [values.name, schema.formId].join("|");
      },
    ])
  ),
});

// The library caches computed props by the content of the field, and options by
// their URL, so each case needs its own.
let cases = 0;
const createForm = () =>
  ({
    formId: "form",
    fields: [
      {
        fieldId: "name",
        type: "text",
        ariaLabel: `name ${++cases}`,
        label: {
          dependsOn: ["name"],
          fn: ({ values, formSchema }: any) =>
            `${values.name}@${formSchema.formId}`,
        },
        validation: [{ minLength: 10, message: "short" }],
        events: handlers("name"),
      },
      {
        fieldId: "city",
        type: "select",
        label: "City",
        options: ["a", "b"],
        events: handlers("city"),
      },
      {
        fieldId: "grid",
        type: "gridview",
        label: "Grid",
        dynamicOptions: {
          endpoint: `/grid/${cases}`,
          transformResponse: (res: any) => res,
        },
      },
      { fieldId: "doc", type: "file", label: "Doc" },
      {
        fieldId: "extra",
        type: "text",
        label: "Extra",
        visibility: { dependsOn: "name", condition: "equals", value: "show" },
      },
      { fieldId: "probe", type: "probe", label: "Probe" },
      {
        fieldId: "plain",
        type: "button",
        text: "Plain",
        onClick: (_e: any, values: any) => {
          events["plain.onClick"] = values.name;
        },
      },
      {
        fieldId: "check",
        type: "button",
        buttonType: "submit",
        text: "Check",
        onClick: (_e: any, values: any, isValid: boolean) => {
          events["check.onClick"] = [values.name, isValid].join("|");
        },
      },
      { fieldId: "reset", type: "button", buttonType: "reset", text: "Reset" },
    ],
  }) as unknown as FormDataCollectionType;

const describeForm = (form: any) =>
  [
    form.values.name,
    form.errors.name,
    form.touched.probe,
    form.blurred.probe,
    Object.keys(form.dynamicOptions),
    form.formSchema.formId,
    Object.keys(form.formOptions ?? {}).length,
    form.observer.tag,
    form.shouldShowField({ fieldId: "x", visibility: false }),
    brief(form.getFieldSchema("name")),
  ].join("|");

const Probe = (props: any) => {
  const field = useField<any>(props);
  const optimized = useOptimizedField<any>(props);
  const form = useFormActions();
  const text = {
    field: [
      field.fieldValue,
      field.values.name,
      field.errors.name,
      field.isTouched,
      Object.keys(field.dynamicOptions),
      field.formSchema.formId,
      (field.observer as any).tag,
    ].join("|"),
    optimized: [optimized.value, optimized.touched, optimized.blurred].join(
      "|"
    ),
    formContext: describeForm(optimized.formContext),
    actions: [
      (form.observer as any).tag,
      form.shouldShowField({ fieldId: "x", visibility: false } as any),
      brief(form.getFieldSchema("name")),
    ].join("|"),
  };
  return (
    <>
      <pre data-probe>{JSON.stringify(text)}</pre>
      <button
        type="button"
        id="probe-act"
        onClick={() => {
          field.setValue("probe", "set");
          field.validateField("probe", "set");
          optimized.formContext.validateField("probe", "ctx");
          void form.fetchDynamicOptions("probe", {});
          void optimized.formContext.fetchDynamicOptions("probe", {});
        }}
      />
    </>
  );
};

const Toolbar = () => {
  const form = useFormActions();
  return (
    <>
      <pre data-toolbar>
        {[
          useFormValue("name"),
          useFormError("name"),
          useForm().values.name,
          form.shouldShowField({ fieldId: "x", visibility: false } as any),
          brief(form.getFieldSchema("name")),
        ].join("|")}
      </pre>
      <button
        type="button"
        id="toolbar-act"
        onClick={() => form.setValue("toolbar", "x")}
      />
    </>
  );
};

// `shorthand` is React 19's <Context value>.
const Overriding = ({
  row,
  shorthand,
  children,
}: {
  row: Override;
  shorthand?: boolean;
  children: React.ReactNode;
}) => {
  const context = contexts[row.context];
  const Provider = shorthand ? (context as any) : context.Provider;
  return (
    <Provider value={row.apply(useContext(context))}>
      {!shorthand && <Toolbar />}
      {children}
    </Provider>
  );
};

const ways = {
  customProvider: (
    formData: FormDataCollectionType,
    row: Override,
    onSubmit: any
  ) => (
    <DynamicForm
      formData={formData}
      onSubmit={onSubmit}
      customProvider={({ children, ...props }: FormProviderType) => (
        <FormProvider {...props}>
          <Overriding row={row}>{children}</Overriding>
        </FormProvider>
      )}
    />
  ),
  "customProvider, <Context value>": (
    formData: FormDataCollectionType,
    row: Override,
    onSubmit: any
  ) => (
    <DynamicForm
      formData={formData}
      onSubmit={onSubmit}
      customProvider={({ children, ...props }: FormProviderType) => (
        <FormProvider {...props}>
          <Overriding row={row} shorthand>
            {children}
          </Overriding>
        </FormProvider>
      )}
    />
  ),
  "around DynamicForm": (
    formData: FormDataCollectionType,
    row: Override,
    onSubmit: any
  ) => (
    <FormProvider formSchema={formData}>
      <Overriding row={row}>
        <DynamicForm formData={formData} onSubmit={onSubmit} />
      </Overriding>
    </FormProvider>
  ),
};

const view = (root: HTMLElement) => {
  const $ = (selector: string) => root.querySelector<any>(selector);
  const texts = (selector: string) =>
    [...root.querySelectorAll(selector)].map((el) => el.textContent).join();
  return {
    name: $("#name").value,
    label: $("label[for=name]").textContent,
    alerts: texts("[role=alert]"),
    styled: $("#name").className !== "",
    city: `${$("#city").value} of ${[...$("#city").options].map((o: any) => o.value)}`,
    grid: `${texts("[role=radio]")} selected ${texts("[role=radio][aria-checked=true]")}`,
    lastPage: $(".grid-view-pagination button:last-child").disabled,
    extra: !!$("#extra"),
    ...JSON.parse($("[data-probe]").textContent),
  };
};

const observe = async (way: keyof typeof ways, row: Override) => {
  events = {};
  actions = [];
  const onSubmit = vi.fn();
  const { container: root } = render(ways[way](createForm(), row, onSubmit));
  const $ = (selector: string) =>
    root.querySelector<HTMLInputElement>(selector)!;
  await waitFor(() => {
    for (const id of [
      "#name",
      "#doc",
      "#check",
      "[data-probe]",
      "[role=radio]",
    ])
      expect($(id)).toBeTruthy();
  });
  await act(async () => {});
  const load = view(root);

  fireEvent.focus($("#name"));
  fireEvent.change($("#name"), { target: { value: "show" } });
  fireEvent.click($("#name"));
  await act(async () => {
    fireEvent.blur($("#name"));
  });
  const typed = view(root);

  fireEvent.focus($("#city"));
  fireEvent.change($("#city"), { target: { value: "b" } });
  fireEvent.blur($("#city"));
  fireEvent.click($("[role=radio]"));
  await act(async () => {
    fireEvent.change($("#doc"), {
      target: { files: [new File(["x"], "a.txt")] },
    });
  });
  fireEvent.click($("#probe-act"));
  const probe = view(root).field.split("|")[0];
  let toolbar = $("[data-toolbar]")?.textContent;
  await act(async () => {
    fireEvent.click($("#plain"));
  });
  await act(async () => {
    fireEvent.click($("#check"));
  });
  await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  const [submitted, isValid] = onSubmit.mock.calls[0];
  const done = view(root);
  await act(async () => {
    fireEvent.click($("#reset"));
  });
  const reset = view(root).name;
  const inForm = actions;
  actions = [];
  if (toolbar) {
    fireEvent.click($("#toolbar-act"));
    toolbar += ` ${actions}`;
  }
  cleanup();

  return {
    ...Object.fromEntries(
      Object.entries(load).map(([k, v]) => [`load.${k}`, v])
    ),
    ...Object.fromEntries(
      Object.entries(typed).map(([k, v]) => [`typed.${k}`, v])
    ),
    probe,
    alerts: done.alerts,
    submitted: `${Object.entries(submitted).map(([k, v]) => `${k}=${brief(v)}`)} valid=${isValid}`,
    reset,
    ...events,
    actions: inForm,
    toolbar,
  };
};

beforeAll(() => {
  registerField("probe", Probe);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => [{ label: "G1", value: "g1" }],
    }))
  );
});
afterAll(() => vi.unstubAllGlobals());

describe.each(Object.keys(ways) as (keyof typeof ways)[])("%s", (way) => {
  it.each([nothing, ...overrides])("$context: $name", async (row) => {
    // RECORD
    expect(await observe(way, row)).toEqual({
      ...baseline,
      ...row.changes,
      ...(way === "customProvider, <Context value>" && { toolbar: undefined }),
    });
  });
});

const byId = (root: HTMLElement, id: string) =>
  root.querySelector<HTMLInputElement>(`#${id}`)!;
const alerts = (root: HTMLElement) =>
  [...root.querySelectorAll("[role=alert]")].map((el) => el.textContent).join();

describe.each(Object.keys(ways) as (keyof typeof ways)[])(
  "an override that starts and stops, %s",
  (way) => {
    it.each(
      overrides.filter((o) =>
        [
          "FormContext: setValue",
          "FormActionsContext: shouldShowField",
          "FormMetaContext: dynamicOptions",
          "FormValuesContext: values",
          "FormErrorsContext: errors",
        ].includes(`${o.context}: ${o.name}`)
      )
    )("$context: $name", async (row) => {
      const On = React.createContext(false);
      const apply = (current: any) =>
        useContext(On) ? row.apply(current) : current;
      const form = ways[way](createForm(), { ...row, apply }, vi.fn());
      const { container: root, rerender } = render(
        <On.Provider value={false}>{form}</On.Provider>
      );
      await waitFor(() =>
        expect(root.querySelector("[role=radio]")).toBeTruthy()
      );
      await act(async () => {});
      const consoleError = vi.spyOn(console, "error");
      const name = byId(root, "name");
      act(() => name.focus());
      fireEvent.change(name, { target: { value: "typed" } });
      const look = () => ({
        name: name.value,
        alerts: alerts(root),
        cities: byId(root, "city").textContent,
        extra: !!byId(root, "extra"),
      });
      const off = {
        name: "typed",
        alerts: "",
        cities: "Select an optionab",
        extra: false,
      };
      expect(look()).toEqual(off);

      actions = [];
      rerender(<On.Provider value={true}>{form}</On.Provider>);
      expect(look()).toEqual({
        ...off,
        ...(row.name === "values" && { name: "forced" }),
        ...(row.name === "errors" && { alerts: "server" }),
        ...(row.name === "dynamicOptions" && { cities: "Select an optionx" }),
        ...(row.name === "shouldShowField" && { extra: true }),
      });
      fireEvent.change(name, { target: { value: "more" } });
      expect(actions).toEqual(
        row.name === "setValue" ? ["setValue(name,more)"] : []
      );

      actions = [];
      rerender(<On.Provider value={false}>{form}</On.Provider>);
      expect(look()).toEqual({ ...off, name: "more" });
      fireEvent.change(name, { target: { value: "again" } });
      expect(look()).toEqual({ ...off, name: "again" });
      expect(actions).toEqual([]);

      // The same input, still focused, and the same hooks in every render.
      expect(byId(root, "name")).toBe(name);
      expect(document.activeElement).toBe(name);
      expect(consoleError).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });
  }
);

describe("other places to override a context", () => {
  it("around the nested fields of a container", async () => {
    const setValue = vi.fn();
    const Scope = ({ children }: { children: React.ReactNode }) => {
      const form = useForm();
      return (
        <FormErrorsContext.Provider value={{ inner: "from the scope" }}>
          <FormContext.Provider
            value={{
              ...form,
              setValue: (id, value) => {
                setValue(id, value);
                form.setValue(id, value);
              },
            }}
          >
            {children}
          </FormContext.Provider>
        </FormErrorsContext.Provider>
      );
    };
    const { container: root } = render(
      <DynamicForm
        formData={
          {
            formId: "scoped",
            fields: [
              { fieldId: "outer", type: "text" },
              {
                fieldId: "box",
                type: "container",
                as: Scope,
                fields: [{ fieldId: "inner", type: "text" }],
              },
            ],
          } as unknown as FormDataCollectionType
        }
      />
    );
    await waitFor(() => expect(byId(root, "inner")).toBeTruthy());
    expect(alerts(root)).toBe("from the scope");
    fireEvent.change(byId(root, "outer"), { target: { value: "o" } });
    expect(setValue).not.toHaveBeenCalled();
    fireEvent.change(byId(root, "inner"), { target: { value: "i" } });
    expect(setValue).toHaveBeenCalledWith("inner", "i");
    expect(byId(root, "inner")).toHaveValue("i");
  });

  it("FormRegistryContext inside a FormRegistryProvider", async () => {
    const registered = vi.fn();
    const Override = ({ children }: { children: React.ReactNode }) => {
      const registry = useContext(FormRegistryContext);
      const form = registry.forms.reg;
      return (
        <FormRegistryContext.Provider
          value={{
            ...registry,
            registerForm: (id, entry) => {
              registered(id);
              registry.registerForm(id, entry);
            },
            forms: form
              ? { reg: { ...form, values: { a: `${form.values.a}!` } } }
              : {},
          }}
        >
          {children}
        </FormRegistryContext.Provider>
      );
    };
    const Reader = () => (
      <pre>
        {String(useFormValues("reg").a)} {String(useFormValue("a", "reg"))}
      </pre>
    );
    const formData = {
      formId: "reg",
      fields: [{ fieldId: "a", type: "text", label: "A" }],
    } as FormDataCollectionType;
    const { container: root } = render(
      <FormRegistryProvider>
        <Override>
          <DynamicForm formData={formData} />
          <Reader />
        </Override>
      </FormRegistryProvider>
    );
    await waitFor(() => expect(byId(root, "a")).toBeTruthy());
    fireEvent.change(byId(root, "a"), { target: { value: "x" } });
    await waitFor(() =>
      expect(root.querySelector("pre")).toHaveTextContent("x! x!")
    );
    expect(registered).toHaveBeenCalledWith("reg");
  });
});

describe("a customProvider that does not render FormProvider", () => {
  const useOwnForm = (formSchema: FormDataCollectionType) => {
    const [values, setValues] = useState<Record<string, any>>({ probe: "p" });
    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [blurred, setBlurred] = useState<Record<string, boolean>>({});
    return {
      values,
      errors: { name: "own error" } as Record<string, string>,
      touched,
      blurred,
      dynamicOptions: { city: ["own"], grid: [] },
      formSchema,
      formOptions: formSchema.options,
      observer: { subscribe: () => () => {} } as any,
      setValue: (id: string, value: any) =>
        setValues((prev) => ({ ...prev, [id]: value })),
      setTouched: (id: string, on: boolean) =>
        setTouched((prev) => ({ ...prev, [id]: on })),
      setBlurred: (id: string, on: boolean) =>
        setBlurred((prev) => ({ ...prev, [id]: on })),
      validateField: () => {},
      validateForm: async () => true,
      shouldShowField: (field: any) => field.fieldId !== "extra",
      fetchDynamicOptions: async () => {},
      getFieldSchema: () => null,
      resetForm: () => {},
    } as unknown as FormContextType;
  };
  const AllContexts = ({ children, formSchema }: FormProviderType) => {
    const form = useOwnForm(formSchema);
    return (
      <FormActionsContext.Provider value={form}>
        <FormValuesContext.Provider value={form.values}>
          <FormErrorsContext.Provider value={form.errors}>
            <FormMetaContext.Provider value={form}>
              <FormContext.Provider value={form}>
                {children}
              </FormContext.Provider>
            </FormMetaContext.Provider>
          </FormErrorsContext.Provider>
        </FormValuesContext.Provider>
      </FormActionsContext.Provider>
    );
  };
  // Crashed at 35e2d67.
  const OnlyFormContext = ({ children, formSchema }: FormProviderType) => (
    <FormContext.Provider value={useOwnForm(formSchema)}>
      {children}
    </FormContext.Provider>
  );

  it.each([
    ["all contexts", AllContexts],
    ["only FormContext", OnlyFormContext],
  ])("supplies %s", async (_what, provider) => {
    const onSubmit = vi.fn();
    const { container: root } = render(
      <DynamicForm
        formData={createForm()}
        onSubmit={onSubmit}
        customProvider={provider}
      />
    );
    await waitFor(() => expect(byId(root, "doc")).toBeTruthy());
    fireEvent.change(byId(root, "name"), { target: { value: "show" } });
    expect(byId(root, "name")).toHaveValue("show");
    expect(byId(root, "extra")).toBeNull();
    expect(byId(root, "city").textContent).toBe("Select an optionown");
    expect(alerts(root)).toBe("own error");
    await act(async () => {
      fireEvent.change(byId(root, "doc"), {
        target: { files: [new File(["x"], "a.txt")] },
      });
    });
    fireEvent.submit(root.querySelector("form")!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const [values, isValid] = onSubmit.mock.calls[0];
    expect(isValid).toBe(true);
    expect(values).toMatchObject({ name: "show", probe: "p" });
    expect(values.doc.name).toBe("a.txt");
  });
});
