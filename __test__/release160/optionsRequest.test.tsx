import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { byId, json, renderForm, sleep } from "../hotfix111/helpers";

const select = (dynamicOptions: any = {}) => ({
  fieldId: "s",
  type: "select",
  label: "s",
  dynamicOptions: { endpoint: "/items", fetchOnInit: true, ...dynamicOptions },
});
const options = () =>
  [...byId("s").options].map((o: any) => o.value).filter(Boolean);

let fetchMock: ReturnType<typeof vi.fn>;
let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => json(["a"]));
  vi.stubGlobal("fetch", fetchMock);
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("onRequest for dynamicOptions", () => {
  it("adds what the app returns, also later", async () => {
    const onRequest = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { headers: { Authorization: "t" } };
    });
    await renderForm([select()], { props: { onRequest } });
    await sleep(40);
    expect((onRequest.mock.calls[0] as any)[0]).toContain("/items");
    expect((fetchMock.mock.calls[0] as any)[1].headers).toEqual({
      Authorization: "t",
    });
    expect(options()).toEqual(["a"]);
  });

  it("sends nothing after false", async () => {
    await renderForm([select()], { props: { onRequest: () => false } });
    await sleep(40);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(error.mock.calls.flat().map(String).join()).toContain(
      "onRequest refused it"
    );
    expect(options()).toEqual([]);
  });

  it("isn't held back by allowedEndpoints, which is for events", async () => {
    await renderForm([select()], { props: { allowedEndpoints: [] } });
    await sleep(40);
    expect(options()).toEqual(["a"]);
  });
});
