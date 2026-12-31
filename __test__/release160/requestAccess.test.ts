import { describe, expect, it } from "vitest";
import {
  Access,
  checkAddress,
  problemWithHeader,
} from "@/eventActions/requestAccess";

const page = { base: "https://app.test/shop/form", origin: "https://app.test" };
const access: Access = {
  allowedEndpoints: [
    "/api/forms/",
    "/api/exact",
    "https://api.test/lookup/",
    "https://other.test/",
  ],
};
const check = (
  address: string,
  value: string | Record<string, string> = "",
  given = access
) =>
  checkAddress(
    address,
    (name) => (typeof value === "string" ? value : value[name]),
    given,
    page
  );
const urlOf = (...args: Parameters<typeof check>) => {
  const { url, problem } = check(...args) as any;
  return url?.href ?? `refused: ${problem}`;
};

describe("what is allowed", () => {
  it.each([
    ["/api/forms/customers", "", "https://app.test/api/forms/customers"],
    ["/api/forms/", "", "https://app.test/api/forms/"],
    ["/api/exact?a=1#x", "", "https://app.test/api/exact?a=1"],
    ["../api/exact", "", "refused"],
    ["https://api.test/lookup/a", "", "https://api.test/lookup/a"],
    ["https://other.test/any/thing", "", "https://other.test/any/thing"],
    // One part of the address, whatever is in it.
    [
      "/api/forms/{{x}}",
      "a b/ü?&#%",
      "https://app.test/api/forms/a%20b%2F%C3%BC%3F%26%23%25",
    ],
    ["/api/forms/{{ x }}", "a", "https://app.test/api/forms/a"],
    [
      "/api/forms/a?q={{x}}",
      "1&admin=1#",
      "https://app.test/api/forms/a?q=1%26admin%3D1%23",
    ],
    [
      "/api/forms/a?q={{x}}",
      "../..\n",
      "https://app.test/api/forms/a?q=..%2F..%0A",
    ],
    ["/api/forms/{{x}}", "v1.2..3", "https://app.test/api/forms/v1.2..3"],
    ["/api/forms/{{x}}", "...", "https://app.test/api/forms/..."],
    ["/api/forms/À/{{x}}", "À", "https://app.test/api/forms/%C3%80/%C3%80"],
  ])("%s with %j", (address, value, expected) => {
    expect(urlOf(address, value).slice(0, expected.length)).toBe(expected);
  });

  it("lists a folder only with a slash at the end", () => {
    for (const address of [
      "/api/exact/below",
      "/api/exactly",
      "/api/forms",
      "/api/formsx/a",
      "/API/forms/a",
      "http://app.test/api/forms/a",
      "https://app.test:8443/api/forms/a",
      "https://api.test/other",
      "https://api.test.evil.test/lookup/a",
    ])
      expect(urlOf(address)).toContain("not in allowedEndpoints");
  });
});

const dots = [
  "..",
  ".",
  "../..",
  "a/../../b",
  "..\\..",
  "\\..",
  "%2e%2e",
  "%2E.",
  ".%2e",
  "%252e%252e",
  "%25252e%25252e",
  "%2525252525252e%2525252525252e",
  "..%2f..",
  "..%5c..",
  "a%2f..%2fb",
  "%zz/%2e%2e",
  "%zz/%252e%252e",
  "%c0%ae%c0%ae",
  "%u002e%u002e",
  "..;",
  "..%3f",
  "..%23x",
  "..%253fx",
  ".. ",
  "%e0%80%ae%e0%80%ae",
  "%f0%80%80%ae%f0%80%80%ae",
  "%25e0%2580%25ae",
  "..;x=1",
  "a/..;/b",
  "\u0000",
  ".\t.",
  ".\n.",
  "a\r\nX: 1",
  "%0d%0a",
  "%00",
  "\u007f",
  "\ud800",
];

describe("a value can't lead anywhere else", () => {
  it.each(dots)("%j as a part of the path", (value) => {
    for (const address of [
      "/api/forms/{{x}}",
      "/api/forms/{{x}}/edit",
      "/api/forms/a/{{x}}?b=1",
      "https://api.test/lookup/{{x}}",
      // Everything is allowed there, so only the check of the path is left.
      "https://other.test/a/{{x}}/b",
    ])
      expect(urlOf(address, value)).toMatch(/^refused/);
  });

  it("written into the schema neither", () => {
    for (const value of dots)
      if (!/[%;]/.test(value) || !value.includes("zz"))
        expect(urlOf(`https://other.test/a/${value}/b`)).toMatch(
          value === "\ud800" ? /^https:\/\/other\.test\/a\// : /^refused/
        );
  });

  it("put together from two values", () => {
    expect(urlOf("/api/forms/{{x}}{{x}}/a", ".")).toMatch(/^refused/);
    expect(urlOf("/api/forms/.{{x}}/a", ".")).toMatch(/^refused/);
    expect(urlOf("/api/forms/%2{{x}}%2{{x}}/a", "e")).toMatch(/^refused/);
    expect(urlOf("/api/forms/%{{a}}/b", { a: "2e." })).toMatch(/^refused/);
  });

  it.each([
    ["//{{x}}/lookup/a", "api.test"],
    ["https://{{x}}/lookup/a", "api.test"],
    ["https://{{x}}.test/lookup/a", "api"],
    ["https://api{{x}}.test/lookup/a", ""],
    ["https://api.test{{x}}/lookup/a", ":443"],
    ["https://api.test{{x}}/lookup/a", "@evil.test"],
    ["https://{{x}}@api.test/lookup/a", "me"],
    ["https://a:b@api.test/lookup/a", ""],
    ["https://api.test@evil.test/lookup/a", ""],
    ["{{x}}://api.test/lookup/a", "https"],
    ["{{x}}:alert(1)", "javascript"],
    // Without the value, a site of its own starts here.
    ["/{{x}}/api.test/lookup/a", ""],
    ["{{x}}/api.test/lookup/a", "/"],
    ["{{x}}", "https://api.test/lookup/a"],
    ["{{x}}", "//api.test/lookup/a"],
    ["{{x}}", "/\\api.test/lookup/a"],
    ["{{x}}", "javascript:alert(1)"],
    ["{{x}}api/exact", "/"],
  ])("%s with %j", (address, value) => {
    expect(urlOf(address, value)).toMatch(/^refused/);
  });

  it.each([
    "javascript:alert(1)",
    "data:application/json,{}",
    "blob:https://app.test/1",
    "file:///etc/passwd",
    "ftp://api.test/lookup/a",
    "ws://api.test/lookup/a",
    "//evil.test/api/forms/a",
    "/\\evil.test/api/forms/a",
    "\\\\evil.test/api/forms/a",
    " //evil.test/api/forms/a",
    "/\t/evil.test/api/forms/a",
    "https:evil.test/api/forms/a",
    "https:\\\\evil.test/api/forms/a",
    "http://[::1/",
  ])("nor can the address %j", (address) => {
    expect(urlOf(address)).toMatch(/^refused/);
  });
});

describe("the lists of the app", () => {
  it("nothing is allowed without allowedEndpoints", () => {
    for (const given of [
      {},
      { allowedEndpoints: [] },
      { allowedOrigins: ["https://app.test"] },
    ])
      expect(urlOf("/api/forms/a", "", given)).toMatch(/^refused/);
  });

  it("allowedOrigins counts as well, but not for the page's own site", () => {
    const allowedEndpoints = ["/api/", "https://api.test/"];
    const both = (allowedOrigins: string[]) => ({
      allowedEndpoints,
      allowedOrigins,
    });
    expect(urlOf("/api/a", "", both([]))).toContain("https://app.test/api/a");
    expect(urlOf("https://api.test/a", "", both([]))).toContain(
      'not in allowedOrigins. To allow it, add "https://api.test"'
    );
    expect(
      urlOf("https://api.test/a", "", both(["nonsense", "https://api.test/x"]))
    ).toBe("https://api.test/a");
  });

  it("a site without a slash at the end is only its first page", () => {
    const given = { allowedEndpoints: ["https://api.test"] };
    expect(urlOf("https://api.test/", "", given)).toBe("https://api.test/");
    expect(urlOf("https://api.test?a=1", "", given)).toContain("api.test/?a=1");
    expect(urlOf("https://api.test/admin", "", given)).toMatch(/^refused/);
  });

  it("ignores entries that can't be compared", () => {
    for (const entry of [
      "/api/forms/a?x=1",
      "/api/forms/#x",
      "http://[",
      null as any,
    ])
      expect(
        urlOf("/api/forms/a?x=2", "", { allowedEndpoints: [entry] })
      ).toMatch(/^refused/);
    expect(urlOf("/api/a", "", { allowedEndpoints: ["/api/a?x=1"] })).toContain(
      'entries can\'t hold "?" or "#"'
    );
  });

  it("says what to add, without the value", () => {
    expect(urlOf("/api/x/{{id}}/y?z=1", "secret")).toContain(
      'add "/api/x/" to the prop allowedEndpoints'
    );
    expect(urlOf("/api/x-{{id}}", "secret")).toContain('add "/api/"');
    expect(urlOf("https://new.test/a/b?c={{id}}", "secret")).toContain(
      'add "https://new.test/a/b"'
    );
    expect(urlOf("/api/x/{{id}}", "secret")).not.toContain("secret");
  });
});

it("headers: three names, plain text, only JSON", () => {
  const isFine = (name: string, value: unknown = "x") =>
    !problemWithHeader(name, value);
  for (const name of [
    "Cookie",
    "cookie2",
    "Host",
    "Authorization",
    "X-Original-URL",
    "X-HTTP-Method-Override",
    "Origin",
    "Referer",
    "__proto__",
    "",
    "Accept ",
  ])
    expect(isFine(name)).toBe(false);
  expect(isFine("ACCEPT", "text/csv, */*")).toBe(true);
  expect(isFine("Accept-Language", "fa")).toBe(true);
  for (const value of ["a\r\nCookie: b", "ü", 5, null, {}, "{{a}}"])
    expect(isFine("Accept", value)).toBe(false);
  for (const type of [
    "application/json",
    "application/json; charset=utf-8",
    "application/vnd.api+json",
  ])
    expect(isFine("content-type", type)).toBe(true);
  for (const type of ["text/plain", "multipart/form-data", "application/jsonp"])
    expect(isFine("Content-Type", type)).toBe(false);
});
