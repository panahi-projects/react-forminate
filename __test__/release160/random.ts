// Random functions and patterns, the same ones for the same seed (mulberry32).
export const random = (seed: number) => {
  const below = (count: number) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % count;
  };
  const pick = <T>(list: T[]): T => list[below(list.length)];
  return { below, pick };
};
type Random = ReturnType<typeof random>;

/** Tells apart what JSON does not: undefined, NaN, -0, dates and gaps. */
export const show = (value: any): string => {
  if (Array.isArray(value)) return `[${Array.from(value, show).join()}]`;
  if (value instanceof Date) return `date ${value.getTime()}`;
  if (value && typeof value === "object")
    return `{${Object.entries(value).map(([k, v]) => `${k}:${show(v)}`)}}`;
  if (typeof value === "string") return JSON.stringify(value);
  return Object.is(value, -0) ? "-0" : String(value);
};

export const VALUES = {
  n: 7,
  m: -2,
  s: "abc a",
  t: "9",
  e: "",
  l: [3, 1, 2],
  w: ["b", "a", "10", "9"],
  b: true,
  z: null,
  o: { a: 1, k: { d: [1, [2, "x"]] } },
  d: new Date(86_400_000),
};

/** The text of a function of `v`, which are the values above, and `x`. */
export const randomFunction = ({ below, pick }: Random): string => {
  type Make = (depth: number) => string;
  const some = (depth: number, plain: string[], deep: (() => string)[]) =>
    depth <= 0 ? pick(plain) : pick(deep)();

  const number: Make = (d) =>
    some(
      d,
      ["1", "0", "2.5", "v.n", "v.m", "-3", "x", "v.l.length", "1e3", "0x1f"],
      [
        () =>
          `(${number(d - 1)} ${pick(["+", "-", "*", "/", "%"])} ${any(d - 1)})`,
        () => `(${number(d - 1)}) ** 2`,
        () =>
          `Math.${pick(["max", "min", "hypot"])}(${number(d - 1)}, ${number(d - 1)})`,
        () =>
          `Math.${pick(["round", "floor", "abs", "sign", "trunc"])}(${any(d - 1)})`,
        () => `(${bool(d - 1)} ? ${number(d - 1)} : ${number(d - 1)})`,
        () => `${list(d - 1)}.reduce((a, b) => a + b, ${number(0)})`,
        () => `Number(${any(d - 1)})`,
        () => `parseInt(${any(d - 1)}, 10)`,
        () => `(- ${any(d - 1)})`,
        () => `(+ ${any(d - 1)})`,
        () => `(${text(d - 1)}).length`,
        () => `((x) => ${number(d - 1)})(${number(0)})`,
        () =>
          `${list(d - 1)}.${pick(["indexOf", "lastIndexOf", "at"])}(${number(0)})`,
        () =>
          `(${text(d - 1)}).${pick(["search(/[a-c]/)", "indexOf('a')", "charCodeAt(0)", "localeCompare('b')"])}`,
        () => `v.d.${pick(["getTime()", "getUTCDay()", "getUTCFullYear()"])}`,
        () => `new Date(2024, ${number(0)}, 1).getMonth()`,
      ]
    );
  const text: Make = (d) =>
    some(
      d,
      ["'ab'", "v.s", "''", "`t${x}`", "v.t", '"a\\u0062\\n"'],
      [
        () => `(${text(d - 1)} + ${any(d - 1)})`,
        () => `\`a\${${any(d - 1)}}-\${${text(d - 1)}}\``,
        () =>
          `(${text(d - 1)}).${pick([
            "trim()",
            "toUpperCase()",
            "slice(1)",
            "slice(-2, 5)",
            "substring(2, 1)",
            "replace('a', 'b')",
            "replace('a', '$&$$$1')",
            "replace(/[a-c]+/g, '<$&>')",
            "replace(/(a)(b)?/g, '$2$1$3$10')",
            "replace(/(a)|b/g, (m, a, i) => `${a}${i}`)",
            'replace(/a/, "$`|$\'")',
            "padStart(4, '0')",
            "padEnd(6)",
            "split('').reverse().join('')",
            "repeat(2)",
            "charAt(1)",
            "at(-1)",
            "replaceAll('a', '$$')",
            "concat(1, null)",
          ])}`,
        () => `(${number(d - 1)}).toFixed(2)`,
        () => `(${number(d - 1)}).toString(2)`,
        () => `(${bool(d - 1)} ? ${text(d - 1)} : ${text(d - 1)})`,
        () => `${list(d - 1)}.join(${pick(["'|'", "", "undefined"])})`,
        () => `String(${any(d - 1)})`,
        () => `typeof ${any(d - 1)}`,
        () => `(v.none?.x.y ?? ${text(d - 1)})`,
        () => `v.none?.trim(${text(d - 1)})`,
        () => `v.d.toISOString()`,
      ]
    );
  const bool: Make = (d) =>
    some(
      d,
      ["true", "v.b", "!v.b", "v.none", "null", "v.e"],
      [
        () => `(${any(d - 1)} ${pick(["<", ">", "<=", ">="])} ${any(d - 1)})`,
        () =>
          `(${any(d - 1)} ${pick(["==", "!=", "===", "!=="])} ${any(d - 1)})`,
        () => `(${any(d - 1)} ${pick(["&&", "||"])} ${any(d - 1)})`,
        () => `!${any(d - 1)}`,
        () =>
          `(${text(d - 1)}).${pick(["includes('a')", "startsWith('a', 1)", "endsWith('b')"])}`,
        () => `/^[a-z]+\\d?$/i.test(${any(d - 1)})`,
        () =>
          `${list(d - 1)}.${pick(["some", "every"])}((x) => ${bool(d - 1)})`,
        () => `${list(d - 1)}.includes(${any(0)})`,
        () => `('n' in v)`,
        () => `(${number(0)} in v.l)`,
        () => `Number.isInteger(${any(d - 1)})`,
        () => `(${bool(d - 1)} ?? ${any(d - 1)})`,
        () => `Array.isArray(${any(d - 1)})`,
      ]
    );
  const list: Make = (d) =>
    some(
      d,
      ["v.l", "v.w", "[1, x, 3]", "[]", "v.o.k.d", "[null, undefined, 'a']"],
      [
        () =>
          `${list(d - 1)}.map((x, i) => ${any(d - 1).replace(/\bx\b/, "i")})`,
        () =>
          `${list(d - 1)}.map(${pick(["Number", "String", "Boolean", "parseInt"])})`,
        () => `${list(d - 1)}.filter((x) => ${any(d - 1)})`,
        () => `[...${list(d - 1)}, ${any(d - 1)}]`,
        () => `[...${text(d - 1)}]`,
        () => `[...${list(d - 1)}].sort((a, b) => a - b)`,
        () => `[...${list(d - 1)}].sort()`,
        () => `[...${list(d - 1)}].reverse()`,
        () => `${list(d - 1)}.slice(${number(0)}, ${number(0)})`,
        () =>
          `Object.values({ a: ${any(d - 1)}, ...{ b: ${any(d - 1)}, a: 1 } })`,
        () =>
          `Object.entries({ ...v.o, ${pick(["a", "'b c'", "[x]"])}: ${any(d - 1)} })`,
        () => `${list(d - 1)}.concat(${list(d - 1)}, ${any(d - 1)})`,
        () =>
          `(${text(d - 1)}).split(${pick(["''", "'a'", "/(b)|c/", "/a*/", "/\\s/, 1"])})`,
        () =>
          `((${text(d - 1)}).match(${pick(["/(a)(x)?/", "/[ab]/g"])}) ?? [])`,
        () =>
          `[...(${text(d - 1)}).matchAll(/a(.)?/g)].map((m) => [m.index, ...m])`,
        () =>
          `${list(d - 1)}.${pick(["flat()", "flat(2)", "flatMap((x) => [x, [x]])"])}`,
        () => `Array.from({ length: 3 }, (_, i) => i * ${any(d - 1)})`,
      ]
    );
  const any: Make = (d) => pick([number, text, bool, list, number, text])(d);

  const body = (d: number) =>
    pick([
      () =>
        `let y = ${any(d)}; for (const e of ${list(d)}) { if (${bool(d)}) continue; y += e; } return y;`,
      () =>
        `const { n: q = 4, zz = ${any(d)}, ["t"]: c, ...o } = v; return { q, zz, c, k: Object.keys(o).length, s: ${text(d)} };`,
      () =>
        `let y = 0; for (let i = 0, j = 9; i < j; i++, j--) { if (i === ${number(0)}) break; y += i * ${any(d)}; } return [y, ${bool(d)}];`,
      () =>
        `const o = {}; ${list(d)}.forEach((e, i) => { o[i % 2 ? 'odd' : 'even'] = e; }); if (${bool(d)}) { return o; } else return ${any(d)};`,
      () =>
        `switch (${any(d)}) { case ${any(0)}: case 1: return 'one'; case ${any(0)}: x++; default: x += 2; case 'z': x += ${number(0)}; break; } return x;`,
      () =>
        `const fs = []; for (${pick(["let", "var"])} i = 0; i < 3; i++) fs.push(() => i + ${number(d)}); return fs.map((f) => f());`,
      () =>
        `var r; if (${bool(d)}) { var r = ${any(d)}; let x = 1; r = [r, x]; } return [r, x];`,
      () =>
        `return down(4) + help(${any(d)}); function down(n) { return n < 1 ? 0 : n + down(n - 1); } function help(a = ${any(d)}, [b] = 'xy') { return a + b; }`,
      () =>
        `const l = [...${list(d)}]; l.push(${any(d)}); const [f, , g = ${any(d)}, ...h] = l; l.splice(1, ${number(0)}, 'n'); return [l.pop(), f, g, h, l.shift(), l];`,
      () =>
        `let i = 0; const o = { a: ${any(d)}, get(k) { return k; } }; while (i < 3) { i += 1; o.a ??= i; o.a &&= ${any(d)}; o['b' + i] = i--; i++; } return [o.a, o.get(2), Object.keys(o)];`,
      () =>
        `const c = new Date(v.d); c.setUTCMonth(${number(0)}); return [c, c - v.d, v.d < c, ${any(d)}];`,
      () =>
        `const r = /a(b)?/g; const out = []; let m; while ((m = r.exec(${text(1)})) && out.length < 5) { out.push([m.index, m[1]]); if (!m[0]) break; if (${bool(d)}) break; } return out;`,
    ])();
  return below(3) ? `(v, x) => { ${body(below(3))} }` : `(v, x) => ${any(3)}`;
};

export const randomPattern = ({ below, pick }: Random): [string, string] => {
  const atom = (depth: number): string =>
    pick([
      () => pick(["a", "b", "c", "1", "-"]),
      () => pick([".", "\\d", "\\w", "\\s", "\\D", "\\."]),
      () => pick(["[ab]", "[^a]", "[a-c1]", "[\\d_]", "[^]", "[]", "[\\]a]"]),
      () => pick(["^", "$", "\\b", "\\B"]),
      ...(depth
        ? [
            () => `(?:${either(depth - 1)})`,
            () => `(${either(depth - 1)})`,
            () => `(${either(depth - 1)})`,
            () => `(?=${either(depth - 1)})`,
            () => `(?!${either(depth - 1)})`,
          ]
        : []),
    ])();
  const repeated = (part: string) =>
    /^(\^|\$|\\b|\\B|\(\?[=!])/i.test(part)
      ? part
      : part +
        pick([
          "",
          "",
          "",
          "*",
          "+",
          "?",
          "{2}",
          "{1,2}",
          "{0,}",
          "{0,0}",
          "*?",
          "+?",
          "??",
          "{1,3}?",
        ]);
  const sequence = (depth: number) =>
    Array.from({ length: 1 + below(3) }, () => repeated(atom(depth))).join("");
  const either = (depth: number): string =>
    Array.from({ length: below(3) ? 1 : 2 }, () => sequence(depth)).join("|");
  const source = either(2);
  // V8 finds \B in the middle of an emoji, against the specification.
  const flags = pick(["", "i", "m", "s", "u", "im"]);
  return [source, source.includes("\\B") ? flags.replace("u", "") : flags];
};

export const randomText = ({ below, pick }: Random) =>
  Array.from({ length: below(10) }, () =>
    pick(["a", "b", "c", "1", " ", "_", "A", "\n", "-", "é", "😀"])
  ).join("");
