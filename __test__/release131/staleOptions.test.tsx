import { fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  byId,
  json,
  renderForm,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

// Every request waits until the test answers it. `heedsAbort` is what fetch
// does; a wrapper around it may not.
type Request = { parent: string; signal: AbortSignal; answer: () => void };
let requests: Request[] = [];
let heedsAbort = true;
let failing: string[] = [];
const fetchMock = vi.fn(
  (url: string, { signal }: any) =>
    new Promise((resolve, reject) => {
      const parent = /q=(\w*)/.exec(url)?.[1] ?? "";
      if (heedsAbort)
        signal.addEventListener("abort", () => reject(new Error("aborted")));
      requests.push({
        parent,
        signal,
        answer: () =>
          failing.includes(parent)
            ? reject(new Error("offline"))
            : resolve(json([`${parent}1`, `${parent}2`])),
      });
    })
);
// Two attempts: a failed request is tried again once.
const answer = async (parent: string) => {
  for (let i = 0; i < 2; i++) {
    requests.filter((r) => r.parent === parent).forEach((r) => r.answer());
    await sleep(5);
  }
};
const sent = () => requests.map(({ parent }) => parent);

beforeEach(() => {
  requests = [];
  heedsAbort = true;
  failing = [];
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const isList = (fieldType: string) => /checkbox|multi/i.test(fieldType);
const start = async (
  fieldType: string,
  { debounce, dynamicOptions, wait = 5 }: any = {}
) => {
  const choice = isList(fieldType) ? ["A1"] : "A1";
  const view = await renderForm(
    [
      text("x", { _defaultValue: "A" }),
      {
        fieldId: "s",
        type: fieldType,
        label: "s",
        _defaultValue: choice,
        dynamicOptions: {
          endpoint: "/s",
          params: { q: "x" },
          dependsOn: ["x"],
          fetchOnInit: true,
          ...dynamicOptions,
        },
      },
      { fieldId: "r", type: "button", text: "r", buttonType: "reset" },
    ],
    { options: { ...(debounce !== undefined && { debounce }) } }
  );
  await waitFor(() => expect(sent()).toEqual(["A"]));
  await answer("A");
  type("x", "B");
  await waitFor(() => expect(sent()).toContain("B"), { timeout: 1500 });
  await sleep(wait);
  return { ...view, choice };
};
/** What the user can choose from. */
const offered = () => {
  const field = byId("s");
  if (field.tagName === "SELECT")
    return [...field.options].map((o: any) => o.value).filter(Boolean);
  if (field.getAttribute("aria-expanded") === "false") fireEvent.click(field);
  const inputs = [
    ...field.querySelectorAll('[type="radio"],[type="checkbox"]'),
  ];
  if (inputs.length) return inputs.map((input: any) => input.value);
  return [...document.querySelectorAll('[role="radio"], [role="option"]')].map(
    (item: any) => item.textContent.replace(" ✓", "")
  );
};

const types = ["select", "multiSelect", "radio", "checkbox", "gridview"];
describe.each(types)("parent A -> B -> A during B's request: %s", (kind) => {
  describe.each([
    ["the default debounce", undefined],
    ["debounce 0", 0],
    ["a debounce of 40", 40],
    ["a debounce of 300", 300],
  ])("with %s", (_, debounce) => {
    it.each([true, false])(
      "keeps the choice and A's options, abort heeded: %s",
      async (heeds) => {
        heedsAbort = heeds;
        const { submit, choice } = await start(kind, { debounce });
        type("x", "A");
        // B's answer comes before anything waits out the debounce ...
        await answer("B");
        expect(offered().some((o) => /^B/.test(o))).toBe(false);
        // ... and nothing that follows brings it back.
        await sleep((debounce ?? 500) + 30);
        await answer("A");
        await answer("B");
        expect(offered()).toEqual(["A1", "A2"]);
        expect(await submit()).toEqual({
          values: { x: "A", s: choice },
          isValid: true,
        });
      }
    );
  });

  it("without fetchOnInit", async () => {
    // A grid loads on mount unless it is told not to.
    if (kind === "gridview") return;
    await renderForm([
      text("x"),
      {
        fieldId: "s",
        type: kind,
        label: "s",
        dynamicOptions: {
          endpoint: "/s",
          params: { q: "x" },
          dependsOn: ["x"],
        },
        _defaultValue: isList(kind) ? ["A1"] : "A1",
      },
    ]);
    const change = async (parent: string) => {
      type("x", parent);
      await sleep(520);
    };
    await change("A");
    await answer("A");
    await change("B");
    type("x", "A");
    await answer("B");
    await sleep(520);
    expect(sent()).toEqual(["A", "B"]);
    expect(offered()).toEqual(["A1", "A2"]);
  });

  it("still drops the choice when B stays", async () => {
    const { submit } = await start(kind);
    await answer("B");
    await sleep(520);
    expect((await submit()).values).toEqual({
      x: "B",
      s: isList(kind) ? [] : "",
    });
  });

  it("A -> B -> A -> B ends with B's options", async () => {
    const { submit } = await start(kind);
    type("x", "A");
    await answer("B");
    type("x", "B");
    await sleep(520);
    await answer("B");
    expect(offered()).toEqual(["B1", "B2"]);
    expect((await submit()).values.s).toEqual(isList(kind) ? [] : "");
  });

  it("A -> B -> C applies C only", async () => {
    await start(kind);
    type("x", "C");
    await answer("B");
    await sleep(520);
    await answer("C");
    expect(offered()).toEqual(["C1", "C2"]);
  });
});

describe("parent A -> B -> A during B's request", () => {
  it("shows no loading text for ever", async () => {
    await start("select", { wait: 400 });
    await waitFor(() =>
      expect(byId("s-status").textContent).toBe("Loading...")
    );
    type("x", "A");
    await sleep(20);
    expect(byId("s-status").textContent).toBe("");
    expect(sent()).toEqual(["A", "B"]);
  });

  it("nor when A's options are old and can't be loaded again", async () => {
    await start("select", { dynamicOptions: { cacheTime: 1 }, wait: 400 });
    failing = ["A"];
    type("x", "A");
    await sleep(20);
    await answer("A");
    expect(byId("s-status").textContent).toBe("");
    expect(offered()).toEqual(["A1", "A2"]);
  });

  it("loads A again when its first request had failed", async () => {
    failing = ["A"];
    await start("select");
    failing = [];
    type("x", "A");
    await waitFor(() => expect(sent()).toEqual(["A", "A", "B", "A"]));
    await answer("A");
    expect(offered()).toEqual(["A1", "A2"]);
  });

  it("also when resetForm brings A back", async () => {
    failing = ["A"];
    const { submit } = await start("select");
    failing = [];
    fireEvent.click(byId("r"));
    await answer("B");
    await waitFor(() => expect(sent()).toEqual(["A", "A", "B", "A"]));
    await answer("A");
    expect(offered()).toEqual(["A1", "A2"]);
    expect((await submit()).values).toEqual({ x: "A", s: "A1" });
  });

  it("keeps the options when resetForm brings A back", async () => {
    const { submit } = await start("select");
    fireEvent.click(byId("r"));
    await answer("B");
    expect(sent()).toEqual(["A", "B"]);
    expect(offered()).toEqual(["A1", "A2"]);
    expect((await submit()).values).toEqual({ x: "A", s: "A1" });
  });
});
