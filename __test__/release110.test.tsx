import { DynamicForm, FormProvider } from "@/index";
import DynamicFormField, {
  registerField,
} from "@/components/DynamicFormField/DynamicFormField";
import { useFormActions, useFormValues } from "@/hooks";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React, { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const form = (fields: any[], options: any = {}, formId = "f"): any => ({
  formId,
  fields,
  options,
});
const text = (fieldId: string, rest: any = {}) => ({
  fieldId,
  type: "text",
  label: fieldId,
  ...rest,
});
const control = (id: string) => document.getElementById(id) as any;
const type = (id: string, value: string) =>
  fireEvent.change(control(id), { target: { value } });
const submit = async () => {
  await act(async () => {
    fireEvent.click(screen.getByText("Submit"));
  });
};
const json = (body: unknown) => ({ json: async () => body });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("computed props and handlers", () => {
  it("keeps the handlers of two forms with equal fields apart", () => {
    const a = vi.fn();
    const b = vi.fn();
    const schema = (id: string, onCustomChange: any) =>
      form([text("same", { events: { onCustomChange } })], {}, id);
    render(
      <>
        <DynamicForm formData={schema("a", a)} />
        <DynamicForm formData={schema("b", b)} />
      </>
    );
    fireEvent.change(screen.getAllByRole("textbox")[1], {
      target: { value: "x" },
    });
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("uses the latest functions of an inline schema", async () => {
    const seen: string[] = [];
    const App = () => {
      const [step, setStep] = useState("old");
      return (
        <>
          <button onClick={() => setStep("new")}>next</button>
          <DynamicForm
            formData={form([
              text("a", {
                label: () => `label ${step}`,
                events: { onCustomChange: () => seen.push(`event ${step}`) },
                validation: [
                  {
                    type: "custom",
                    custom: () => step === "old",
                    message: "custom",
                  },
                ],
              }),
              {
                fieldId: "b",
                type: "button",
                text: "press",
                onClick: () => seen.push(`click ${step}`),
              },
              {
                fieldId: "g",
                type: "group",
                label: "g",
                fields: [
                  text("n", {
                    events: {
                      onCustomChange: () => seen.push(`nested ${step}`),
                    },
                  }),
                ],
              },
            ])}
          />
        </>
      );
    };
    render(<App />);
    await screen.findByText("press");
    await waitFor(() => expect(control("n")).toBeTruthy());
    fireEvent.click(screen.getByText("next"));
    expect(screen.getByText("label new")).toBeTruthy();
    type("a", "x");
    type("n", "x");
    fireEvent.click(screen.getByText("press"));
    expect(seen).toEqual(["event new", "nested new", "click new"]);
    await submit();
    expect(screen.getByText("custom")).toBeTruthy();
  });

  it("does not re-fire a custom field's effect when its inline schema is rebuilt", () => {
    const effect = vi.fn();
    const Custom = (props: any) => {
      useEffect(() => effect(), [props.events, props.validation]);
      return null;
    };
    registerField("effect-field", Custom);
    const App = () => {
      const [n, setN] = useState(0);
      return (
        <>
          <button onClick={() => setN(n + 1)}>again</button>
          <DynamicForm
            formData={form([
              {
                fieldId: "c",
                type: "effect-field",
                events: { onCustomChange: () => n },
                validation: [{ type: "custom", custom: () => n === 0 }],
              },
            ])}
          />
        </>
      );
    };
    render(<App />);
    const mounted = effect.mock.calls.length;
    fireEvent.click(screen.getByText("again"));
    expect(effect).toHaveBeenCalledTimes(mounted);
  });

  it.each([
    ["{ fn } without dependsOn", { fn: ({ values }: any) => values.a === "x" }],
    ["bracket access", ({ values }: any) => values["a"] === "x"],
    ["destructuring", ({ values: { a } }: any) => a === "x"],
    [
      "reading every value",
      ({ values }: any) => Object.values(values).includes("x"),
    ],
    ["structuredClone", ({ values }: any) => structuredClone(values).a === "x"],
  ])("re-checks visibility: %s", (_, visibility) => {
    render(
      <DynamicForm formData={form([text("a"), text("b", { visibility })])} />
    );
    expect(control("b")).toBeNull();
    type("a", "x");
    expect(control("b")).not.toBeNull();
    type("a", "y");
    expect(control("b")).toBeNull();
  });

  it("re-computes placeholder and className", () => {
    render(
      <DynamicForm
        formData={form([
          text("a"),
          text("b", {
            placeholder: ({ values }: any) => `for ${values.a}`,
            className: ({ values }: any) => `is-${values.a}`,
          }),
        ])}
      />
    );
    type("a", "x");
    expect(control("b").placeholder).toBe("for x");
    expect(control("b").className).toContain("is-x");
  });

  it("notices a field that is changed in place", async () => {
    const schema = form([text("a")]);
    const onSubmit = vi.fn();
    render(<DynamicForm formData={schema} onSubmit={onSubmit} />);
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({}, true);
    schema.fields[0].required = true;
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({}, false);
  });
});

describe("options", () => {
  const CITIES: Record<string, string[]> = {
    de: ["Berlin", "Bonn"],
    jp: ["Osaka", "Bonn"],
  };
  const place = (cityField: any = {}) => [
    { fieldId: "country", type: "select", label: "c", options: ["de", "jp"] },
    {
      fieldId: "city",
      type: "select",
      label: "city",
      options: {
        fn: ({ values }: any) => CITIES[values.country] ?? [],
        dependsOn: ["country"],
      },
      ...cityField,
    },
  ];

  it.each([
    ["dependsOn", {}],
    [
      "no dependsOn",
      {
        options: ({ values }: any) => CITIES[values.country] ?? [],
      },
    ],
  ])("drops a selection that is no longer offered (%s)", async (_, field) => {
    const onSubmit = vi.fn();
    render(<DynamicForm formData={form(place(field))} onSubmit={onSubmit} />);
    type("country", "de");
    type("city", "Berlin");
    type("country", "jp");
    expect(control("city").value).toBe("");
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith(
      { country: "jp", city: "" },
      true
    );
  });

  it("keeps a selection that is still offered", () => {
    render(<DynamicForm formData={form(place())} />);
    type("country", "de");
    type("city", "Bonn");
    type("country", "jp");
    expect(control("city").value).toBe("Bonn");
  });

  it("drops only the missing items of a multiple choice", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={form(place({ type: "checkbox" }))}
        onSubmit={onSubmit}
      />
    );
    type("country", "de");
    fireEvent.click(screen.getByLabelText("Berlin"));
    fireEvent.click(screen.getByLabelText("Bonn"));
    type("country", "jp");
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith(
      { country: "jp", city: ["Bonn"] },
      true
    );
  });

  it("shows the placeholder for a stored value that is not an option", () => {
    render(
      <DynamicForm
        formData={form([
          { fieldId: "s", type: "select", options: ["a"], _defaultValue: "z" },
        ])}
      />
    );
    expect(control("s").value).toBe("");
  });

  const remote = (dynamicOptions: any = {}) => ({
    fieldId: "s",
    type: "select",
    label: "s",
    dynamicOptions: { endpoint: "/x", fetchOnInit: true, ...dynamicOptions },
  });

  it("loads fetchOnInit options again after a remount", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(["one"]))
    );
    const schema = form([remote()]);
    const first = render(<DynamicForm formData={schema} />);
    await screen.findByText("one");
    first.unmount();
    render(<DynamicForm formData={schema} />);
    expect(await screen.findByText("one")).toBeTruthy();
  });

  it("does not restart a running request while the user types", async () => {
    let respond: (value: unknown) => void = () => {};
    const fetch = vi.fn(() => new Promise((resolve) => (respond = resolve)));
    vi.stubGlobal("fetch", fetch);
    render(<DynamicForm formData={form([remote(), text("a")])} />);
    type("a", "1");
    type("a", "12");
    expect(fetch).toHaveBeenCalledTimes(1);
    await act(async () => respond(json(["one"])));
    expect(screen.getByText("one")).toBeTruthy();
  });

  it("drops a fetched selection the new dependency does not offer, and does not retry the replaced request", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (url: string, { signal }: any) =>
          new Promise((resolve, reject) => {
            signal.addEventListener("abort", () => reject(new Error("abort")));
            setTimeout(
              () => resolve(json(url.includes("jp") ? ["Osaka"] : ["Berlin"])),
              5
            );
          })
      )
    );
    render(
      <DynamicForm
        formData={form([
          text("country", { _defaultValue: "de" }),
          remote({ dependsOn: "country", params: { c: "country" } }),
        ])}
      />
    );
    await screen.findByText("Berlin");
    type("s", "Berlin");
    type("country", "x");
    type("country", "jp");
    await screen.findByText("Osaka");
    await waitFor(() => expect(control("s").value).toBe(""));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("validation", () => {
  const slowFirst = () => {
    const pending: Array<(ok: boolean) => void> = [];
    return {
      pending,
      rule: {
        type: "custom",
        message: "taken",
        custom: () => new Promise((resolve) => pending.push(resolve)),
      },
    };
  };

  it("ignores an older result that arrives after a newer one", async () => {
    const { pending, rule } = slowFirst();
    render(
      <DynamicForm formData={form([text("a", { validation: [rule] })])} />
    );
    fireEvent.focus(control("a"));
    type("a", "1");
    fireEvent.blur(control("a"));
    type("a", "2");
    fireEvent.blur(control("a"));
    await act(async () => pending[1](true));
    await act(async () => pending[0](false));
    expect(screen.queryByText("taken")).toBeNull();
  });

  it("drops results that arrive after a reset", async () => {
    const { pending, rule } = slowFirst();
    const Reset = () => {
      const { resetForm } = useFormActions();
      return <button onClick={() => resetForm()}>reset</button>;
    };
    const schema = form([text("a", { validation: [rule] })]);
    render(
      <FormProvider formSchema={schema}>
        <DynamicFormField {...schema.fields[0]} />
        <Reset />
      </FormProvider>
    );
    fireEvent.focus(control("a"));
    type("a", "1");
    fireEvent.blur(control("a"));
    fireEvent.click(screen.getByText("reset"));
    await act(async () => pending[0](false));
    expect(screen.queryByText("taken")).toBeNull();
  });

  it("needs a port for validateAs ipPort", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={form([
          text("a", { validation: [{ type: "url", validateAs: "ipPort" }] }),
        ])}
        onSubmit={onSubmit}
      />
    );
    type("a", "10.0.0.1");
    await submit();
    // The rule's code loads at its first validation.
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.lastCall![1]).toBe(false);
    type("a", "10.0.0.1:80");
    await submit();
    expect(onSubmit.mock.lastCall![1]).toBe(true);
  });
});

describe("hidden and disabled fields", () => {
  const child = text("a", { required: true });
  it.each([
    ["a hidden group", { type: "group", label: "g", visibility: false }],
    ["a hidden container", { type: "container", visibility: () => false }],
    ["a disabled group", { type: "group", label: "g", disabled: true }],
  ])("does not validate the children of %s", async (_, parent) => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={form([{ fieldId: "g", fields: [child], ...parent }])}
        onSubmit={onSubmit}
      />
    );
    await screen.findByText("Submit");
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({}, true);
  });

  it("does not validate a field disabled by a function", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={form([{ ...child, disabled: () => true }])}
        onSubmit={onSubmit}
      />
    );
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({}, true);
  });
});

describe("fields", () => {
  it("stores booleans from a single checkbox when asked to", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={form([
          {
            fieldId: "ok",
            type: "checkbox",
            label: "ok",
            required: true,
            singlePositiveAnswerValue: true,
            singleNegativeAnswerValue: false,
          },
        ])}
        onSubmit={onSubmit}
      />
    );
    fireEvent.click(control("ok"));
    expect(control("ok").checked).toBe(true);
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({ ok: true }, true);
    fireEvent.click(control("ok"));
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({ ok: false }, false);
  });

  it("wants a required checkbox ticked, whatever its other value is", async () => {
    const onSubmit = vi.fn();
    render(
      <DynamicForm
        formData={form([
          {
            fieldId: "ok",
            type: "checkbox",
            required: true,
            singlePositiveAnswerValue: "yes",
            singleNegativeAnswerValue: "no",
          },
        ])}
        onSubmit={onSubmit}
      />
    );
    fireEvent.click(control("ok"));
    fireEvent.click(control("ok"));
    await submit();
    expect(onSubmit).toHaveBeenLastCalledWith({ ok: "no" }, false);
  });

  it("gives radio options their own ids and a shared name", () => {
    render(
      <DynamicForm
        formData={form([{ fieldId: "r", type: "radio", options: ["a", "b"] }])}
      />
    );
    const radios = screen.getAllByRole("radio") as HTMLInputElement[];
    expect(radios.map((r) => [r.id, r.name])).toEqual([
      ["r-item-a", "r"],
      ["r-item-b", "r"],
    ]);
    expect(control("r").getAttribute("role")).toBe("radiogroup");
  });

  it.each(["checkbox", "radio"])(
    "scrolls to the first error of a %s group",
    async (groupType) => {
      const scroll = vi.fn();
      Element.prototype.scrollIntoView = scroll;
      render(
        <DynamicForm
          formData={form(
            [{ fieldId: "g", type: groupType, options: ["a"], required: true }],
            { scrollOnErrorValidation: true }
          )}
        />
      );
      await submit();
      await waitFor(() => expect(scroll).toHaveBeenCalled());
      expect(document.activeElement!.id).toBe("g-item-a");
    }
  );

  it("removes a multi select tag with a button and searches numeric labels", async () => {
    const Values = () => <output>{JSON.stringify(useFormValues())}</output>;
    const schema = form([
      {
        fieldId: "m",
        type: "multiSelect",
        label: "m",
        options: [
          { label: 1, value: 1 },
          { label: 2, value: 2 },
        ],
        _defaultValue: [1, 2],
      },
    ]);
    render(
      <FormProvider formSchema={schema}>
        <DynamicFormField {...schema.fields[0]} />
        <Values />
      </FormProvider>
    );
    const remove = await screen.findByRole("button", { name: "Remove 1" });
    fireEvent.keyDown(remove, { key: "Enter" });
    fireEvent.click(remove);
    expect(screen.getByText('{"m":[2]}')).toBeTruthy();
    expect(control("m").getAttribute("aria-expanded")).toBe("false");
    fireEvent.change(screen.getByLabelText("Search options"), {
      target: { value: "2" },
    });
    expect(screen.getAllByRole("option", { hidden: true })).toHaveLength(1);
  });
});

it("passes less common HTML attributes on", async () => {
  render(
    <DynamicForm
      formData={form([
        { fieldId: "a", type: "textarea", enterKeyHint: "send", wrap: "hard" },
        { fieldId: "b", type: "file", webkitdirectory: "" },
      ])}
    />
  );
  await waitFor(() => expect(control("b")).toBeInTheDocument());
  expect(control("a")).toHaveAttribute("enterkeyhint", "send");
  expect(control("a")).toHaveAttribute("wrap", "hard");
  expect(control("b")).toHaveAttribute("webkitdirectory");
});

it("refetches options when a single dependsOn id is a string", async () => {
  const fetch = vi.fn(async () => json(["Paris"]));
  vi.stubGlobal("fetch", fetch);
  render(
    <DynamicForm
      formData={form([
        text("country"),
        {
          fieldId: "city",
          type: "select",
          label: "city",
          dynamicOptions: {
            endpoint: "/c/{{country}}",
            dependsOn: "country",
          },
        },
      ])}
    />
  );
  type("country", "fr");
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/c/fr"),
      expect.anything()
    )
  );
});
