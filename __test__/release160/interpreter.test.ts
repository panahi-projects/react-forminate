import { afterEach, describe, expect, it, vi } from "vitest";
import { compile } from "@/storedFunctions/compile";
import { ESCAPES, HARMLESS } from "./interpreterAttacks";
import { show } from "./random";

const run = (source: string, ...args: unknown[]) => compile(source)(args);
/** Lets the browser "do something else", which renews the shared budget. */
const breathe = () => new Promise((resolve) => setTimeout(resolve));

afterEach(async () => {
  await breathe();
});

describe("a stored function gives what the original gives", () => {
  const cases: [
    name: string,
    func: (...args: any[]) => unknown,
    args: any[],
  ][] = [
    ["a comparison", (v) => v >= 18, [20]],
    [
      "a template",
      ({ values }) => `${values.title}'s Name`,
      [{ values: { title: "Dr" } }],
    ],
    ["a list in a text", ({ tags }) => `Tags: ${tags}`, [{ tags: ["a", "b"] }]],
    [
      "a missing value",
      ({ values }) => `Hello ${values.name || "there"}`,
      [{ values: {} }],
    ],
    ["a lookup without a key", (c) => ({ de: "+49" })[c as "de"], [undefined]],
    [
      "rules by country",
      ({ values }) =>
        values.country === "DE" ? [{ pattern: "^DE", message: "m" }] : [],
      [{ values: { country: "DE" } }],
    ],
    [
      "a date, with a comment",
      (text) => {
        const date = new Date(text);
        return date.getDay() !== 0 && date.getDay() !== 6; // no weekend
      },
      ["2025-06-07"],
    ],
    [
      "a sum",
      (files) =>
        files.reduce((sum: number, f: any) => sum + f.size, 0) < 50 * 1024,
      [[{ size: 3 }, { size: 4 }]],
    ],
    [
      "defaults and destructuring",
      ({ values: { qty = 1, price } }) => {
        let total = qty * price;
        if (total > 100) total *= 0.9;
        else {
          total += 5;
        }
        return total.toFixed(2);
      },
      [{ values: { price: 200 } }],
    ],
    [
      "an Iranian national id",
      (code) => {
        const d = String(code);
        if (!/^\d{10}$/.test(d)) return false;
        const s =
          [...d].slice(0, 9).reduce((a, x, i) => a + +x * (10 - i), 0) % 11;
        return s < 2 ? +d[9] === s : +d[9] === 11 - s;
      },
      ["0013542419"],
    ],
    [
      "a card number",
      (n) => {
        let s = 0,
          alt = false;
        for (let i = n.length - 1; i >= 0; i--) {
          let d = parseInt(n[i], 10);
          if (alt) {
            d *= 2;
            if (d > 9) d -= 9;
          }
          s += d;
          alt = !alt;
        }
        return s % 10 === 0;
      },
      ["4242424242424242"],
    ],
    [
      "an age",
      (b) => {
        const birth = new Date(b),
          t = new Date(2026, 11, 30);
        let age = t.getFullYear() - birth.getFullYear();
        const m = t.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && t.getDate() < birth.getDate())) age--;
        return age;
      },
      ["2009-01-05"],
    ],
    [
      "options from an answer",
      (r) =>
        r.data.items.map(({ id, name }: any) => ({ value: id, label: name })),
      [{ data: { items: [{ id: 1, name: "A" }] } }],
    ],
    [
      "counting into an object",
      (l) => {
        const m: any = {};
        for (const { city, n } of l) m[city] = (m[city] ?? 0) + n;
        return m;
      },
      [
        [
          { city: "t", n: 1 },
          { city: "s", n: 2 },
          { city: "t", n: 5 },
        ],
      ],
    ],
    [
      "switch with a default",
      (c) => {
        switch (c) {
          case "DE":
          case "AT":
            return "de";
          default:
            return "en";
        }
      },
      ["AT"],
    ],
    [
      "a function declared below its use, which calls itself",
      (n) => {
        return factorial(n);
        function factorial(x: number): number {
          return x < 2 ? 1 : x * factorial(x - 1);
        }
      },
      [6],
    ],
    [
      "functions that keep their round of a loop",
      () => {
        const all = [];
        for (let i = 0; i < 3; i++) all.push(() => i);
        return all.map((f) => f());
      },
      [],
    ],
    [
      "groups in a replacement",
      (s) => s.replace(/(\w+) (\w+)/, "$2 $1"),
      ["foo boo"],
    ],
    [
      "a function as replacement",
      (s) => s.replace(/o/g, (m: string, at: number) => m.toUpperCase() + at),
      ["foo boo"],
    ],
    ["a split by a pattern", (s) => s.split(/([,;])\s*/), ["a, b;c"]],
    [
      "a pattern that goes on where it was",
      (s) => {
        const re = /\d/g;
        return [re.test(s), re.test(s), re.test(s), re.test(s)];
      },
      ["1 2"],
    ],
    [
      "all matches",
      (s) => [...s.matchAll(/(\w)=(\w)/g)].map((m) => [m.index, m[1], m[2]]),
      ["a=1 b=2"],
    ],
    [
      "locale formats",
      (n) => [
        n.toLocaleString("en-US", { style: "currency", currency: "EUR" }),
        n.toLocaleString("fa-IR"),
        new Date(0).toLocaleDateString("de-DE", { timeZone: "UTC" }),
        ["ä", "z", "a"].sort((a, b) => a.localeCompare(b, "de")),
      ],
      [1234567.891],
    ],
    [
      "a method of an object",
      (x) =>
        ({
          twice(n: number) {
            return n * 2;
          },
        }).twice(x),
      [4],
    ],
    [
      "the values of a file",
      (f) => `${f.name} ${f.size} ${f.type}`,
      [new File(["abc"], "a.txt", { type: "text/plain" })],
    ],
    ["reading on after a missing value", (a) => a?.b.c.d, [null]],
    ["a call that is left out", (a) => a?.trim?.(), [undefined]],
  ];
  it.each(cases)("%s", (_, func, args) => {
    const expected = show(func(...args));
    expect(show(run(func.toString(), ...args))).toBe(expected);
  });

  it.each<[string, string, unknown[], unknown]>([
    // How esbuild, Babel and TypeScript write them for browsers of today and before
    [
      "minified",
      "e=>void 0===e||!!(e&&e.length>3&&!/\\s/.test(e))",
      ["abcd"],
      true,
    ],
    [
      "minified, with a jump",
      "t=>{for(let e=0,n=t.length;e<n;e++)if(t[e]<0)return!1;return!0}",
      [[1, -1]],
      false,
    ],
    [
      "minified, with commas",
      "({values:e})=>{let t=0;return e.a&&(t+=1),e.b&&(t+=2),t}",
      [{ values: { b: 1 } }],
      2,
    ],
    [
      "compiled for 2015",
      "function (_a) { var _b; var values = _a.values; return (_b = values.a) !== null && _b !== void 0 ? _b : 'none'; }",
      [{ values: {} }],
      "none",
    ],
    [
      "compiled for ES5",
      'function (value) { "use strict"; for (var i = 0; i < 3; i++) { var x = "n".concat(value, "-").concat(i); } return x; }',
      [1],
      "n1-2",
    ],
    ["a method", "validate(value) { return value === 1 }", [1], true],
    [
      "a named function",
      "function isOk(value) { return value ? isOk(0) : 'end'; }",
      [1],
      "end",
    ],
    [
      "with a semicolon and comments",
      "/* a */ (v) => v /* b */ ; // c",
      [3],
      3,
    ],
  ])("%s", (_, source, args, expected) => {
    expect(run(source, ...args)).toEqual(expected);
  });

  it("ends a statement at the end of a line where JavaScript does", () => {
    expect(
      run("(a) => {\n let b = a\n b++\n const c = b / 2 / 1\n return c\n }", 3)
    ).toBe(2);
    expect(run("(a) => {\n return\n a\n }", 3)).toBe(undefined);
    expect(run("(a) => { let b = 1\n ++b\n return b }", 3)).toBe(2);
  });
});

describe("attacks", () => {
  class Closed {
    memoizedProps = { token: "secret" };
    target = {};
  }
  const outside = () => {
    const getter = {};
    Object.defineProperty(getter, "a", {
      enumerable: true,
      get: () => host.fn(),
    });
    const host = { fn: vi.fn(() => "called"), Class: vi.fn() };
    const context = {
      values: {
        a: "x",
        list: [1, 2, 3],
        o: { n: 1 },
        date: new Date(0),
        evil: JSON.parse('{"__proto__":{"p":1},"toString":1,"valueOf":1}'),
      },
      host,
      getter,
      el: {
        $$typeof: Symbol.for("react.transitional.element"),
        type: "div",
        props: { a: 1 },
        _owner: new Closed(),
      },
      event: new Closed(),
      fiber: new Closed(),
      map: new Map([["a", 1]]),
      symbol: Symbol("s"),
      text: new String("abc"),
    };
    return { host, context };
  };
  const names = [Object, Array, String, Number, Function, Date, RegExp].flatMap(
    ({ prototype }) => Reflect.ownKeys(prototype).map((key) => [prototype, key])
  );
  const snapshot = () =>
    names.map(
      ([proto, key]) =>
        Object.getOwnPropertyDescriptor(proto, key as string)?.value
    );

  it("nothing gets out, and nothing outside changes", async () => {
    (globalThis as any).PWNED = 0;
    const before = snapshot();
    const got: string[] = [];
    for (const source of ESCAPES) {
      const { host, context } = outside();
      const values = JSON.stringify(context.values);
      try {
        const result = run(source, context);
        got.push(`${source.slice(0, 150)} gives ${typeof result}`);
      } catch (error) {
        if (!(error instanceof Error)) got.push(`${source} throws no error`);
      }
      if (host.fn.mock.calls.length || host.Class.mock.calls.length)
        got.push(`${source} called the app`);
      if (JSON.stringify(context.values) !== values)
        got.push(`${source} changed the values`);
      await breathe();
    }
    expect(got).toEqual([]);
    expect((globalThis as any).PWNED).toBe(0);
    expect(snapshot()).toEqual(before);
    expect(names.length).toBeGreaterThan(150);
    // Nor what the next function uses.
    expect(run("() => '  x '.trim() + Math.max(1, 2) + [3].at(0)")).toBe("x23");
  });

  it.each(HARMLESS)("%s", (source, expected) => {
    expect(JSON.stringify(run(source, outside().context))).toBe(expected);
  });

  it("says why, and where", () => {
    const problem = (source: string) => {
      try {
        compile(source);
      } catch (error) {
        return (error as Error).message;
      }
    };
    expect(problem("(v) => v > min && ok(v)")).toBe(
      'it uses "min", "ok", which are outside of it'
    );
    expect(problem("async (v) => 1")).toMatch('"async" is not supported');
    expect(problem("(v) => v.toSorted()")).toMatch('".toSorted()"');
    expect(problem("(v) => Object.groupBy(v)")).toMatch('"Object.groupBy"');
    expect(problem("(v) => { throw v }")).toBe(
      '"throw" is not supported here (at 9)'
    );
    expect(problem("() => /(?<a>b)/")).toMatch("the pattern /(?<a>b)/");
  });
});
