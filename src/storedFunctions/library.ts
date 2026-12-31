import {
  charge,
  chargeText,
  checkItems,
  checkPart,
  fail,
  isOwn,
  MAX_ITEMS,
  newText,
  own,
  ownList,
  show,
} from "./limits";
import type { Match } from "./pattern";
import {
  Builtin,
  callValue,
  getValue,
  hasOwn,
  isCallable,
  isDate,
  isPlain,
  joinList,
  keysOf,
  listFrom,
  PatternValue,
  Plain,
  setKey,
  toKey,
  toNumber,
  toPrimitive,
  toText,
} from "./values";

// The methods and globals that stored functions can use. A method is looked up
// here by name and never on the value, so nothing else can be reached.

type Method = (value: any, args: unknown[]) => unknown;
type Methods = Map<string, Method>;
type Kind = "text" | "list" | "number" | "boolean" | "date" | "pattern";

const kindOf = (value: unknown): Kind | undefined => {
  if (Array.isArray(value)) return "list";
  if (isDate(value)) return "date";
  if (value instanceof PatternValue) return "pattern";
  const type = typeof value;
  if (type === "string") return "text";
  return type === "number" || type === "boolean" ? type : undefined;
};

/** How arguments are converted: "n" to a number, "t" to text. */
type Params = string;

const convert = (args: unknown[], params: Params): any[] =>
  args
    .slice(0, params.length)
    .map((arg, i) =>
      arg === undefined ? arg : params[i] === "n" ? toNumber(arg) : toText(arg)
    );

// Building the formatter of a language takes that long, each time.
const LOCALE_COST = 100;

/** The name of a language. Reading a long one takes the browser very long. */
const localeFrom = (value: unknown) => {
  charge(LOCALE_COST);
  if (value === undefined) return value;
  const name = toText(value);
  return name.length > 100
    ? fail("the name of the language is too long")
    : name;
};

/** `[locales, options]`, of which only plain values get through. */
const localeArgs = ([locales, options]: unknown[]): any[] => {
  charge(LOCALE_COST);
  const plain: Plain = {};
  if (options !== undefined)
    for (const key of keysOf(options))
      setKey(plain, key, toPrimitive(getValue(options, key)));
  const names = (Array.isArray(locales) ? locales : [locales]).map(localeFrom);
  return [Array.isArray(locales) ? names : names[0], plain];
};

const patternFrom = (value: unknown) =>
  value instanceof PatternValue
    ? value.pattern
    : fail("it needs a pattern such as /a/ here");

/** The groups of a match as `match` and `exec` give them back. */
const groupsOf = ({ groups, index }: Match, input: string) =>
  ownList(Object.assign([...groups], { index, input }));

/** What `$1`, `$&` and the like stand for in the text of a replacement. */
const expand = (
  template: string,
  { groups, index, end }: Match,
  text: string
) => {
  let all = "";
  let at = 0;
  for (const found of template.matchAll(/\$(?:([$&`'])|(\d\d?))/g)) {
    charge(1);
    const [whole, sign, digits] = found;
    let length = whole.length;
    let part: string | undefined;
    if (sign === "$") part = "$";
    else if (sign === "&") part = groups[0];
    else if (sign === "`") part = text.slice(0, index);
    else if (sign) part = text.slice(end);
    else {
      // "$12" is group 12, or group 1 and a "2".
      const count = groups.length - 1;
      const isTwo = digits.length === 2 && +digits > 0 && +digits <= count;
      const group = isTwo ? +digits : +digits[0];
      if (!isTwo) length = 2;
      if (group > 0 && group <= count) part = groups[group] ?? "";
      else part = whole.slice(0, length);
    }
    all += template.slice(at, found.index) + part;
    checkPart(all);
    at = found.index + length;
  }
  return newText(all + template.slice(at));
};

const replace = (text: string, find: unknown, by: unknown, isAll: boolean) => {
  let matches: Match[];
  if (find instanceof PatternValue) {
    const { pattern } = find;
    if (isAll && !pattern.isGlobal)
      fail('"replaceAll" needs a pattern with the flag "g"');
    const first = pattern.isGlobal ? undefined : pattern.find(text);
    matches = pattern.isGlobal ? pattern.all(text) : first ? [first] : [];
  } else {
    const part = toText(find);
    matches = [];
    charge(searchCost(text, part));
    let index = text.indexOf(part);
    while (index >= 0) {
      charge(1 + searchCost(text, part));
      matches.push({ index, end: index + part.length, groups: [part] });
      const next = index + (part.length || 1);
      if (!isAll || next > text.length) break;
      index = text.indexOf(part, next);
    }
  }
  const template = isCallable(by) ? undefined : toText(by);
  let all = "";
  let at = 0;
  for (const match of matches) {
    charge(1);
    const { groups, index, end } = match;
    all += text.slice(at, index);
    all +=
      template === undefined
        ? toText(callValue(by, [...groups, index, text]))
        : expand(template, match, text);
    checkPart(all);
    at = end;
  }
  return newText(all + text.slice(at));
};

const split = (text: string, separator: unknown, limit: unknown) => {
  charge(text.length >> 4);
  const max = limit === undefined ? Infinity : toNumber(limit) >>> 0;
  if (!(separator instanceof PatternValue)) {
    if (separator === undefined) return [text];
    const part = toText(separator);
    charge(searchCost(text, part));
    return text.split(part, Math.min(max, MAX_ITEMS + 1));
  }
  const { pattern } = separator;
  if (!text) return pattern.find(text) ? [] : [text];
  const parts: unknown[] = [];
  let at = 0;
  let from = 0;
  while (from < text.length) {
    const match = pattern.find(text, from);
    if (!match || match.index >= text.length) break;
    if (match.end === at) {
      from = match.index + 1;
      continue;
    }
    parts.push(text.slice(at, match.index), ...match.groups.slice(1));
    checkItems(parts.length);
    from = at = match.end;
  }
  return [...parts, text.slice(at)].slice(0, max);
};

/** Looking for a long text in a long one can take their product. */
const searchCost = (text: string, part: string) =>
  (text.length >> 8) + ((text.length * part.length) >> 14);

const textMethods = (): Methods => {
  const methods: Methods = new Map();
  const add = (
    names: string,
    params: Params,
    cost: (text: string, args: any[]) => number
  ) => {
    for (const name of names.split(" "))
      methods.set(name, (text: string, args) => {
        const given = convert(args, params);
        charge(cost(text, given));
        const result = (String.prototype as any)[name].apply(text, given);
        // The others give a part of the text, which takes no new memory.
        return /Case|normalize/.test(name) ? newText(result) : result;
      });
  };
  add("at charAt charCodeAt codePointAt", "n", () => 1);
  add("slice substring substr", "nn", () => 1);
  add("startsWith endsWith", "tn", (_, [part = ""]) => 1 + (part.length >> 6));
  add("includes indexOf", "tn", (text, [part = ""]) => searchCost(text, part));
  // The browser has no fast way for this one.
  add(
    "lastIndexOf",
    "tn",
    (text, [part = ""]) => 1 + ((text.length * (part.length + 8)) >> 9)
  );
  add("trim trimStart trimEnd", "", (text) => text.length >> 8);
  // Far more work for letters outside of English.
  add("toLowerCase toUpperCase", "", (text) => 1 + (text.length >> 4));
  for (const name of ["toLocaleLowerCase", "toLocaleUpperCase"] as const)
    methods.set(name, (text: string, [locale]) => {
      charge(text.length >> 4);
      return newText(text[name](localeFrom(locale)));
    });
  // Sorting the accents of a letter takes the square of their number.
  add(
    "normalize",
    "t",
    ({ length }) => (length >> 2) + (length * length) / 4096
  );
  for (const name of ["padStart", "padEnd"] as const)
    methods.set(name, (text: string, args) => {
      const [length, by] = convert(args, "nt");
      if (length > text.length) chargeText(length);
      return text[name](length, by);
    });
  methods.set("repeat", (text: string, [times]) => {
    const count = Math.trunc(toNumber(times)) || 0;
    if (count < 0) fail('"repeat" needs a count');
    chargeText(text.length * count);
    // Of an empty one the browser makes nothing, but as often as asked for.
    return text && text.repeat(count);
  });
  methods.set("localeCompare", (text: string, [other, ...rest]) => {
    const given = toText(other);
    charge((text.length + given.length) * 2);
    // Without a language the browser keeps the formatter.
    return rest[0] === undefined && rest[1] === undefined
      ? text.localeCompare(given)
      : text.localeCompare(given, ...localeArgs(rest));
  });
  methods.set("concat", (text: string, args) =>
    newText(
      args.reduce((all: string, arg) => checkPart(all + toText(arg)), text)
    )
  );
  methods.set("split", (text: string, [by, limit]) =>
    ownList(split(text, by, limit))
  );
  methods.set("replace", (text: string, [find, by]) =>
    replace(text, find, by, false)
  );
  methods.set("replaceAll", (text: string, [find, by]) =>
    replace(text, find, by, true)
  );
  methods.set(
    "search",
    (text: string, [by]) => patternFrom(by).find(text)?.index ?? -1
  );
  methods.set("match", (text: string, [by]) => {
    const pattern = patternFrom(by);
    if (!pattern.isGlobal) {
      const match = pattern.find(text);
      return match ? groupsOf(match, text) : null;
    }
    const all = pattern.all(text).map(({ groups }) => groups[0]);
    return all.length ? ownList(all) : null;
  });
  methods.set("matchAll", (text: string, [by]) => {
    const pattern = patternFrom(by);
    if (!pattern.isGlobal) fail('"matchAll" needs a pattern with the flag "g"');
    return ownList(pattern.all(text).map((match) => groupsOf(match, text)));
  });
  return methods;
};

const flatten = (
  list: unknown[],
  depth: number,
  into: unknown[],
  level = 0
) => {
  if (level > 50) fail("a list is nested too deeply");
  for (let i = 0; i < list.length; i++) {
    charge(1);
    const item = list[i];
    if (Array.isArray(item) && depth > 0)
      flatten(item, depth - 1, into, level + 1);
    else into.push(item);
    checkItems(into.length);
  }
  return into;
};

/** Comparing a long text with every item costs more than looking at numbers. */
const compareCost = (list: unknown[], value: unknown) => {
  charge(list.length >> 5);
  if (typeof value !== "string" || value.length < 100) return;
  for (const item of list)
    if (typeof item === "string" && item.length === value.length)
      charge(value.length >> 8);
};

const sort = (list: unknown[], compare: unknown) => {
  if (compare !== undefined) {
    if (!isCallable(compare))
      fail("it can't sort by something that is no function");
    return list.sort((a, b) => toNumber(callValue(compare, [a, b])));
  }
  const sorted = list
    .filter((item) => item !== undefined)
    .map((item): [string, unknown] => {
      const text = toText(item);
      // Each text is compared several times.
      charge(1 + (text.length >> 4));
      return [text, item];
    })
    .sort(([a], [b]) => (a < b ? -1 : Number(a > b)));
  for (let i = 0; i < list.length; i++) list[i] = sorted[i]?.[1];
  return list;
};

const listMethods = (): Methods => {
  const methods: Methods = new Map();
  const proto = Array.prototype as any;
  for (const name of [
    "map",
    "filter",
    "find",
    "findIndex",
    "findLast",
    "findLastIndex",
    "some",
    "every",
    "forEach",
    "reduce",
    "reduceRight",
  ])
    methods.set(name, (list: unknown[], [func, ...rest]) => {
      if (!isCallable(func)) fail(`"${name}" needs a function`);
      const isReduce = name.startsWith("reduce");
      const result = proto[name].call(
        list,
        // An item, its index and the list, after the result so far of "reduce".
        (...args: unknown[]) => callValue(func, args),
        ...(isReduce ? rest.slice(0, 1) : [])
      );
      return name === "map" || name === "filter" ? ownList(result) : result;
    });
  methods.set("flatMap", (list: unknown[], [func]) => {
    const all: unknown[] = [];
    for (let i = 0; i < list.length; i++)
      flatten([callValue(func, [list[i], i, list])], 1, all);
    return ownList(all);
  });
  methods.set("flat", (list: unknown[], [depth]) =>
    ownList(flatten(list, depth === undefined ? 1 : toNumber(depth), []))
  );
  methods.set("join", (list: unknown[], [separator]) =>
    joinList(list, separator === undefined ? "," : toText(separator))
  );
  methods.set("concat", (list: unknown[], others) => {
    const all: unknown[] = [];
    for (const part of [list, ...others]) flatten([part], 1, all);
    return ownList(all);
  });
  methods.set("slice", (list: unknown[], args) =>
    ownList(proto.slice.apply(list, convert(args, "nn")))
  );
  methods.set("at", (list: unknown[], [index]) => {
    const at = Math.trunc(toNumber(index)) || 0;
    return list[at < 0 ? list.length + at : at];
  });
  for (const name of ["includes", "indexOf", "lastIndexOf"])
    methods.set(name, (list: unknown[], [value, ...from]) => {
      compareCost(list, value);
      return proto[name].call(list, value, ...convert(from, "n"));
    });

  const change = (
    names: string,
    run: (list: unknown[], args: unknown[], name: string) => unknown,
    cost: (list: unknown[]) => number
  ) => {
    for (const name of names.split(" "))
      methods.set(name, (list: unknown[], args) => {
        if (!isOwn(list))
          fail(
            `"${name}" would change a list of the form. Copy it first: [...list]`
          );
        charge(cost(list));
        return run(list, args, name);
      });
  };
  change(
    "pop shift reverse",
    (list, _args, name) => proto[name].call(list),
    (list) => list.length >> 5
  );
  change(
    "push unshift",
    (list, items, name) => {
      checkItems(list.length + items.length);
      return proto[name].apply(list, items);
    },
    () => 1
  );
  change(
    "splice",
    (list, args) => {
      const items = args.slice(2);
      checkItems(list.length + items.length);
      return ownList(
        proto.splice.apply(list, [...convert(args.slice(0, 2), "nn"), ...items])
      );
    },
    (list) => list.length >> 5
  );
  change(
    "sort",
    (list, [compare]) => sort(list, compare),
    (list) => list.length >> 5
  );
  return methods;
};

const numberMethods = (): Methods => {
  const methods: Methods = new Map();
  for (const name of ["toFixed", "toPrecision", "toString"])
    methods.set(name, (value: number, args) => {
      charge(4);
      return (Number.prototype as any)[name].apply(value, convert(args, "n"));
    });
  methods.set("toLocaleString", (value: number, args) =>
    value.toLocaleString(...localeArgs(args))
  );
  return methods;
};

const dateMethods = (): Methods => {
  const methods: Methods = new Map();
  const proto = Date.prototype as any;
  const parts =
    "FullYear Month Date Day Hours Minutes Seconds Milliseconds".split(" ");
  const names = [
    "getTime",
    "setTime",
    "getTimezoneOffset",
    "valueOf",
    "toString",
    "toDateString",
    "toTimeString",
    "toISOString",
    "toJSON",
    ...parts.flatMap((part) =>
      ["get", "getUTC", "set", "setUTC"].map((start) => start + part)
    ),
  ];
  // There is no setDay.
  for (const name of names)
    if (hasOwn(proto, name))
      methods.set(name, (date: Date, args) => {
        if (name.startsWith("set") && !isOwn(date))
          fail(
            `"${name}" would change a date of the form. Copy it first: new Date(date)`
          );
        return proto[name].apply(date, convert(args, "nnnn"));
      });
  for (const name of [
    "toLocaleString",
    "toLocaleDateString",
    "toLocaleTimeString",
  ])
    methods.set(name, (date: Date, args) =>
      proto[name].apply(date, localeArgs(args))
    );
  return methods;
};

const patternMethods = (): Methods => {
  const exec = (value: PatternValue, given: unknown) => {
    const text = toText(given);
    const { pattern } = value;
    const match = pattern.find(text, pattern.isGlobal ? value.lastIndex : 0);
    if (pattern.isGlobal) value.lastIndex = match?.end ?? 0;
    return match && groupsOf(match, text);
  };
  return new Map<string, Method>([
    ["test", (value, [text]) => !!exec(value, text)],
    ["exec", (value, [text]) => exec(value, text) ?? null],
  ]);
};

const createMethods = (): Record<Kind, Methods> => ({
  text: textMethods(),
  list: listMethods(),
  number: numberMethods(),
  boolean: new Map(),
  date: dateMethods(),
  pattern: patternMethods(),
});

/** Wraps functions of JavaScript that take plain values and give one back. */
const wrap = (source: any, names: string[], params: Params) =>
  names.map((name): [string, unknown] => [
    name,
    typeof source[name] === "function"
      ? new Builtin({}, (args) => {
          // As many as there are, all converted the same way.
          const all = args.map(
            (arg, i) => convert([arg], params[i] ?? params[0])[0]
          );
          return source[name](...all);
        })
      : source[name],
  ]);

/** A function without a conversion of what it gets. */
const plain = (call: (...args: unknown[]) => unknown) =>
  new Builtin({}, (args) => call(...args));

const itemsFrom = (from: unknown): unknown[] => {
  if (typeof from === "string" || Array.isArray(from)) {
    checkItems(from.length);
    charge(from.length >> 4);
    return [...from];
  }
  // { length: 5 }
  const length = Math.max(
    Math.trunc(toNumber(getValue(from, "length"))) || 0,
    0
  );
  checkItems(length);
  charge(length >> 2);
  return Array.from({ length }, (_, i) => getValue(from, i));
};

export const newDate = (args: unknown[]): Date => {
  charge(1);
  if (args.length > 1)
    return own(new Date(...(convert(args, "nnnnnnn") as [number, number])));
  const [value] = args;
  return own(
    args.length ? new Date(toPrimitive(value) as string | number) : new Date()
  );
};

const createGlobals = (): Map<string, unknown> => {
  const members = (...lists: [string, unknown][][]) =>
    Object.fromEntries(lists.flat());
  const parse = wrap(globalThis, ["parseInt", "parseFloat"], "tn");
  const checks = ["isInteger", "isFinite", "isNaN", "isSafeInteger"].map(
    (name): [string, unknown] => [
      name,
      plain((value) => (Number as any)[name](value)),
    ]
  );
  return new Map<string, unknown>([
    ["undefined", undefined],
    ["NaN", NaN],
    ["Infinity", Infinity],
    [
      "Math",
      new Builtin(members(wrap(Math, Object.getOwnPropertyNames(Math), "n"))),
    ],
    [
      "Number",
      new Builtin(
        members(
          checks,
          parse,
          wrap(
            Number,
            [
              "EPSILON",
              "MAX_SAFE_INTEGER",
              "MIN_SAFE_INTEGER",
              "MAX_VALUE",
              "MIN_VALUE",
              "NaN",
              "NEGATIVE_INFINITY",
              "POSITIVE_INFINITY",
            ],
            ""
          )
        ),
        (args) => (args.length ? toNumber(args[0]) : 0)
      ),
    ],
    ["String", new Builtin({}, (args) => (args.length ? toText(args[0]) : ""))],
    ["Boolean", plain((value) => !!value)],
    [
      "Date",
      new Builtin(
        members(wrap(Date, ["now", "UTC"], "n"), wrap(Date, ["parse"], "t"))
      ),
    ],
    [
      "Array",
      new Builtin({
        isArray: plain(Array.isArray),
        from: plain((from, func) => {
          const items = ownList(itemsFrom(from));
          return func === undefined ? items : invoke(items, "map", [func]);
        }),
      }),
    ],
    [
      "Object",
      new Builtin({
        keys: plain((object) => ownList(keysOf(object))),
        values: plain((object) =>
          ownList(keysOf(object).map((key) => getValue(object, key)))
        ),
        entries: plain((object) =>
          ownList(
            keysOf(object).map((key) => own([key, getValue(object, key)]))
          )
        ),
        fromEntries: plain((entries) => {
          const object = own({});
          for (const entry of listFrom(entries)) {
            charge(1);
            setKey(object, getValue(entry, 0), getValue(entry, 1));
          }
          return object;
        }),
        assign: plain((target, ...sources) => {
          if (!isOwn(target) || !isPlain(target))
            fail(
              "it can't change a value of the form. Copy it first: { ...value }"
            );
          for (const source of sources) copyKeys(target as Plain, source);
          return target;
        }),
      }),
    ],
    ...parse,
    ...wrap(globalThis, ["isNaN", "isFinite"], "n"),
  ]);
};

export const copyKeys = (into: Plain, from: unknown, without?: Set<string>) => {
  if (from == null) return into;
  for (const key of typeof from === "object" ? keysOf(from) : [])
    if (!without?.has(key)) setKey(into, key, getValue(from, key));
  return into;
};

// Made when first needed, so that a bundler can drop all of it from an app
// that has no stored functions.
let library: { methods: Record<Kind, Methods>; globals: Map<string, unknown> };
const getLibrary = () =>
  (library ??= { methods: createMethods(), globals: createGlobals() });

export const globalNamed = (name: string) => {
  const { globals } = getLibrary();
  return globals.has(name) ? { value: globals.get(name) } : undefined;
};

/** Whether a value of any kind has such a method. */
export const isMethod = (name: string) =>
  name === "toString" ||
  Object.values(getLibrary().methods).some((methods) => methods.has(name));

/** object.name(...args) */
export const invoke = (
  object: unknown,
  name: unknown,
  args: unknown[]
): unknown => {
  const key = String(toKey(name));
  charge(1);
  const kind = kindOf(object);
  if (!kind) return callValue(getValue(object, key), args);
  const method = getLibrary().methods[kind].get(key);
  if (method) return method(object, args);
  if (key === "toString") return toText(object);
  return fail(`${show(key)} is not supported for a ${kind}`);
};
