import "@testing-library/jest-dom";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React, { useContext, useMemo, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DynamicForm } from "../src/components";
import {
  FormActionsContext,
  FormContext,
  FormProvider,
  FormRegistryContext,
  FormRegistryProvider,
  useFormReg,
} from "../src/context";
import {
  createFormStore,
  FormStoreContextValue,
} from "../src/context/formStore";
import {
  useForm,
  useFormActions,
  useFormErrors,
  useFormMeta,
  useFormValue,
  useFormValues,
  useOptimizedField,
} from "../src/hooks";
import { FormWatcher } from "../src/hooks/formStoreHooks";
import {
  FormDataCollectionType,
  FormFieldType,
  FormProviderType,
  TextFieldType,
} from "../src/types";

// Each field subscribes to the parts of the form state it shows. These cover
// the dependencies that subscription must not miss, nested at depth 2
// (container > group), where a field only sees its props as its parents
// resolved them.

// Validation and dependent fetches wait for a 500 ms pause per field.
const SETTLE = { timeout: 2000 };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const nest = (fields: unknown[]): FormFieldType[] =>
  [
    {
      fieldId: "box",
      type: "container",
      fields: [{ fieldId: "grp", type: "group", label: "Group", fields }],
    },
  ] as FormFieldType[];

const renderForm = (formData: FormDataCollectionType, onSubmit = vi.fn()) =>
  render(
    <DynamicForm
      formId={formData.formId}
      formData={formData}
      onSubmit={onSubmit}
    />
  );

const typeInto = (input: HTMLElement, value: string) => {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
};

afterEach(() => vi.restoreAllMocks());

describe("visibility at depth 2", () => {
  it("follows a string, an array, a computed and a legacy condition", async () => {
    renderForm({
      formId: "vis-deep",
      fields: [
        { fieldId: "role", type: "text", label: "Role" },
        { fieldId: "other", type: "text", label: "Other" },
        ...nest([
          {
            fieldId: "company",
            type: "text",
            label: "Company",
            visibility: {
              dependsOn: "role",
              condition: "equals",
              value: "employed",
            },
          },
          {
            fieldId: "school",
            type: "text",
            label: "School",
            visibility: {
              dependsOn: ["role"],
              condition: "equals",
              value: "student",
            },
          },
          {
            fieldId: "since",
            type: "text",
            label: "Since",
            visibility: {
              fn: ({ values }: { values: Record<string, unknown> }) =>
                values.role === "employed",
              dependsOn: ["role"],
            },
          },
          {
            fieldId: "budget",
            type: "text",
            label: "Budget",
            visibility: ({ values }: { values: Record<string, unknown> }) =>
              values.role === "student",
          },
        ]),
      ],
    });
    const role = await screen.findByLabelText(/^Role/);
    await screen.findByRole("group", { name: "Group" });
    expect(screen.queryByLabelText(/^Company/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^School/)).not.toBeInTheDocument();

    typeInto(role, "employed");
    expect(await screen.findByLabelText(/^Company/)).toBeInTheDocument();
    expect(await screen.findByLabelText(/^Since/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^School/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Budget/)).not.toBeInTheDocument();

    // An unrelated change keeps the visible fields and their input.
    typeInto(screen.getByLabelText(/^Company/), "Acme");
    typeInto(screen.getByLabelText(/^Other/), "x");
    expect(screen.getByLabelText(/^Company/)).toHaveValue("Acme");

    typeInto(role, "student");
    expect(await screen.findByLabelText(/^School/)).toBeInTheDocument();
    expect(await screen.findByLabelText(/^Budget/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Company/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Since/)).not.toBeInTheDocument();
  });
});

describe("computed props at depth 2", () => {
  it("recomputes label, required and options when their dependency changes", async () => {
    renderForm({
      formId: "computed-deep",
      fields: [
        { fieldId: "first", type: "text", label: "First" },
        ...nest([
          {
            fieldId: "greeting",
            type: "text",
            label: {
              fn: ({ values }: { values: Record<string, unknown> }) =>
                values.first ? `Hi ${values.first}` : "Nobody",
              dependsOn: ["first"],
            },
            required: {
              fn: ({ values }: { values: Record<string, unknown> }) =>
                values.first === "Ada",
              dependsOn: ["first"],
            },
          },
          {
            fieldId: "size",
            type: "select",
            label: "Size",
            options: {
              fn: ({ values }: { values: Record<string, unknown> }) =>
                values.first === "Ada" ? ["Large"] : ["Small"],
              dependsOn: ["first"],
            },
          },
        ]),
      ],
    });
    expect(await screen.findByLabelText(/^Nobody/)).toBeInTheDocument();
    expect(
      await screen.findByRole("option", { name: "Small" })
    ).toBeInTheDocument();

    typeInto(await screen.findByLabelText(/^First/), "Ada");
    const greeting = await screen.findByLabelText(/^Hi Ada/);
    expect(greeting).toHaveAttribute("aria-required", "true");
    expect(
      await screen.findByRole("option", { name: "Large" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Small" })).toBeNull();
  });
});

describe("equalTo at depth 2", () => {
  it("re-validates the nested confirm field when the password changes", async () => {
    renderForm({
      formId: "equal-to-deep",
      fields: nest([
        { fieldId: "password", type: "password", label: "Password" },
        {
          fieldId: "confirm",
          type: "password",
          label: "Confirm",
          validation: [
            {
              type: "equalTo",
              equalTo: "{{password}}",
              message: "Passwords differ.",
            },
          ],
        },
      ]),
    });
    const password = await screen.findByLabelText(/^Password/);
    const confirm = await screen.findByLabelText(/^Confirm/);

    typeInto(password, "secret1");
    fireEvent.blur(password);
    typeInto(confirm, "secret1");
    fireEvent.blur(confirm);
    await pause(600);
    expect(screen.queryByText("Passwords differ.")).not.toBeInTheDocument();

    typeInto(password, "secret2");
    expect(
      await screen.findByText("Passwords differ.", {}, SETTLE)
    ).toBeInTheDocument();
  });
});

describe("dependent options at depth 2", () => {
  it("re-fetches a nested select and clears a value missing from its options", async () => {
    const cities: Record<string, string[]> = {
      fr: ["Paris", "Lyon"],
      de: ["Berlin", "Munich"],
    };
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const code = String(input).match(/countries\/(\w+)\/cities/)?.[1];
        return new Response(JSON.stringify(cities[code ?? ""] ?? []));
      });
    const onSubmit = vi.fn();
    renderForm(
      {
        formId: "cascade-deep",
        fields: [
          {
            fieldId: "country",
            type: "select",
            label: "Country",
            options: [
              { value: "fr", label: "France" },
              { value: "de", label: "Germany" },
            ],
          },
          ...nest([
            {
              fieldId: "city",
              type: "select",
              label: "City",
              dynamicOptions: {
                endpoint: "/api/countries/{{country}}/cities",
                dependsOn: ["country"],
              },
            },
          ]),
        ],
      },
      onSubmit
    );
    const country = await screen.findByLabelText(/Country/);
    const city = (await screen.findByLabelText(/City/)) as HTMLSelectElement;

    fireEvent.change(country, { target: { value: "fr" } });
    await screen.findByRole("option", { name: "Paris" }, SETTLE);
    fireEvent.change(city, { target: { value: "Paris" } });
    expect(city.value).toBe("Paris");

    fireEvent.change(country, { target: { value: "de" } });
    await screen.findByRole("option", { name: "Berlin" }, SETTLE);
    await waitFor(() => expect(city.value).toBe(""));
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() =>
      expect(onSubmit.mock.lastCall?.[0]).toMatchObject({
        country: "de",
        city: "",
      })
    );
  });
});

describe("formId hooks", () => {
  const formData: FormDataCollectionType = {
    formId: "outside",
    fields: nest([
      {
        fieldId: "email",
        type: "email",
        label: "Email",
        required: true,
      },
    ]),
  };

  // Reads the form from outside it, through every formId hook.
  const Outside = () => {
    const values = useFormValues("outside");
    const errors = useFormErrors("outside");
    const meta = useFormMeta("outside");
    const form = useForm("outside");
    const forms = useFormReg();
    const { setValue, validateForm } = useFormActions("outside");
    return (
      <div>
        <output data-testid="values">{String(values.email ?? "")}</output>
        <output data-testid="errors">{String(errors.email ?? "")}</output>
        <output data-testid="touched">{String(!!meta.touched?.email)}</output>
        <output data-testid="legacy">{String(form.values?.email ?? "")}</output>
        <output data-testid="registry">
          {String(forms.outside?.values.email ?? "")}
        </output>
        <button type="button" onClick={() => setValue("email", "set@x.io")}>
          Set
        </button>
        <button type="button" onClick={() => validateForm(formData)}>
          Check
        </button>
      </div>
    );
  };

  // useForm(formId) needs the form registered, which happens after its
  // first render.
  const WhenRegistered = () => (useFormReg().outside ? <Outside /> : null);

  it("follow the form's values, errors and touched state", async () => {
    render(
      <FormRegistryProvider>
        <DynamicForm formId="outside" formData={formData} />
        <WhenRegistered />
      </FormRegistryProvider>
    );
    const email = await screen.findByLabelText(/^Email/);

    typeInto(email, "a@b.co");
    for (const id of ["values", "legacy", "registry"]) {
      await waitFor(() =>
        expect(screen.getByTestId(id)).toHaveTextContent("a@b.co")
      );
    }
    expect(screen.getByTestId("touched")).toHaveTextContent("true");

    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() => expect(email).toHaveValue("set@x.io"));
    expect(screen.getByTestId("values")).toHaveTextContent("set@x.io");

    typeInto(email, "");
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    await waitFor(() =>
      expect(screen.getByTestId("errors")).not.toHaveTextContent(/^$/)
    );
  });

  it("useFormValue re-renders a custom component only for its own value", async () => {
    let renders = 0;
    const Echo = () => {
      renders += 1;
      return (
        <output data-testid="echo">{String(useFormValue("a") ?? "")}</output>
      );
    };
    const form: FormDataCollectionType = {
      formId: "echo",
      fields: [
        { fieldId: "a", type: "text", label: "A" },
        { fieldId: "b", type: "text", label: "B" },
      ],
    };
    render(
      <FormProvider formSchema={form}>
        <Echo />
        <DynamicForm formData={form} />
      </FormProvider>
    );
    const a = await screen.findByLabelText(/^A/);
    const b = await screen.findByLabelText(/^B/);
    const before = renders;
    typeInto(b, "x");
    typeInto(b, "xy");
    await pause(600);
    expect(renders).toBe(before);

    typeInto(a, "hi");
    await waitFor(() =>
      expect(screen.getByTestId("echo")).toHaveTextContent("hi")
    );
  });
});

describe("FormWatcher", () => {
  it("does not miss a change that lands right after an entry is first watched", () => {
    const store = createFormStore({
      values: { a: 1 },
      errors: {},
      touched: {},
      blurred: {},
      dynamicOptions: {},
    });
    const watcher = new FormWatcher({ store } as FormStoreContextValue);
    const rendered = watcher.getSnapshot();
    store.setKey("values", "a", 2);
    expect(watcher.get("values", "a")).toBe(2);
    store.setKey("values", "a", 1);
    expect(watcher.getSnapshot()).not.toBe(rendered);
  });
});

// The actions always read the current state; a component that uses their
// result while it renders must also render again when that state changes.
describe("results of the actions during render", () => {
  const formData: FormDataCollectionType = {
    formId: "so",
    fields: [{ fieldId: "a", type: "text", label: "A" }],
  };
  const conditional = {
    fieldId: "vis",
    type: "text",
    visibility: ({ values }: { values: Record<string, unknown> }) =>
      values.a === "x",
  } as unknown as FormFieldType;

  type Actions = ReturnType<typeof useFormActions>;
  // Called directly, and through memos that depend on the function or on the
  // whole object.
  const Shown = ({ id, actions }: { id: string; actions: Actions }) => {
    const { shouldShowField } = actions;
    const byFunction = useMemo(
      () => shouldShowField?.(conditional),
      [shouldShowField]
    );
    const byObject = useMemo(
      () => actions.shouldShowField?.(conditional),
      [actions]
    );
    return (
      <output data-testid={id}>
        {`${!!shouldShowField?.(conditional)} ${!!byFunction} ${!!byObject}`}
      </output>
    );
  };
  const Hook = ({ formId }: { formId?: string }) => (
    <Shown id={formId ? "by-id" : "own"} actions={useFormActions(formId)} />
  );
  const Context = () => (
    <Shown id="context" actions={useContext(FormActionsContext)} />
  );
  const Legacy = () => <Shown id="legacy" actions={useForm()} />;
  const Field = (props: TextFieldType) => (
    <Shown id="field" actions={useOptimizedField(props).formContext} />
  );

  const expectShown = async (ids: string[], shown: boolean) => {
    for (const id of ids)
      await waitFor(() =>
        expect(screen.getByTestId(id)).toHaveTextContent(
          `${shown} ${shown} ${shown}`
        )
      );
  };

  it("follow the values inside the form", async () => {
    render(
      <FormProvider formSchema={formData} formId="so">
        <Hook />
        <Context />
        <Legacy />
        <Field fieldId="own" type="text" />
        <DynamicForm formData={formData} />
      </FormProvider>
    );
    const a = await screen.findByLabelText(/^A/);
    const ids = ["own", "context", "legacy", "field"];
    await expectShown(ids, false);
    typeInto(a, "x");
    await expectShown(ids, true);
    typeInto(a, "y");
    await expectShown(ids, false);
  });

  it("follow the values outside the form, with its formId", async () => {
    render(
      <FormRegistryProvider>
        <Hook formId="so" />
        <DynamicForm formData={formData} />
      </FormRegistryProvider>
    );
    const a = await screen.findByLabelText(/^A/);
    await expectShown(["by-id"], false);
    typeInto(a, "x");
    await expectShown(["by-id"], true);
    typeInto(a, "y");
    await expectShown(["by-id"], false);
  });

  it("getFieldSchema follows a new schema at the next change", async () => {
    const Label = () => (
      <output data-testid="label">
        {String(useFormActions("so").getFieldSchema?.("a")?.label)}
      </output>
    );
    const App = ({ children }: { children: React.ReactNode }) => {
      const [label, setLabel] = useState("A");
      return (
        <FormRegistryProvider>
          {children}
          <button type="button" onClick={() => setLabel("A2")}>
            Rename
          </button>
          <DynamicForm
            formData={{
              ...formData,
              fields: [{ ...formData.fields[0], label }],
            }}
          />
        </FormRegistryProvider>
      );
    };
    render(
      <App>
        <Label />
      </App>
    );
    const a = await screen.findByLabelText(/^A/);
    expect(screen.getByTestId("label")).toHaveTextContent("A");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    typeInto(a, "x");
    await waitFor(() =>
      expect(screen.getByTestId("label")).toHaveTextContent("A2")
    );
  });
});

describe("FormRegistryContext", () => {
  const formData: FormDataCollectionType = {
    formId: "rr",
    fields: [{ fieldId: "a", type: "text", label: "A" }],
  };
  const Reader = () => {
    const { forms } = useContext(FormRegistryContext);
    return (
      <output data-testid="direct">{JSON.stringify(forms.rr?.values)}</output>
    );
  };

  it("keeps a component that reads it directly up to date", async () => {
    render(
      <FormRegistryProvider>
        <Reader />
        <DynamicForm formData={formData} />
      </FormRegistryProvider>
    );
    typeInto(await screen.findByLabelText(/^A/), "hi");
    await waitFor(() =>
      expect(screen.getByTestId("direct")).toHaveTextContent('{"a":"hi"}')
    );
  });

  it("is still what a form registers in when an app provides its own", async () => {
    const OwnRegistry = ({ children }: { children: React.ReactNode }) => {
      const [forms, setForms] = useState<
        React.ContextType<typeof FormRegistryContext>["forms"]
      >({});
      return (
        <FormRegistryContext.Provider
          value={{
            forms,
            registerForm: (id, form) =>
              setForms((prev) => ({ ...prev, [id]: form })),
            unregisterForm: (id) =>
              setForms(({ [id]: _removed, ...rest }) => rest),
          }}
        >
          {children}
        </FormRegistryContext.Provider>
      );
    };
    const ById = () => (
      <output data-testid="by-id">{String(useFormValues("rr").a ?? "")}</output>
    );
    render(
      <OwnRegistry>
        <Reader />
        <ById />
        <DynamicForm formData={formData} />
      </OwnRegistry>
    );
    typeInto(await screen.findByLabelText(/^A/), "hi");
    await waitFor(() =>
      expect(screen.getByTestId("direct")).toHaveTextContent('{"a":"hi"}')
    );
    expect(screen.getByTestId("by-id")).toHaveTextContent("hi");
  });
});

describe("customProvider", () => {
  const formData: FormDataCollectionType = {
    formId: "custom",
    fields: [{ fieldId: "a", type: "text", label: "A" }],
  };
  const validated = vi.fn();
  const Override = ({ children }: { children: React.ReactNode }) => {
    const form = useForm();
    const actions = useContext(FormActionsContext);
    return (
      <FormContext.Provider
        value={{
          ...form,
          setValue: (id, value) => form.setValue(id, String(value).trim()),
        }}
      >
        <FormActionsContext.Provider
          value={{
            ...actions,
            validateForm: (schema) => {
              validated();
              return actions.validateForm(schema);
            },
          }}
        >
          {children}
        </FormActionsContext.Provider>
      </FormContext.Provider>
    );
  };
  const Custom = ({ children, ...props }: FormProviderType) => (
    <FormProvider {...props}>
      <Override>{children}</Override>
    </FormProvider>
  );

  it.each(["customProvider", "an enclosing provider"])(
    "fields and submit use the actions overridden by %s",
    async (how) => {
      validated.mockClear();
      const onSubmit = vi.fn();
      const form = (
        <DynamicForm
          formData={formData}
          onSubmit={onSubmit}
          customProvider={how === "customProvider" ? Custom : undefined}
        />
      );
      const { container } = render(
        how === "customProvider" ? (
          form
        ) : (
          <Custom formSchema={formData} formId="custom">
            {form}
          </Custom>
        )
      );
      const a = await screen.findByLabelText(/^A/);
      typeInto(a, "  hi ");
      await waitFor(() => expect(a).toHaveValue("hi"));
      fireEvent.submit(container.querySelector("form")!);
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      expect(onSubmit.mock.calls[0][0]).toEqual({ a: "hi" });
      expect(validated).toHaveBeenCalledTimes(1);
    }
  );
});

describe("per-field debounce", () => {
  it("typing in B within 500 ms does not cancel A's pending validation", async () => {
    renderForm({
      formId: "debounce",
      options: { validateFieldsOnBlur: false },
      fields: nest([
        {
          fieldId: "a",
          type: "text",
          label: "A",
          validation: [{ minLength: 3, message: "A is too short." }],
        },
        { fieldId: "b", type: "text", label: "B" },
      ]),
    });
    const a = await screen.findByLabelText(/^A/);
    const b = await screen.findByLabelText(/^B/);

    typeInto(a, "ab");
    await pause(200);
    typeInto(b, "x");
    await pause(200);
    typeInto(b, "xy");

    expect(
      await screen.findByText("A is too short.", {}, SETTLE)
    ).toBeInTheDocument();
  });
});
