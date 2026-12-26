import { act, fireEvent, render, waitFor } from "@testing-library/react";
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

describe("a submit before the dependent options have followed", () => {
  // The options of a parent are its value with 1 and 2 behind it.
  const optionsOf = (parent: string, extra: string[] = []) =>
    json([`${parent}1`, `${parent}2`, ...extra]);
  const parentIn = (url: string) => /q=(\w*)/.exec(url)?.[1] ?? "";
  const on = (fieldId: string, dependsOn: string, rest: any = {}) => ({
    fieldId,
    type: "select",
    label: fieldId,
    dynamicOptions: {
      endpoint: `/${fieldId}`,
      params: { q: dependsOn },
      dependsOn: [dependsOn],
      fetchOnInit: true,
      ...rest,
    },
  });
  const start = (type: string, rest: any = {}, options: any = {}) =>
    renderForm(
      [
        text("x", { _defaultValue: "A" }),
        { ...on("s", "x", rest), type, _defaultValue: "A1" },
      ],
      { options: { debounce: 300, ...options } }
    );
  beforeEach(() => {
    fetchMock.mockImplementation(async (url) => optionsOf(parentIn(url)));
  });

  it.each([
    ["select", {}],
    ["select", { fetchOnInit: false }],
    ["radio", {}],
    ["gridview", {}],
  ])("waits for them and drops the choice: %s, %o", async (fieldType, rest) => {
    const { submit } = await start(fieldType, rest);
    await sleep(30);
    type("x", "B");
    expect((await submit()).values).toEqual({ x: "B", s: "" });
    // Nothing is left to do later.
    const count = fetchMock.mock.calls.length;
    await sleep(350);
    expect(fetchMock).toHaveBeenCalledTimes(count);
  });

  it.each(["select", "gridview"])(
    "keeps a choice that is still offered: %s",
    async (fieldType) => {
      fetchMock.mockImplementation(async (url) =>
        optionsOf(parentIn(url), ["A1"])
      );
      const { submit } = await start(fieldType);
      await sleep(30);
      type("x", "B");
      expect((await submit()).values).toEqual({ x: "B", s: "A1" });
    }
  );

  it("waits for a request that is already on its way", async () => {
    for (const fieldType of ["select", "gridview"]) {
      const { submit, unmount } = await start(fieldType, {}, { debounce: 20 });
      await sleep(30);
      fetchMock.mockImplementation(async (url) => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        return optionsOf(parentIn(url));
      });
      type("x", "B");
      await sleep(50);
      expect((await submit()).values).toEqual({ x: "B", s: "" });
      unmount();
    }
  });

  it("follows a chain of fields to its end", async () => {
    const { submit } = await renderForm(
      [
        text("x", { _defaultValue: "A" }),
        { ...on("s", "x"), _defaultValue: "A1" },
        { ...on("t", "s"), _defaultValue: "A11" },
      ],
      { options: { debounce: 300 } }
    );
    await sleep(30);
    type("x", "B");
    expect((await submit()).values).toEqual({ x: "B", s: "", t: "" });
  });

  it("drops the choice as well when the request fails", async () => {
    const { submit } = await start("select");
    await sleep(30);
    fetchMock.mockRejectedValue(new Error("offline"));
    type("x", "B");
    expect((await submit()).values).toEqual({ x: "B", s: "" });
  });

  it.each(["select", "gridview"])(
    "a parent changed back sends nothing and keeps the choice: %s",
    async (fieldType) => {
      const { submit } = await start(fieldType);
      await sleep(30);
      type("x", "B");
      type("x", "A");
      expect((await submit()).values).toEqual({ x: "A", s: "A1" });
    }
  );

  it("a submit that the dropped choice disables does not go through", async () => {
    const { container, onSubmit } = await start(
      "select",
      {},
      {
        submit: {
          disabled: { dependsOn: "s", condition: "equals", value: "" },
        },
      }
    );
    await sleep(30);
    type("x", "B");
    fireEvent.submit(container.querySelector("form")!);
    await sleep(50);
    expect(byId("s").value).toBe("");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("a reset in the meantime cancels the submit", async () => {
    const reset = {
      fieldId: "r",
      type: "button",
      label: "r",
      text: "reset",
      buttonType: "reset",
    };
    const { container, onSubmit, submit, getByText } = await renderForm(
      [
        text("x", { _defaultValue: "A" }),
        { ...on("s", "x"), _defaultValue: "A1" },
        reset,
      ],
      { options: { debounce: 300 } }
    );
    await sleep(30);
    type("x", "B");
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
      fireEvent.click(getByText("reset"));
    });
    await sleep(30);
    expect(byId("x").value).toBe("A");
    expect(onSubmit).not.toHaveBeenCalled();
    expect((await submit()).values).toMatchObject({ x: "A" });
  });

  it("without the option, a submit waits for nothing, as before", async () => {
    const { submit } = await start(
      "select",
      { fetchOnInit: false },
      { debounce: undefined }
    );
    fetchMock.mockClear();
    type("x", "B");
    expect((await submit()).values).toEqual({ x: "B", s: "A1" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
