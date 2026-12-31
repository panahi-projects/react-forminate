import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { DynamicForm, FormProvider } from "@/index";
import { json, schema, sleep, text, type } from "../hotfix111/helpers";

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
