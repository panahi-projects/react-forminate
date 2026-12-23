import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { byId, renderForm } from "./helpers";

const file = (name: string, type = "text/plain") =>
  new File(["x"], name, { type });
const choose = async (...files: File[]) => {
  await act(async () => {
    fireEvent.change(byId("file"), { target: { files } });
  });
};
const field = (rest: any = {}) => ({
  fieldId: "file",
  type: "file",
  label: "file",
  ...rest,
});

beforeEach(() => {
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:${++n}`);
  URL.revokeObjectURL = vi.fn();
});

describe("file", () => {
  it("previews one chosen file and removes it", async () => {
    const { submit } = await renderForm([field()]);
    const a = file("a.txt");
    await choose(a);
    expect(await screen.findByText("a.txt")).toBeTruthy();
    expect((await submit()).values.file).toBe(a);
    fireEvent.click(screen.getByText("Remove"));
    expect(screen.queryByText("a.txt")).toBeNull();
    expect((await submit()).values.file).toBeNull();
  });

  it("shows no preview with preview: false", async () => {
    await renderForm([field({ preview: false, multiple: true })]);
    await choose(file("a.txt"), file("b.txt"));
    expect(screen.queryByText("a.txt")).toBeNull();
    expect(screen.queryByText("Remove")).toBeNull();
  });

  it("stores an array with multiple, even for one file", async () => {
    const { submit } = await renderForm([
      field({ multiple: true, validation: [{ minItems: 1 }] }),
    ]);
    const a = file("a.txt");
    await choose(a);
    const { values, isValid } = await submit();
    expect(values.file).toEqual([a]);
    expect(isValid).toBe(true);
  });

  it("calls onUpload and onRemove", async () => {
    const onUpload = vi.fn();
    const onRemove = vi.fn();
    await renderForm([field({ onUpload, onRemove })]);
    const a = file("a.txt");
    await choose(a);
    expect(onUpload).toHaveBeenCalledExactlyOnceWith([a], "file");
    fireEvent.click(screen.getByText("Remove"));
    expect(onRemove).toHaveBeenCalledExactlyOnceWith(a, "file");
  });

  it("stores the same value with and without onCustomUpload", async () => {
    const onCustomUpload = vi.fn();
    const { submit } = await renderForm([
      field({ events: { onCustomUpload } }),
    ]);
    const a = file("a.txt");
    await choose(a);
    expect(onCustomUpload).toHaveBeenCalledExactlyOnceWith([a], "file");
    expect((await submit()).values.file).toBe(a);
  });

  it("reports a file that cannot be read to onError", async () => {
    const onError = vi.fn();
    vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(
      function (this: FileReader) {
        this.onerror?.(new ProgressEvent("error") as any);
      }
    );
    await renderForm([field({ storageFormat: "base64", onError })]);
    const a = file("a.png", "image/png");
    await choose(a);
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(onError.mock.calls[0][1]).toBe(a);
    vi.restoreAllMocks();
  });

  it("keeps the other previews alive when one is removed", async () => {
    await renderForm([field({ multiple: true, storageFormat: "blobUrl" })]);
    await choose(file("a.png", "image/png"), file("b.png", "image/png"));
    fireEvent.click(screen.getAllByText("Remove")[0]);
    const src = (screen.getByAltText("File preview") as HTMLImageElement).src;
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith(src);
  });

  it("empties the input on remove, so the same file can be chosen again", async () => {
    await renderForm([field({ multiple: true })]);
    await choose(file("a.txt"), file("b.txt"));
    const reset = vi.fn();
    Object.defineProperty(byId("file"), "value", { set: reset, get: () => "" });
    fireEvent.click(screen.getAllByText("Remove")[0]);
    await waitFor(() => expect(reset).toHaveBeenCalledWith(""));
  });

  it("cannot be emptied while disabled", async () => {
    await renderForm([field({ disabled: true, _defaultValue: file("a.txt") })]);
    expect(screen.getByText("a.txt")).toBeTruthy();
    expect(screen.queryByText("Remove")).toBeNull();
  });
});
