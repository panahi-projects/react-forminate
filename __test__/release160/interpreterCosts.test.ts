import { getHeapStatistics } from "node:v8";
import { describe, expect, it } from "vitest";
import { isMethod } from "@/storedFunctions/library";
import { compiled } from "./evaluate";

// Each operation on its own, over and over until the steps are used up, with
// all results kept. One that costs too little shows here as time or memory.
const MAX_MS = 1_000;
const MAX_MB = 150;

const LONG = "a".repeat(100_000);
const value = {
  s: LONG,
  almost: `${LONG.slice(1)}b`,
  wide: "\u1234".repeat(100_000),
  accents: `a${"\u0316\u0301".repeat(10_000)}`,
  brackets: "(".repeat(90_000),
  tag: `en-x${"-abcdefgh".repeat(9_000)}`,
  numbers: Array.from({ length: 10_000 }, (_, i) => i % 7),
  texts: Array.from({ length: 1_000 }, () => LONG),
  keys: Object.fromEntries(
    Array.from({ length: 9_000 }, (_, i) => [`k${i}`, i])
  ),
};

const heap = () => getHeapStatistics().used_heap_size / 1e6;

/** How long the operation keeps the browser busy, and how much it fills. */
const measure = (operation: string) => {
  let rounds = 0;
  const before = heap();
  let most = before;
  const v = new Proxy(value, {
    has: (target, key) => {
      // The function reads this in each round.
      if (key === "round" && rounds++ % 64 === 0) most = Math.max(most, heap());
      return key in target;
    },
  });
  // Without "v.", which would cost each time.
  const names = Object.keys(value).join(", ");
  const statement = /[;}]$/.test(operation)
    ? operation
    : `all.push(${operation});`;
  const func = compiled(
    `(v) => { const { ${names} } = v; const f = () => s; const all = []; for (let i = 0; ; i++) { v.round; ${statement} } }`
  );
  const start = performance.now();
  try {
    func([v]);
  } catch {
    // That it stops is what counts. interpreterLoad.test.ts looks at why.
  }
  return { ms: performance.now() - start, mb: Math.max(most, heap()) - before };
};

const tooMuch = async (operations: string[]) => {
  const found: string[] = [];
  for (const operation of operations) {
    // In a task of its own, or the steps of the page would run out.
    await new Promise((resolve) => setTimeout(resolve));
    const { ms, mb } = measure(operation);
    if (ms > MAX_MS || mb > MAX_MB)
      found.push(`${operation}: ${ms.toFixed()} ms, ${mb.toFixed()} MB`);
  }
  return found;
};

const methodsOf = (proto: object) =>
  Object.getOwnPropertyNames(proto).filter(isMethod);

const combine = (values: string[], name: string, args: string[]) =>
  values.flatMap((value) => args.map((args) => `${value}.${name}(${args})`));

const LOCALE_OPTIONS =
  "{ dateStyle: 'full', timeZone: 'Asia/Tehran', style: 'currency', currency: 'IRR' }";

describe("each operation costs what it takes", () => {
  it.each(methodsOf(String.prototype))("text.%s", async (name) => {
    const operations = combine(["s", "wide", "accents", "'\\u1234'"], name, [
      "",
      "5",
      "99999",
      "99999, s",
      "almost",
      "almost.slice(50000)",
      "'a', s",
      "/a/g, '$&$&'",
      "/(a)|b/g, f",
      "/b/",
      "tag",
      `'b', 'de', ${LOCALE_OPTIONS}`,
    ]);
    expect(await tooMuch(operations)).toEqual([]);
  });

  it.each(methodsOf(Array.prototype))("list.%s", async (name) => {
    const operations = combine(["[...numbers]", "numbers", "texts"], name, [
      "",
      "f",
      "almost",
      "0, 1",
      "0, 0, ...numbers",
      "...numbers",
      "(a, b) => b - a",
      "9",
    ]);
    expect(await tooMuch(operations)).toEqual([]);
  });

  it.each(methodsOf(Number.prototype))("number.%s", async (name) => {
    const operations = combine(["1.7e308", "i"], name, [
      "",
      "3",
      "100",
      "tag",
      `['fa', 'de'], ${LOCALE_OPTIONS}`,
    ]);
    expect(await tooMuch(operations)).toEqual([]);
  });

  it.each(methodsOf(Date.prototype))("date.%s", async (name) => {
    const operations = combine(["new Date(i)"], name, [
      "",
      "1e9, 1e9",
      "s",
      "tag",
      `'fa-IR', ${LOCALE_OPTIONS}`,
    ]);
    expect(await tooMuch(operations)).toEqual([]);
  });

  it.each([
    ["pattern", ["/a*b/.test(s)", "/(a)*/.exec(s)", "/[^b]+$/i.test(wide)"]],
    [
      "destructuring",
      [
        "const [a] = s;",
        "const [, , a = 1] = wide;",
        "const [...a] = s;",
        "const [a, ...rest] = numbers; all.push(rest);",
        "const { a, ...rest } = keys; all.push(rest);",
        "const { length } = s;",
        "(([a]) => a)(s)",
      ],
    ],
    [
      "spread",
      [
        "[...s]",
        "[...numbers]",
        "({ ...keys })",
        "({ ...s })",
        "f(...numbers)",
        "((...all) => all)(...numbers)",
      ],
    ],
    [
      "operators",
      [
        "s + i",
        "s + s",
        "wide.slice(9) + i",
        "s === almost",
        "s == almost",
        "s < almost",
        "s != 1",
        "+s",
        "s * 2",
        "typeof s",
        "s in keys",
        "keys[s]",
        "numbers + ''",
        "(s.slice(9) + i)[5]",
        "'\\u1234'.repeat(99999)[5]",
        "[s.slice(9).padEnd(99999)].flat()[0][5]",
        "({ [s]: 1 })",
        "i ? s : wide",
      ],
    ],
    [
      "templates",
      ["`${s}`", "`${s}${i}`", "`${numbers}`", "`${wide.slice(9)}${i}`"],
    ],
    [
      "statements",
      [
        "for (const c of s) {}",
        "for (const c of s) break;",
        "for (const n of numbers) {}",
        "switch (s) { case almost: break; case wide: break; }",
        "let t = s; t += i; all.push(t);",
      ],
    ],
    [
      "globals",
      [
        "Object.keys(keys)",
        "Object.values(keys)",
        "Object.entries(keys)",
        "Object.fromEntries(Object.entries(keys))",
        "Object.assign({}, keys)",
        "Array.from(s)",
        "Array.from({ length: 10000 })",
        "Array.from({ length: 10000 }, f)",
        "Array.isArray(s)",
        "String(numbers)",
        "String(s)",
        "Number(s)",
        "Boolean(s)",
        "parseInt(s, 36)",
        "parseFloat(s)",
        "isNaN(s)",
        "Math.max(...numbers)",
        "Math.hypot(...numbers)",
        "new Date(brackets)",
        "Date.parse(brackets)",
        "Date.UTC(1, 2)",
      ],
    ],
  ])("%s", async (_, operations) => {
    expect(await tooMuch(operations)).toEqual([]);
  });
});
