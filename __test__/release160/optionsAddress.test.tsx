import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, renderForm, sleep } from "../hotfix111/helpers";

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => json(["a"]));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const load = async (endpoint: string, props: any) => {
  await renderForm(
    [
      {
        fieldId: "s",
        type: "select",
        label: "s",
        dynamicOptions: { endpoint, fetchOnInit: true },
      },
    ],
    { props }
  );
  await sleep(40);
  return fetchMock.mock.calls.map(([url]) => String(url));
};

describe("the address that onRequest gets for dynamicOptions", () => {
  const { origin } = window.location;
  it.each([
    ["//partner.test/opts", "https://partner.test/opts"],
    ["/\\partner.test/opts", "https://partner.test/opts"],
    ["https://PARTNER.test/a/../opts", "https://partner.test/opts"],
    ["/opts", `${origin}/opts`],
  ])("%s is the one that is requested, %s", async (endpoint, address) => {
    const scheme = window.location.protocol;
    const expected = endpoint.startsWith("https:")
      ? address
      : address.replace("https:", scheme);
    const onRequest = vi.fn();
    const requested = await load(endpoint, {
      onRequest,
      allowedOrigins: ["https://partner.test", `${scheme}//partner.test`],
    });
    const [given] = onRequest.mock.calls[0];
    expect(given.split("?")[0]).toBe(expected);
    expect(requested).toEqual([given]);
  });

  it("an app that adds a token for its own site gives it to no other", async () => {
    await load("//partner.test/opts", {
      allowedOrigins: [`${window.location.protocol}//partner.test`],
      onRequest: (url: string) =>
        url.startsWith("/") || url.startsWith(origin)
          ? { headers: { Authorization: "t" } }
          : undefined,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({});
  });

  it("without onRequest, the request stays as the schema has it", async () => {
    expect(await load("/opts", { allowedOrigins: [] })).toEqual([
      "/opts?page=1&limit=10",
    ]);
  });
});
