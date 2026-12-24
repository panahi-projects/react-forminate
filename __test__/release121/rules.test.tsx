import { validationEngine } from "@/index";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { byId, renderForm, text, type } from "../hotfix111/helpers";

// The code of these rules is loaded at their first validation.
const chunks = vi.hoisted(() => ({ offline: false, loaded: [] as string[] }));
const load = (name: string) => async (original: () => Promise<any>) => {
  if (chunks.offline) throw new Error(`${name}: offline`);
  chunks.loaded.push(name);
  return await original();
};
vi.mock("@/helpers/validation/urlValidation", (original) =>
  load("url")(original as any)
);
vi.mock("@/helpers/validation/passwordValidation", (original) =>
  load("password")(original as any)
);

const errorOf = (id: string) => byId(`${id}-error`)?.textContent;
const site = (rest: any = {}) =>
  text("site", { validation: [{ type: "url" }], ...rest });

afterEach(() => {
  chunks.offline = false;
  vi.restoreAllMocks();
});

describe("url and password rules, loaded on demand", () => {
  // First, while nothing has been loaded.
  it("never passes a value that could not be checked", async () => {
    chunks.offline = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { submit } = await renderForm([
      site({ _defaultValue: "https://example.com" }),
      text("pw", {
        validation: [{ type: "password", message: "Not checked" }],
        _defaultValue: "Secret123!",
      }),
    ]);
    expect((await submit()).isValid).toBe(false);
    expect(errorOf("site")).toBe("Invalid value");
    expect(errorOf("pw")).toBe("Not checked");
    expect(log).toHaveBeenCalledTimes(2);
  });

  it("does not load a rule that the app replaced", async () => {
    const builtIn = validationEngine.strategyFor({ type: "url" })!;
    const validate = vi.fn(() => ({ isValid: false, message: "mine" }));
    validationEngine.registerStrategy("url", { validate });
    try {
      const { submit } = await renderForm([site({ _defaultValue: "x" })]);
      expect((await submit()).isValid).toBe(false);
      expect(errorOf("site")).toBe("mine");
      expect(validate).toHaveBeenCalledTimes(1);
      expect(chunks.loaded).toEqual([]);
    } finally {
      validationEngine.registerStrategy("url", builtIn);
    }
  });

  it("checks a form that is submitted right after it appeared", async () => {
    const { submit } = await renderForm([
      site({ _defaultValue: "not a url" }),
      text("pw", { validation: [{ password: true }], _defaultValue: "abc" }),
    ]);
    expect((await submit()).isValid).toBe(false);
    expect(errorOf("site")).toBe("Invalid URL format");
    expect(errorOf("pw")).toMatch(/^Password must contain at least 8/);

    type("site", "https://example.com");
    type("pw", "Secret123!");
    expect((await submit()).isValid).toBe(true);
    expect(errorOf("site")).toBeUndefined();
  });

  it("shows the error at the first blur", async () => {
    await renderForm([site()]);
    fireEvent.focus(byId("site"));
    type("site", "not a url");
    fireEvent.blur(byId("site"));
    expect(await screen.findByText("Invalid URL format")).toBeTruthy();
  });
});
