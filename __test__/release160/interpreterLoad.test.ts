import { describe, expect, it } from "vitest";
import { compile } from "@/storedFunctions/compile";
import { Budget, createBudget } from "@/storedFunctions/limits";
import { evaluate } from "./evaluate";

const breathe = () => new Promise((resolve) => setTimeout(resolve));

const value = {
  text: "a".repeat(100_000),
  huge: "x".repeat(5_000_000),
  numbers: Array.from({ length: 10_000 }, (_, i) => i % 7),
  items: Array.from({ length: 10_000 }, (_, i) => ({ id: i, name: `n${i}` })),
  keys: Object.fromEntries(
    Array.from({ length: 9_000 }, (_, i) => [`k${i}`, i])
  ),
};

const forever = (body: string, before = "") =>
  `(v) => { ${before} let i = 0; for (;;) { i++; ${body} } }`;
const body = (part: string, length = 9_500) =>
  part.repeat(Math.floor(length / part.length));
const accents = (count: number) => `'\\u0316\\u0301'.repeat(${count})`;

/** Each would run for seconds up to forever if only its steps were counted. */
const ENDLESS: Record<string, string> = {
  "an empty loop": "() => { for (;;) {} }",
  "a loop with a long body": `(v) => { for (;;) { ${body("v.s;")} } }`,
  "a loop over a long condition": `(v) => { for (;;) ${body("v.a||")} 0 }`,
  "a loop that makes functions": `() => { for (;;) { ${body("(()=>1)();")} } }`,
  "a loop that makes dates": `() => { for (;;) { ${body("new Date();")} } }`,
  "calls that double":
    "() => { const f = (n) => n < 2 ? 1 : f(n-1) + f(n-2); return f(40); }",
  "nested callbacks": "(v) => v.items.map(() => v.items.map(() => 1))",
  "spreading a list": forever("[...v.numbers]"),
  "spreading an object": forever("({ ...v.keys })"),
  "the rest of an object": forever("const { a, ...rest } = v.keys;"),
  entries: forever("Object.entries(v.keys)"),
  "an accumulator that is copied":
    "(v) => v.items.reduce((all, x) => ({ ...all, [x.id]: 1 }), {})",
  sorting: forever("[...v.numbers].sort((a, b) => a - b)"),
  "sorting texts": forever("[...v.numbers].sort()"),
  "a comparator that never agrees": forever(
    "[...v.numbers].sort(() => 1).sort(() => -1)"
  ),
  flat: forever(
    "l.flat(9)",
    "let l = [1]; for (let j = 0; j < 12; j++) l = [l, l];"
  ),
  "looking for long texts": forever(
    "l.includes(b)",
    "const a = 'a'.repeat(9e4), b = a.slice(1) + 'b', l = Array.from({ length: 3000 }, () => a);"
  ),
  "comparing long texts": forever(
    "a === b",
    "const a = 'a'.repeat(1e5), b = 'a'.repeat(99999) + 'b';"
  ),
  "searching a long text": forever("v.text.indexOf('b')"),
  "searching a huge text": forever("v.huge.indexOf('y')"),
  "splitting a text": forever("s.split('')", "const s = 'a'.repeat(9000);"),
  trimming: forever("s.trim()", "const s = ' '.repeat(99999);"),
  "upper case": forever("s.toUpperCase()", "const s = '\\u0149'.repeat(3e4);"),
  normalize: forever(
    "s.normalize('NFC')",
    `const s = 'a' + ${accents(20_000)};`
  ),
  "comparing accents": forever(
    "s.localeCompare(s + 'x')",
    `const s = 'a' + ${accents(4_000)};`
  ),
  "a long list of locales": forever(
    "i.toLocaleString(l)",
    "const l = Array.from({ length: 3000 }, () => 'en-US');"
  ),
  "numbers in a locale": forever(
    "i.toLocaleString(['de', 'fa'], { style: 'currency', currency: 'IRR' })"
  ),
  "dates in a locale": forever(
    "d.toLocaleString('fa-IR', { dateStyle: 'full', timeZone: 'Asia/Tehran' })",
    "const d = new Date(0);"
  ),
  "reading dates": forever("Date.parse(s)", "const s = '('.repeat(9e4);"),
  "long numbers": forever("Number(s)", "const s = '1'.repeat(1e5);"),
  "digits of a number": forever("(1.7e308).toString(3)"),
  "a callback for each match": forever(
    "s.replace(/a/g, () => s)",
    "const s = 'a'.repeat(300);"
  ),
  "patterns that try everything": forever(
    "/(a+)+$/.test(s)",
    "const s = 'a'.repeat(30) + 'b';"
  ),
  "patterns with optional parts": forever(
    "/(?:a?){30}a{30}/.test(s)",
    "const s = 'a'.repeat(29);"
  ),
  "patterns with many wildcards": forever(
    "/(.*)(.*)(.*)(.*)x/.test(s)",
    "const s = 'a'.repeat(200);"
  ),
  "patterns that look ahead": forever(
    "/(?=(?=(?=a*b)a*b)a*b)/.test(s)",
    "const s = 'a'.repeat(5000);"
  ),
  "nested repetitions":
    "() => /((((a{1,99}){1,99}){1,99}){1,99}){1,99}b/.test('a'.repeat(99))",
  "a pattern with many groups": `() => /(?:${"(a)?".repeat(2000)})*/.test('a'.repeat(1000))`,
  "a pattern with a big class": `() => { const r = /[${Array.from({ length: 4500 }, (_, i) => String.fromCharCode(0x4e00 + i * 2)).join("")}]+$/i; for (;;) r.test('\\u9000'.repeat(300)); }`,
};

/** Each would fill the memory. */
const GROWING: Record<string, string> = {
  "a text that doubles": "() => { let s = 'a'; for (;;) s += s; }",
  repeat: "() => 'a'.repeat(1e9)",
  padStart: "() => 'a'.padStart(1e9)",
  join: "() => Array.from({ length: 9999 }).join('a'.repeat(9999))",
  "$& in a replacement":
    "() => 'a'.repeat(3000).replace(/a+/, '$&'.repeat(3000))",
  "$` in a replacement":
    "() => 'a'.repeat(300).replace(/a/g, \"$`$'\".repeat(300))",
  replaceAll: "() => 'a'.repeat(9000).replaceAll('a', 'b'.repeat(9000))",
  "a list that doubles": "() => { let l = [1]; for (;;) l = [...l, ...l]; }",
  concat: "(v) => { let l = v.numbers; for (;;) l = l.concat(l); }",
  flatMap: "(v) => v.items.flatMap(() => v.numbers)",
  push: "() => { const l = []; for (;;) l.push(l); }",
  "the length of a list": "() => { const l = []; l.length = 4e9; return l; }",
  "a far index": "() => { const l = []; l[4e9] = 1; return l; }",
  "Array.from": "() => Array.from({ length: 4e9 })",
  "a result that repeats itself":
    "() => { let l = [1, 1]; for (let i = 0; i < 40; i++) l = [l, l]; return l; }",
  "a result that contains itself":
    "() => { const l = []; l.push(l); return l; }",
  "a result with many long texts":
    "() => { const s = 'a'.repeat(1e5); return Array.from({ length: 9999 }, () => s); }",
  "calls without an end": "() => { const f = () => f(); return f(); }",
  "functions in functions":
    "() => { let f = () => 1; for (let i = 0; i < 900; i++) { const g = f; f = () => g(); } return f(); }",
};

describe("a hostile function ends soon", () => {
  // They take up to 80 ms. The limit leaves room for a slow, busy machine, and
  // is still far from what any of them would take without the step limit.
  const LIMIT = 3_000;

  it.each(Object.entries({ ...ENDLESS, ...GROWING }))(
    "%s",
    async (_, source) => {
      await breathe();
      const start = performance.now();
      expect(() => evaluate(source, value)).toThrow(
        /^it (takes too long|makes a (text|list)|calls itself|gives back too much|can't set)/
      );
      expect(performance.now() - start).toBeLessThan(LIMIT);
    }
  );

  it.each([
    ["brackets", `() => ${"(".repeat(4_000)}1${")".repeat(4_000)}`],
    ["lists", `() => ${"[".repeat(4_900)}${"]".repeat(4_900)}`],
    ["functions", `${"() => ".repeat(1_600)}1`],
    ["signs", `() => ${"-+".repeat(4_000)}1`],
    ["conditions", `() => ${"1?".repeat(3_000)}1${":1".repeat(3_000)}`],
    ["groups", `() => /${"(".repeat(4_000)}a${")".repeat(4_000)}/`],
    ["length", `() => ${"1+".repeat(1_000_000)}1`],
  ])("a text with too much of: %s", (_, source) => {
    const start = performance.now();
    expect(() => compile(source)).toThrow(
      /too (long|deep|many|large)|the pattern/
    );
    expect(performance.now() - start).toBeLessThan(LIMIT);
  });

  it("many expensive functions share a budget, until the next task", async () => {
    await breathe();
    const func = compile(
      "() => { let i = 0; while (i < 5000) i++; return i; }"
    );
    const budgets = [createBudget("open"), createBudget("open")];
    const call = (budget = budgets[0]) =>
      func([], { budget, hidden: new Map() }).data;
    const start = performance.now();
    let failed = 0;
    for (let i = 0; i < 1_000; i++)
      try {
        call();
      } catch {
        failed++;
      }
    expect(performance.now() - start).toBeLessThan(LIMIT * 2);
    expect(failed).toBeGreaterThan(500);
    expect(failed).toBeLessThan(1_000);
    expect(() => call()).toThrow("together with the other functions");
    expect(call(budgets[1])).toBe(5000);
    await breathe();
    expect(call()).toBe(5000);
  });

  it("all forms of a page together have a limit too", async () => {
    await breathe();
    const func = compile("() => { for (;;) {} }");
    const start = performance.now();
    const attempt = (budget: Budget) => func([], { budget, hidden: new Map() });
    for (let i = 0; i < 1_000; i++)
      expect(() => attempt(createBudget("open"))).toThrow("too long");
    expect(performance.now() - start).toBeLessThan(LIMIT * 2);
    expect(() => attempt(createBudget("open"))).toThrow("the other functions");
    // Those that see a password don't notice what the others did.
    expect(() => attempt(createBudget("secret"))).toThrow(/too long$/);
  });
});
