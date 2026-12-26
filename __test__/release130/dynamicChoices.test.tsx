import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerField } from "@/index";
import {
  byId,
  json,
  renderForm,
  sleep,
  text,
  type,
} from "../hotfix111/helpers";

type Answer = { body?: unknown; ok?: boolean; wait?: Promise<unknown> };
let answer: (url: string) => Answer;
const fetchMock = vi.fn(async (url: string) => {
  const { body, ok = true, wait } = answer(url);
  await wait;
  return json(body, { ok, status: ok ? 200 : 500 });
});
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const field = (
  fieldType: string,
  dynamicOptions: any = {},
  rest: any = {}
) => ({
  fieldId: "x",
  type: fieldType,
  label: "x",
  dynamicOptions: { endpoint: "/x", fetchOnInit: true, ...dynamicOptions },
  ...rest,
});
const status = () => byId("x-status")?.textContent;
const inputs = () =>
  [...byId("x").querySelectorAll("input")].map((input: any) => input.value);
const gate = () => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => (open = resolve));
  return { wait, open };
};

describe.each(["radio", "checkbox"])("%s with dynamicOptions", (fieldType) => {
  const isRadio = fieldType === "radio";
  const cities = (url: string): Answer => ({
    body: url.includes("country=de")
      ? [
          { value: 1, label: "Berlin" },
          { value: 2, label: "Bonn" },
        ]
      : [
          { value: 2, label: "Bonn" },
          { value: 3, label: "Tokyo" },
        ],
  });
  const dependent = {
    params: { country: "country" },
    dependsOn: ["country"],
  };

  it("loads its options, and is a group before they are there", async () => {
    const { wait, open } = gate();
    answer = () => ({ body: ["a", "b"], wait });
    await renderForm([field(fieldType, {}, { description: "d" })]);
    expect(byId("x").getAttribute("role")).toMatch(/group$/);
    expect(inputs()).toEqual([]);
    expect(byId("x-description")).toBeTruthy();
    open();
    await waitFor(() => expect(inputs()).toEqual(["a", "b"]));
  });

  it("stores the values as the server typed them", async () => {
    answer = cities;
    const { submit } = await renderForm([
      text("country", { _defaultValue: "de" }),
      field(fieldType, dependent),
    ]);
    fireEvent.click(await screen.findByLabelText("Berlin"));
    fireEvent.click(screen.getByLabelText("Bonn"));
    expect((await submit()).values.x).toEqual(isRadio ? 2 : [1, 2]);
  });

  it("reloads for another parent value and drops what is no longer offered", async () => {
    answer = cities;
    const { submit } = await renderForm([
      text("country", { _defaultValue: "de" }),
      field(fieldType, dependent, { _defaultValue: isRadio ? 1 : [1, 2] }),
    ]);
    await waitFor(() => expect(inputs()).toEqual(["1", "2"]));
    expect((await submit()).values.x).toEqual(isRadio ? 1 : [1, 2]);
    type("country", "jp");
    await waitFor(() => expect(inputs()).toEqual(["2", "3"]), {
      timeout: 2000,
    });
    await sleep(5);
    expect((await submit()).values.x).toEqual(isRadio ? "" : [2]);
  });

  it("shows its own options until the first load", async () => {
    const { wait, open } = gate();
    answer = () => ({ body: ["b"], wait });
    await renderForm([field(fieldType, {}, { options: ["a"] })]);
    expect(inputs()).toEqual(["a"]);
    open();
    await waitFor(() => expect(inputs()).toEqual(["b"]));
  });

  it("does not send a password, and takes no attributes from the server", async () => {
    answer = () => ({
      body: [{ value: "a", label: "a", onClick: "x", formAction: "//evil" }],
    });
    await renderForm([
      { ...text("pw"), type: "password", _defaultValue: "secret" },
      field(fieldType, { endpoint: "/x/{{pw}}", params: { p: "pw" } }),
    ]);
    await waitFor(() => expect(inputs()).toEqual(["a"]));
    expect(fetchMock.mock.calls[0][0]).not.toContain("secret");
    expect(byId("x").querySelector("[formaction],[onclick]")).toBeNull();
  });
});

const all = ["select", "multiSelect", "radio", "checkbox", "gridview"];

describe.each(all)("the state of the options of a %s", (fieldType) => {
  it("is loading, empty or failed, and none once they are there", async () => {
    const { wait, open } = gate();
    answer = () => ({ body: [], wait });
    await renderForm([field(fieldType)]);
    await waitFor(() => expect(status()).toBe("Loading..."));
    expect(byId("x-status").getAttribute("role")).toBe("status");
    open();
    await waitFor(() => expect(status()).toBe("No options available."));
    expect(screen.queryByText("Try again")).toBeNull();
  });

  it("can be tried again, and hands the focus back to the field", async () => {
    answer = () => ({ ok: false });
    await renderForm([field(fieldType)]);
    await waitFor(() =>
      expect(status()).toBe("The options could not be loaded.")
    );
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry).toHaveAttribute("type", "button");
    expect(retry).toHaveAccessibleDescription(
      "The options could not be loaded."
    );

    // It fails again.
    const { wait, open } = gate();
    answer = () => ({ ok: false, wait });
    retry.focus();
    fireEvent.click(retry);
    await waitFor(() => expect(status()).toBe("Loading..."));
    expect(document.activeElement).toBe(retry);
    expect(retry).toHaveAttribute("aria-disabled", "true");
    const count = fetchMock.mock.calls.length;
    fireEvent.click(retry); // ignored while loading
    expect(fetchMock).toHaveBeenCalledTimes(count);
    open();
    await waitFor(() => expect(status()).toContain("could not"));
    expect(document.activeElement).toBe(retry);

    answer = () => ({ body: [{ value: "a", label: "A" }] });
    fireEvent.click(retry);
    await waitFor(() => expect(status()).toBe(""));
    await sleep(5);
    expect(screen.getAllByText("A").length).toBeGreaterThan(0);
    expect(screen.queryByText("Try again")).toBeNull();
    const root = byId("x");
    expect(
      root === document.activeElement || root.contains(document.activeElement)
    ).toBe(true);
  });

  it("uses the texts of the form, and of the field over them", async () => {
    answer = () => ({ ok: false });
    await renderForm([field(fieldType, { status: { retryText: "دوباره" } })], {
      options: {
        dynamicOptionsStatus: { errorText: "خطا", retryText: "no" },
      },
    });
    await waitFor(() => expect(status()).toBe("خطا"));
    expect(screen.getByRole("button", { name: "دوباره" })).toBeTruthy();
  });

  it("can be turned off", async () => {
    answer = () => ({ ok: false });
    await renderForm([field(fieldType, { status: { visible: false } })]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await sleep(20);
    expect(byId("x-status")).toBeNull();
  });

  it("is told apart after a parent change", async () => {
    answer = (url) => (url.includes("p=bad") ? { ok: false } : { body: ["A"] });
    await renderForm([
      text("p", { debounce: 50 }),
      field(fieldType, {
        params: { p: "p" },
        dependsOn: ["p"],
        fetchOnInit: false,
      }),
    ]);
    type("p", "ok");
    await waitFor(() => expect(screen.queryAllByText("A")).not.toEqual([]));
    type("p", "bad");
    await waitFor(() => expect(status()).toContain("could not"));
    expect(screen.queryAllByText("A")).toEqual([]);
    // Retry asks for the value of now.
    type("p", "ok2");
    fireEvent.click(screen.getByText("Try again"));
    await waitFor(() => expect(screen.queryAllByText("A")).not.toEqual([]));
    expect(fetchMock.mock.lastCall![0]).toContain("p=ok2");
  });
});

describe("the state of the options", () => {
  it("a quick answer shows no loading text", async () => {
    answer = () => ({ body: ["a"] });
    const seen: any[] = [];
    await renderForm([field("select")]);
    const observer = new MutationObserver(() => seen.push(status()));
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    await waitFor(() => expect(byId("x").options).toHaveLength(2));
    await sleep(350);
    observer.disconnect();
    expect(seen).not.toContain("Loading...");
  });

  it("refreshing old options says nothing, also when it fails", async () => {
    answer = () => ({ body: ["a"] });
    await renderForm([text("p"), field("select", { cacheTime: 30 })]);
    await waitFor(() => expect(byId("x").options).toHaveLength(2));
    await sleep(60);
    answer = () => ({ ok: false });
    const calls = fetchMock.mock.calls.length;
    type("p", "1");
    await waitFor(() =>
      expect(fetchMock.mock.calls.length).toBeGreaterThan(calls)
    );
    await sleep(20);
    expect(status()).toBe("");
    expect(byId("x").options).toHaveLength(2);
  });

  it("a request that keeps failing is not repeated by its own state", async () => {
    answer = () => ({ ok: false });
    await renderForm([field("select", { cacheTime: 1 })]);
    await waitFor(() => expect(status()).toContain("could not"));
    await sleep(100);
    expect(fetchMock).toHaveBeenCalledTimes(2); // with its one retry
  });

  it("goes with a reset", async () => {
    answer = () => ({ ok: false });
    await renderForm([
      text("p"),
      field("select", { fetchOnInit: false, dependsOn: ["p"] }),
      { fieldId: "r", type: "button", text: "Reset", buttonType: "reset" },
    ]);
    expect(status()).toBeFalsy(); // nothing was asked for yet
    type("p", "1");
    await waitFor(() => expect(status()).toContain("could not"), {
      timeout: 2000,
    });
    fireEvent.click(screen.getByText("Reset"));
    await waitFor(() => expect(status()).toBe(""));
  });

  it("describes the field", async () => {
    answer = () => ({ ok: false });
    await renderForm([field("select")]);
    await waitFor(() => expect(status()).toContain("could not"));
    expect(byId("x")).toHaveAccessibleDescription(
      "The options could not be loaded."
    );
  });

  it("reaches custom field types through useField and useFormMeta", async () => {
    const { useFormMeta, useField } = await import("@/index");
    answer = () => ({ ok: false });
    const seen: any[] = [];
    const Custom = (props: any) => {
      useField(props);
      seen.push((useFormMeta() as any).dynamicOptionsState.x);
      return <i id="x" data-options={typeof props.options} />;
    };
    registerField("radio", Custom);
    try {
      await renderForm([field("radio")]);
      await waitFor(() => expect(seen).toContain("failed"));
      expect(seen).toContain("loading");
      expect(byId("x").dataset.options).toBe("undefined");
      expect(byId("x-status")).toBeNull();
    } finally {
      const { default: Radio } = await import("@/components/Fields/RadioField");
      const { unregisterField } = await import("@/index");
      unregisterField("radio");
      registerField("radio", Radio);
    }
  });
});
