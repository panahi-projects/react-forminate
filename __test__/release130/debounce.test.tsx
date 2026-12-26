import { render, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DynamicForm } from "@/index";
import * as fieldUtils from "@/utils/fieldUtils";
import {
  byId,
  json,
  renderForm,
  schema,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

const fetchMock = vi.fn(async (_url: string) => json(["a"]));
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const short = (rest: any = {}) =>
  text("x", { validation: [{ minLength: 5 }], ...rest });
const now = { validateFieldsOnBlur: false };
const errorAfter = async (ms: number) => {
  type("x", "ab");
  await sleep(ms);
  return !!byId("x-error");
};

describe("debounce of validation", () => {
  it("is 500 ms by default, also for a value that is no number of ms", async () => {
    await renderForm([short({ debounce: "0" })], {
      options: { ...now, debounce: -1 },
    });
    expect(await errorAfter(400)).toBe(false);
    await sleep(150);
    expect(byId("x-error")).toBeTruthy();
  });

  it("follows the form", async () => {
    await renderForm([short()], { options: { ...now, debounce: 30 } });
    expect(await errorAfter(80)).toBe(true);
  });

  it("follows the field over the form, 0 included, in a group too", async () => {
    await renderForm(
      [
        {
          fieldId: "g",
          type: "group",
          as: "div",
          label: "g",
          fields: [short({ debounce: 0 })],
        },
      ],
      { options: { ...now, debounce: 5000 } }
    );
    expect(await errorAfter(30)).toBe(true);
  });

  it("a longer one waits, but a submit checks the latest value at once", async () => {
    const { submit } = await renderForm([short({ debounce: 5000 })], {
      options: now,
    });
    expect(await errorAfter(600)).toBe(false);
    expect(await submit()).toEqual({ values: { x: "ab" }, isValid: false });
    type("x", "abcde");
    expect(await submit()).toEqual({ values: { x: "abcde" }, isValid: true });
  });

  it("is looked up once per field and schema", async () => {
    const find = vi.spyOn(fieldUtils, "debounceOf");
    const { rerender } = render(
      <DynamicForm formData={schema([text("x", { debounce: 10 })])} />
    );
    "hello".split("").forEach((_, i, all) => type("x", all.slice(i).join("")));
    expect(find).toHaveBeenCalledTimes(1);
    rerender(<DynamicForm formData={schema([text("x", { debounce: 20 })])} />);
    type("x", "1");
    type("x", "2");
    expect(find).toHaveBeenCalledTimes(2);
  });
});

describe("debounce of dependent requests", () => {
  const dependent = (fieldType: string, dynamicOptions: any = {}) => ({
    fieldId: "s",
    type: fieldType,
    label: "s",
    dynamicOptions: {
      endpoint: "/s",
      params: { q: "x" },
      dependsOn: ["x"],
      ...dynamicOptions,
    },
  });
  const typeSlowly = async (gap: number) => {
    for (const value of ["1", "12", "123"]) {
      type("x", value);
      await sleep(gap);
    }
  };
  const queries = () =>
    fetchMock.mock.calls.map(([url]) => /q=(\w*)/.exec(url)?.[1]);

  it.each([
    ["select", {}],
    ["select", { fetchOnInit: true }],
    ["radio", { fetchOnInit: true }],
    ["gridview", {}],
  ])("one request after the last key for a %s, %o", async (type, options) => {
    await renderForm([text("x", { debounce: 100 }), dependent(type, options)]);
    await sleep(20);
    fetchMock.mockClear();
    await typeSlowly(20);
    expect(queries()).toEqual([]);
    await waitFor(() => expect(queries()).toEqual(["123"]));
    await sleep(120);
    expect(queries()).toEqual(["123"]);
  });

  it("without the option, fetchOnInit follows at once as before", async () => {
    await renderForm([text("x"), dependent("select", { fetchOnInit: true })]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    type("x", "1");
    await sleep(5);
    expect(queries().slice(1)).toEqual(["1"]);
  });
});
