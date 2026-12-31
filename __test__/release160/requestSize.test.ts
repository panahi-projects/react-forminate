import { afterEach, describe, expect, it, vi } from "vitest";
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

it("a name is paid for each item of its list", async () => {
  const query = { ["n".repeat(2_500)]: Array(2_500).fill(1) };
  const { error, fetchMock } = await send("/a", query, "");
  expect(error).toContain("longer than 100000 characters");
  expect(fetchMock).not.toHaveBeenCalled();
});

describe("the size of a body", () => {
  const key = { ["k".repeat(100_000)]: 1 };
  const { fill } = createReader({ response: key }, () => key);

  it.each([
    ["the names in an answer", Array(300).fill("{{$response}}")],
    ["names in what a function gives back", Array(300).fill(key)],
    ["texts in it", Array(300).fill("k".repeat(100_000))],
  ])("counts %s, also those used again", (_, body) => {
    expect(() => fill(body)).toThrow("more than 20000000 characters");
    expect(fill(body.slice(0, 100))).toHaveLength(100);
  });

  it("counts lists and texts of the schema as parts", () => {
    const list = Array(1_000).fill("a");
    expect(() => fill(Array(101).fill(list))).toThrow("more than 100000 parts");
  });
});
