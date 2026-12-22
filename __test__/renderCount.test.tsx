import "@testing-library/jest-dom";
import { act, fireEvent, render, screen } from "@testing-library/react";
import React, { Profiler, useContext } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { DynamicForm, registerField } from "../src/components";
import { DynamicFormField } from "../src/components/DynamicFormField";
import {
  FormProvider,
  FormRegistryContext,
  FormRegistryProvider,
} from "../src/context";
import { useFormActions, useFormValue, useOptimizedField } from "../src/hooks";
import { FormDataCollectionType, FormProviderType } from "../src/types";

// Older builds preload field chunks with requestIdleCallback, which jsdom lacks.
globalThis.requestIdleCallback ??= ((cb: IdleRequestCallback) =>
  setTimeout(() => cb({} as IdleDeadline), 0)) as any;

// Longer than FormProvider's 500 ms debounce, so its delayed commit is counted.
const DEBOUNCE_MS = 600;
const FIELD_COUNT = 20;

const schema: FormDataCollectionType = {
  formId: "render-count",
  fields: Array.from({ length: FIELD_COUNT }, (_, i) => ({
    fieldId: `field${i}`,
    type: "text" as const,
    label: `Field ${i}`,
  })),
};

// A Profiler reports a commit whenever anything inside it rendered, so one per
// field counts the commits that touched that field (DynamicFormField, its
// wrapper and the input). The elements are created once, so only form state
// can make a field render again.
// The <div> between the provider and each Profiler is load-bearing: React
// propagates a context change lazily, when a fiber bails out, and a Profiler
// that is the first fiber to bail out below the provider checks for child work
// before that propagation and never reports the commit.
let renders: Record<string, number> = {};
const countRender = (id: string) => {
  renders[id] = (renders[id] ?? 0) + 1;
};

const wait = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

const renderCountedForm = async (
  Wrapper: React.ComponentType<{ children: React.ReactNode }> = React.Fragment
) => {
  render(
    <Wrapper>
      <FormProvider formSchema={schema} formId={schema.formId}>
        {schema.fields.map((field) => (
          <div key={field.fieldId}>
            <Profiler id={field.fieldId} onRender={countRender}>
              <DynamicFormField {...field} />
            </Profiler>
          </div>
        ))}
        <Setter />
      </FormProvider>
    </Wrapper>
  );
  expect(await screen.findAllByRole("textbox")).toHaveLength(FIELD_COUNT);
  await wait(DEBOUNCE_MS);
  renders = {};
};

// Only sets values, so no change has to reach it.
const Setter = ({ formId }: { formId?: string }) => {
  countRender(formId ? "setter by id" : "setter");
  const { setValue } = useFormActions(formId);
  return (
    <button type="button" onClick={() => setValue("field1", "set")}>
      Set{formId && " by id"}
    </button>
  );
};

// Reads every form, so every change has to reach it, but only it.
const Reader = () => {
  countRender("reader");
  const { forms } = useContext(FormRegistryContext);
  return <output>{JSON.stringify(forms[schema.formId]?.values)}</output>;
};

const Registry = ({ children }: { children: React.ReactNode }) => (
  <FormRegistryProvider>
    <Reader />
    <Setter formId={schema.formId} />
    {children}
  </FormRegistryProvider>
);

const othersThatRendered = () =>
  Object.entries(renders).filter(([id, n]) => id !== "field0" && n > 0);

beforeEach(() => {
  renders = {};
});

describe("render count in a 20-field form", () => {
  it("typing into one field does not re-render the others", async () => {
    await renderCountedForm();
    const input = screen.getByLabelText("Field 0");
    for (const value of ["L", "Lo", "Lov", "Love", "Lovel"]) {
      fireEvent.change(input, { target: { value } });
    }
    await wait(DEBOUNCE_MS);

    expect(input).toHaveValue("Lovel");
    expect(renders.field0).toBeGreaterThan(0);
    expect(othersThatRendered()).toEqual([]);
  });

  it("focusing and blurring one field does not re-render the others", async () => {
    await renderCountedForm();
    const input = screen.getByLabelText("Field 0");
    fireEvent.focus(input);
    fireEvent.blur(input);
    await wait(DEBOUNCE_MS);

    expect(renders.field0).toBeGreaterThan(0);
    expect(othersThatRendered()).toEqual([]);
  });

  it("typing under a FormRegistryProvider re-renders only its direct readers", async () => {
    await renderCountedForm(Registry);
    const input = screen.getByLabelText("Field 0");
    for (const value of ["L", "Lo", "Lov", "Love", "Lovel"]) {
      fireEvent.change(input, { target: { value } });
    }
    await wait(DEBOUNCE_MS);

    expect(screen.getByRole("status")).toHaveTextContent('{"field0":"Lovel"}');
    expect(renders.reader).toBe(5);
    expect(othersThatRendered().map(([id]) => id)).toEqual(["reader"]);

    fireEvent.click(screen.getByRole("button", { name: "Set by id" }));
    expect(screen.getByLabelText("Field 1")).toHaveValue("set");
  });

  it("typing in a form whose customProvider overrides nothing does not re-render the others", async () => {
    const Counted = (props: any) => {
      countRender(props.fieldId);
      const { fieldParams, value, eventHandlers } =
        useOptimizedField<any>(props);
      return (
        <input
          {...fieldParams}
          {...eventHandlers.htmlHandlers}
          value={value as string}
        />
      );
    };
    registerField("counted", Counted);
    const Toolbar = () => {
      countRender("toolbar");
      return <output>{String(useFormValue("field1"))}</output>;
    };
    const customProvider = ({ children, ...props }: FormProviderType) => (
      <FormProvider {...props}>
        <Setter />
        <Toolbar />
        {children}
      </FormProvider>
    );
    const formData = {
      ...schema,
      fields: schema.fields.map((f) => ({ ...f, type: "counted" })),
    } as unknown as FormDataCollectionType;
    render(<DynamicForm formData={formData} customProvider={customProvider} />);
    const input = await screen.findByLabelText("Field 0");
    await wait(DEBOUNCE_MS);
    renders = {};
    for (const value of ["L", "Lo", "Lov"]) {
      fireEvent.change(input, { target: { value } });
    }
    await wait(DEBOUNCE_MS);

    expect(input).toHaveValue("Lov");
    expect(renders.field0).toBeGreaterThan(0);
    expect(othersThatRendered()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    expect(screen.getByRole("status")).toHaveTextContent("set");
  });
});
