import { describe, expect, it } from "vitest";
import { validationEngine } from "../../src/helpers/validation/validationStrategies";
import { validateForm } from "../../src/helpers/validation/validation";
import { FormDataCollectionType, ValidationRule } from "../../src/types";

const run = (value: unknown, rule: ValidationRule) =>
  validationEngine.validate(value, [rule]);

describe("required rule", () => {
  it("uses the rule message when one is given", async () => {
    expect(await run("", { type: "required", message: "Pick one." })).toEqual({
      isValid: false,
      message: "Pick one.",
    });
  });

  it("falls back to the default message", async () => {
    expect((await run("", { type: "required" })).message).toBe(
      "This field is required."
    );
  });

  it("shows the field's requiredMessage through validateForm", async () => {
    const schema: FormDataCollectionType = {
      formId: "f",
      fields: [
        {
          fieldId: "username",
          type: "text",
          required: true,
          requiredMessage: "Pick a username.",
        },
        { fieldId: "email", type: "text", required: true },
      ],
    };
    let errors: Record<string, string> = {};
    await validateForm(schema, {}, (e) => (errors = e), {}, true);
    expect(errors).toEqual({
      username: "Pick a username.",
      email: "This field is required.",
    });
  });
});

describe("url rule", () => {
  const absolute: ValidationRule = { type: "url", requireAbsolute: true };

  it.each([
    "http://localhost:3000",
    "http://localhost:3000/api?x=1",
    "https://example.com",
    "http://example.com/path?x=1#y",
    "https://sub.example.co.uk:8443/a/b.html?q=a%20b&r=2#frag",
    "http://192.168.1.1:8080/status",
    "https://user:pass@example.com/",
    "http://[::1]:3000/",
    "https://пример.рф/путь",
    "http://intranet",
    "http://api:3000",
    "http://my-service:8080/health?x=1#y",
    "https://web1/",
    "http://3d/",
  ])("requireAbsolute accepts %s", async (url) => {
    expect((await run(url, absolute)).isValid).toBe(true);
  });

  it.each([
    "example.com",
    "www.example.com/path",
    "/about",
    "about/team",
    "//cdn.example.com/x.js",
    "http://",
    "intranet",
    "api:3000",
    "http://-api/",
    "http://api-/",
    "http://1234",
    "http://1.2.3/",
    "http://exa mple.com",
    "http://999.1.1.1/",
    "http://example.com:99999/",
    "ftp://example.com",
  ])("requireAbsolute rejects %s", async (url) => {
    expect(await run(url, absolute)).toEqual({
      isValid: false,
      message: "Absolute URL with http:// or https:// is required.",
    });
  });

  it("without requireAbsolute still accepts relative and host-only values", async () => {
    for (const url of [
      "example.com",
      "/about",
      "/search?q=1",
      "//cdn.example.com/x.js",
      "localhost:3000",
      "http://example.com/path?x=1#y",
    ]) {
      expect((await run(url, { type: "url" })).isValid, url).toBe(true);
    }
    expect((await run("not a url", { type: "url" })).isValid).toBe(false);
  });

  it("requireHttps rejects http and protocol-less values", async () => {
    const rule: ValidationRule = { type: "url", requireHttps: true };
    expect((await run("https://example.com/a?b=1", rule)).isValid).toBe(true);
    expect((await run("http://example.com", rule)).message).toBe(
      "HTTPS URL is required."
    );
    expect((await run("example.com", rule)).isValid).toBe(false);
  });

  it("requireAbsolute + requireHttps together", async () => {
    const rule: ValidationRule = {
      type: "url",
      requireAbsolute: true,
      requireHttps: true,
    };
    expect((await run("https://localhost:3000/x?y#z", rule)).isValid).toBe(
      true
    );
    expect((await run("http://localhost:3000", rule)).isValid).toBe(false);
  });

  it("allowRelative: false rejects paths", async () => {
    const rule: ValidationRule = { type: "url", allowRelative: false };
    expect((await run("/about", rule)).message).toBe(
      "Relative paths are not allowed."
    );
    expect((await run("https://example.com/about", rule)).isValid).toBe(true);
  });

  it("validateAs ip / ipPort still work", async () => {
    expect(
      (await run("192.168.1.1", { type: "url", validateAs: "ip" })).isValid
    ).toBe(true);
    expect(
      (await run("192.168.1", { type: "url", validateAs: "ip" })).isValid
    ).toBe(false);
    expect(
      (await run("10.0.0.1:8080", { type: "url", validateAs: "ipPort" }))
        .isValid
    ).toBe(true);
    expect(
      (await run("10.0.0.1:0", { type: "url", validateAs: "ipPort" })).isValid
    ).toBe(false);
  });

  it("does not backtrack catastrophically on long invalid input", async () => {
    const start = Date.now();
    for (const url of [
      "a".repeat(5000) + "!",
      "a.com/" + "a".repeat(5000) + "!",
      "localhost/" + "a".repeat(5000) + "!",
      "1.1.1.1/" + "a".repeat(5000) + "!",
      "http://" + "a".repeat(5000) + "!",
      "http://" + "a.".repeat(2500) + "!",
      "http://" + "1".repeat(5000) + "a!",
      "http://" + "a-".repeat(2500) + "!",
    ]) {
      await run(url, { type: "url", requireAbsolute: true });
      await run(url, { type: "url" });
    }
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe("file rule", () => {
  const MB = 1024 * 1024;
  const file = (name: string, type: string, size: number) =>
    new File([new Uint8Array(size)], name, { type });

  it("passes when nothing is selected (required handles emptiness)", async () => {
    for (const empty of [undefined, null, [], {}]) {
      expect((await run(empty, { type: "file", minFiles: 2 })).isValid).toBe(
        true
      );
    }
  });

  it("enforces maxSizeMB on File, metadata and base64 values", async () => {
    const rule: ValidationRule = { type: "file", maxSizeMB: 1 };
    expect((await run(file("a.png", "image/png", MB), rule)).isValid).toBe(
      true
    );
    expect(await run(file("big.png", "image/png", MB + 1), rule)).toEqual({
      isValid: false,
      message: '"big.png" is larger than the 1 MB limit.',
    });
    expect(
      (
        await run(
          { name: "m.pdf", type: "application/pdf", size: 2 * MB },
          rule
        )
      ).isValid
    ).toBe(false);
    const b64 = (bytes: number) =>
      "data:image/png;base64," + Buffer.alloc(bytes).toString("base64");
    expect((await run(b64(MB), rule)).isValid).toBe(true);
    expect((await run(b64(MB + 3), rule)).message).toBe(
      "A file is larger than the 1 MB limit."
    );
  });

  it("enforces minFiles", async () => {
    const rule: ValidationRule = { type: "file", minFiles: 2 };
    expect(await run([file("a.txt", "text/plain", 1)], rule)).toEqual({
      isValid: false,
      message: "Select at least 2 files.",
    });
    expect(
      (
        await run(
          [file("a.txt", "text/plain", 1), file("b.txt", "text/plain", 1)],
          rule
        )
      ).isValid
    ).toBe(true);
  });

  it("enforces fileTypes by MIME, wildcard and extension", async () => {
    const rule: ValidationRule = {
      type: "file",
      fileTypes: ["application/pdf", "image/*", ".md"],
    };
    expect((await run(file("a.pdf", "application/pdf", 1), rule)).isValid).toBe(
      true
    );
    expect((await run(file("a.jpg", "image/jpeg", 1), rule)).isValid).toBe(
      true
    );
    expect((await run(file("README.MD", "", 1), rule)).isValid).toBe(true);
    expect(
      await run(
        [
          file("a.pdf", "application/pdf", 1),
          file("x.zip", "application/zip", 1),
        ],
        rule
      )
    ).toEqual({
      isValid: false,
      message:
        '"x.zip" is not an allowed file type (application/pdf, image/*, .md).',
    });
  });

  it("uses a custom message when one is given", async () => {
    expect(
      (
        await run(file("x.zip", "application/zip", 1), {
          type: "file",
          fileTypes: ["image/*"],
          message: "Images only.",
        })
      ).message
    ).toBe("Images only.");
  });

  it("is applied from the file field's own props by validateForm", async () => {
    const schema: FormDataCollectionType = {
      formId: "f",
      fields: [
        {
          fieldId: "docs",
          type: "file",
          multiple: true,
          minFiles: 2,
          maxSizeMB: 1,
          fileTypes: ["application/pdf"],
        },
      ],
    };
    let errors: Record<string, string> = {};
    await validateForm(
      schema,
      { docs: [file("a.pdf", "application/pdf", 10)] },
      (e) => (errors = e),
      {},
      true
    );
    expect(errors).toEqual({ docs: "Select at least 2 files." });

    await validateForm(
      schema,
      {
        docs: [
          file("a.pdf", "application/pdf", 10),
          file("b.txt", "text/plain", 10),
        ],
      },
      (e) => (errors = e),
      {},
      true
    );
    expect(errors.docs).toMatch(/"b.txt" is not an allowed file type/);
  });
});
