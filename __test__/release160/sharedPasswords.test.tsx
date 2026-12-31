import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DynamicForm, FormProvider, parseSchema } from "@/index";
import {
  byId,
  json,
  renderForm,
  schema,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("dynamicOptions don't send a password of another form with the same provider", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const fetchMock = vi.fn(async (_url: string) => json(["a"]));
  vi.stubGlobal("fetch", fetchMock);
  const main = schema([
    text("user"),
    {
      fieldId: "s",
      type: "select",
      label: "s",
      dynamicOptions: {
        endpoint: "/opts/{{pw}}",
        params: { p: "pw", u: "user" },
        dependsOn: ["pw", "user"],
      },
    },
  ]);
  render(
    <FormProvider formSchema={main}>
      <DynamicForm formData={main} />
      <DynamicForm
        formData={schema([{ fieldId: "pw", type: "password", label: "pw" }], {
          formId: "login",
        })}
      />
    </FormProvider>
  );
  expect(screen.getAllByText("Submit")).toHaveLength(2);
  type("user", "ann");
  type("pw", "hunter2");
  await sleep(700);
  const urls = fetchMock.mock.calls.map(([url]) => url);
  expect(urls.join()).toContain("u=ann");
  expect(urls.join()).not.toContain("hunter2");
  expect(warn.mock.calls.flat().join()).toContain(
    'the password "pw" is not sent'
  );
});

describe("two providers with the same schema object", () => {
  // Rendered in this order: the last one never shows the password.
  const both = (main: any) => (
    <>
      <FormProvider formSchema={main} formId="one">
        <DynamicForm formData={main} />
        <DynamicForm
          formData={schema([{ fieldId: "pw", type: "password", label: "pw" }], {
            formId: "login",
          })}
        />
      </FormProvider>
      <FormProvider formSchema={main} formId="two">
        <DynamicForm formData={main} />
      </FormProvider>
    </>
  );

  it.each([
    ["renders last", false],
    ["renders again", true],
  ])("dynamicOptions don't send it if the other one %s", async (_, again) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn(async (_url: string) => json(["a"]));
    vi.stubGlobal("fetch", fetchMock);
    const main = schema([
      {
        fieldId: "s",
        type: "select",
        label: "s",
        dynamicOptions: {
          endpoint: "/shared",
          params: { p: "pw" },
          dependsOn: "pw",
        },
      },
    ]);
    const { rerender } = render(both(main));
    if (again) rerender(both(main));
    type("pw", "hunter2");
    await sleep(700);
    expect(fetchMock).toHaveBeenCalled();
    expect(fetchMock.mock.calls.join()).not.toContain("hunter2");
  });

  it("a stored function doesn't get it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const main = parseSchema(
      schema([
        text("c", {
          label: { $fn: '({ values }) => "L:" + values["p" + "w"]' },
        }),
      ])
    );
    render(both(main));
    type("pw", "hunter2");
    await sleep(20);
    expect(document.body.textContent).not.toContain("hunter2");
  });

  it("a form that changes its schema keeps what it has shown", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn(async (_url: string) => json(["a"]));
    vi.stubGlobal("fetch", fetchMock);
    const main = (endpoint: string) =>
      schema([
        {
          fieldId: "s",
          type: "select",
          label: "s",
          dynamicOptions: { endpoint, params: { p: "pw" }, dependsOn: "pw" },
        },
      ]);
    const { rerender } = render(both(main("/first")));
    rerender(both(main("/second")));
    type("pw", "hunter2");
    await sleep(700);
    expect(fetchMock.mock.calls.join()).toContain("/second");
    expect(fetchMock.mock.calls.join()).not.toContain("hunter2");
  });
});

describe("the size of an address of dynamicOptions", () => {
  const load = async (size: number, places: number) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (_url: string) => json(["a"]));
    vi.stubGlobal("fetch", fetchMock);
    await renderForm([
      text("x", { _defaultValue: "a".repeat(size) }),
      {
        fieldId: "s",
        type: "select",
        label: "s",
        dynamicOptions: {
          endpoint: "/size/{{x}}",
          fetchOnInit: true,
          params: Object.fromEntries(
            Array.from({ length: places }, (_, i) => [`p${i}`, "x"])
          ),
        },
      },
    ]);
    await sleep(40);
    return { fetchMock, errors: error.mock.calls.flat().join() };
  };

  it("has one limit for all values in it", async () => {
    const { fetchMock, errors } = await load(60_000, 1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errors).toContain("Its address is too long");
    expect(byId("s-status")).toHaveTextContent(/try again|couldn|could not/i);
  });

  it("is no matter below that", async () => {
    const { fetchMock } = await load(9_000, 9);
    expect(fetchMock.mock.calls[0][0].length).toBeGreaterThan(90_000);
  });
});
