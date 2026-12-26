import { act, fireEvent, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { byId, renderForm } from "../hotfix111/helpers";

const field = (fieldId: string, rest: any = {}) => ({
  fieldId,
  type: "file",
  label: fieldId,
  ...rest,
});
const file = (name: string) => new File(["x"], name, { type: "image/png" });
const choose = (id: string, ...files: File[]) =>
  act(async () => {
    fireEvent.change(byId(id), { target: { files } });
  });

afterEach(() => vi.restoreAllMocks());

describe("file", () => {
  it("remoteUrl keeps the file and warns, once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { submit } = await renderForm([
      field("one", { storageFormat: "remoteUrl" }),
      field("many", { storageFormat: "remoteUrl", multiple: true }),
    ]);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toMatch(/"one" uploads nothing/);
    const [a, b, c] = ["a.png", "b.png", "c.png"].map(file);
    await choose("one", a);
    await choose("many", b, c);
    const { values } = await submit();
    expect(values.one).toBe(a);
    expect(values.many).toEqual([b, c]);
    expect(screen.getByText("a.png")).toBeTruthy();
    expect(warn).toHaveBeenCalledTimes(2);
  });

  // #42
  it("names the file on its remove button", async () => {
    URL.createObjectURL = vi.fn(() => "blob:x");
    await renderForm([
      field("named", { multiple: true }),
      field("images", { multiple: true, storageFormat: "blobUrl" }),
    ]);
    await choose("named", file("a.png"), file("b.png"));
    await choose("images", file("c.png"), file("d.png"));
    expect(
      screen
        .getAllByRole("button", { name: /^Remove/ })
        .map((button) => button.getAttribute("aria-label"))
    ).toEqual([
      "Remove a.png",
      "Remove b.png",
      "Remove file 1",
      "Remove file 2",
    ]);
    fireEvent.click(screen.getByLabelText("Remove a.png"));
    expect(screen.queryByText("a.png")).toBeNull();
  });
});

describe("default styles", () => {
  const css = (path: string) =>
    readFileSync(`src/components/${path}`, "utf8").replace(/\/\*.*?\*\//gs, "");

  it("limit the preview, in both writing directions", () => {
    const styles = css("Fields/InputFileField/InputFileStyle.css");
    expect(styles).toMatch(/img\) \{[^}]*max-inline-size[^}]*max-block-size/);
    expect(styles).toContain(".remove-file");
    expect(styles).not.toMatch(/(left|right|width|height)\s*:/);
  });

  it("have one rule for the loading overlay", () => {
    expect(
      css("DynamicForm/FormStyle.css").match(/\.form-loading-overlay/g)
    ).toHaveLength(1);
  });
});
