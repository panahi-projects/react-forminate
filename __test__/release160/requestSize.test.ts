import { afterEach, expect, it, vi } from "vitest";
import { createReader } from "@/eventActions/placeholders";
import { sendRequest } from "@/eventActions/sendRequest";

afterEach(() => vi.unstubAllGlobals());

const send = (endpoint: string, query: unknown, value: string) => {
  const fetchMock = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);
  return sendRequest({ endpoint, query } as any, {
    reader: createReader({}, () => value),
    access: { allowedEndpoints: ["/a"] },
    signal: new AbortController().signal,
  }).then(({ error }) => ({ error: String(error), fetchMock }));
};

it.each([
  ["in one list", "/a", { q: Array(200).fill("{{x}}") }],
  ["under many names", "/a", { a: "{{x}}", b: "{{x}}", c: "{{x}}" }],
  ["with the endpoint", "/a?x={{x}}", { q: "{{x}}" }],
])(
  "the parts of an address share one limit, %s",
  async (_, endpoint, query) => {
    const { error, fetchMock } = await send(
      endpoint,
      query,
      "a".repeat(60_000)
    );
    expect(error).toContain("longer than 100000 characters");
    expect(fetchMock).not.toHaveBeenCalled();
  }
);

it("an address below the limit is sent", async () => {
  const { fetchMock } = await send(
    "/a",
    { q: Array(9).fill("{{x}}") },
    "a".repeat(9_000)
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
