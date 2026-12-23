import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useFormActions } from "@/hooks";
import { registerField } from "@/components";
import React from "react";
import { byId, renderForm, sleep } from "./helpers";

const field = (rest: any = {}) => ({
  fieldId: "m",
  type: "multiSelect",
  label: "m",
  options: ["New York", "Newark", "Oslo"],
  ...rest,
});
const open = () =>
  fireEvent.click(byId("m").querySelector(".multiselect-input-container"));
const option = (name: string) =>
  screen.getByRole("option", { name: new RegExp(`^${name}`) });
const tags = () =>
  [...document.querySelectorAll(".multiselect-selected-tag")].map(
    (tag) => tag.firstChild!.textContent
  );

describe("multiSelect", () => {
  it("cannot be opened or changed while disabled", async () => {
    await renderForm([
      field({ disabled: true, showClearAll: true, _defaultValue: ["Oslo"] }),
    ]);
    open();
    expect(byId("m").getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(byId("m"), { key: "ArrowDown" });
    expect(byId("m").getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByLabelText("Remove Oslo"));
    fireEvent.click(screen.getByLabelText("Clear all selections"));
    expect(tags()).toEqual(["Oslo"]);
    expect(
      byId("m")
        .querySelector(".multiselect-input-container")
        .getAttribute("tabindex")
    ).toBe("-1");
  });

  it("calls its change, focus, blur, add and remove events", async () => {
    const calls: any[] = [];
    const on = (name: string) => (event: any, id: string, values: any) =>
      calls.push([name, Array.isArray(event) ? event : id, values.m]);
    await renderForm([
      text0(),
      field({
        events: {
          onCustomChange: on("change"),
          onCustomFocus: on("focus"),
          onCustomBlur: on("blur"),
          onCustomAddItems: on("add"),
          onCustomRemoveItems: on("remove"),
        },
      }),
    ]);
    const box = byId("m").querySelector(".multiselect-input-container");
    act(() => box.focus());
    expect(calls).toEqual([["focus", "m", undefined]]);
    open();
    fireEvent.click(option("Oslo"));
    expect(calls.slice(1)).toEqual([
      ["change", "m", ["Oslo"]],
      ["add", ["Oslo"], ["Oslo"]],
    ]);
    fireEvent.click(option("Oslo"));
    expect(calls.slice(3)).toEqual([
      ["change", "m", []],
      ["remove", ["Oslo"], []],
    ]);
    act(() => byId("other").focus());
    expect(calls.slice(5)).toEqual([["blur", "m", []]]);
  });

  it("validates when the focus leaves it", async () => {
    await renderForm([text0(), field({ required: true })]);
    act(() => byId("m").querySelector(".multiselect-input-container").focus());
    // Into its own search box: not a blur of the field.
    open();
    await sleep(0);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => byId("other").focus());
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("gives onCustomSearch the search text", async () => {
    const onCustomSearch = vi.fn();
    await renderForm([field({ events: { onCustomSearch } })]);
    open();
    fireEvent.change(screen.getByLabelText("Search options"), {
      target: { value: "osl" },
    });
    expect(onCustomSearch.mock.lastCall!.slice(1)).toEqual([[], "m", "osl"]);
  });

  it("filters after debounceSearch", async () => {
    await renderForm([field({ debounceSearch: 150 })]);
    open();
    fireEvent.change(screen.getByLabelText("Search options"), {
      target: { value: "osl" },
    });
    expect((screen.getByLabelText("Search options") as any).value).toBe("osl");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    await sleep(200);
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  it("lets the user type a space in the search", async () => {
    await renderForm([field()]);
    open();
    // fireEvent returns false when the default action was prevented.
    expect(
      fireEvent.keyDown(screen.getByLabelText("Search options"), { key: " " })
    ).toBe(true);
  });

  it("drops its tags on resetForm", async () => {
    registerField("reset111", () => {
      const { resetForm } = useFormActions();
      return (
        <button type="button" onClick={() => resetForm()}>
          reset it
        </button>
      );
    });
    await renderForm([field(), { fieldId: "x", type: "reset111" }]);
    open();
    fireEvent.click(option("Oslo"));
    expect(tags()).toEqual(["Oslo"]);
    fireEvent.click(screen.getByText("reset it"));
    expect(tags()).toEqual([]);
  });

  it("clears its required error once something is chosen", async () => {
    const { submit } = await renderForm([field({ required: true })]);
    expect((await submit()).isValid).toBe(false);
    expect(screen.getByRole("alert")).toBeTruthy();
    open();
    fireEvent.click(option("Oslo"));
    await sleep(600);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a validateOnChange error for the first change", async () => {
    await renderForm([
      field({
        validateOnChange: true,
        validation: [{ minItems: 2, message: "two please" }],
      }),
    ]);
    open();
    fireEvent.click(option("Oslo"));
    expect(await screen.findByText("two please", {}, { timeout: 300 }));
  });
});

function text0() {
  return { fieldId: "other", type: "text", label: "other" };
}
