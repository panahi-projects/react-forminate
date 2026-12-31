import { copyKeys, globalNamed, invoke, isMethod, newDate } from "./library";
import {
  charge,
  Budget,
  checkItems,
  checkPart,
  fail,
  Hidden,
  isOwn,
  MAX_ITEMS,
  nestedCall,
  newText,
  own,
  ownList,
  show,
  startRun,
} from "./limits";
import { passwordReadIn } from "./passwordReads";
import { Pattern } from "./pattern";
import { Token, tokenize } from "./tokens";
import {
  Builtin,
  callValue,
  Closure,
  getValue,
  hasKey,
  hasOwn,
  isCallable,
  isPlain,
  listFrom,
  PatternValue,
  Result,
  setKey,
  toData,
  toKey,
  toNumber,
  toPrimitive,
  toText,
} from "./values";

// Turns the text of a function into nested JavaScript functions of this file,
// each of which computes one part of it. The text itself never runs.

/** The variables of a block; those around it are its prototype. */
type Scope = Record<string, unknown>;
type Evaluate = (scope: Scope) => unknown;
/** The place that an assignment changes, looked up once. */
type Place = { get: () => unknown; set: (value: unknown) => void };
type Expression = Evaluate & {
  /** Only of something that can be assigned to. */
  place?: (scope: Scope) => Place;
};
/** Puts a value into the variables of a pattern such as `{ a, b: [c] }`. */
type Fill = (scope: Scope, value: unknown) => void;
/** What a statement ends with: nothing, a jump, or the list of a result. */
type Run = (scope: Scope) => undefined | "break" | "continue" | [unknown];

type Kind = "const" | "let" | "var" | "function";
type Reference = {
  name: string;
  start: number;
  isAssigned?: boolean;
  isLocal?: boolean;
  /** Read or called directly, as in `Math.max`. */
  member?: string;
  value?: unknown;
};
type Block = {
  names: Map<string, Kind>;
  references: Reference[];
  /** Function declarations, which can be used above their own place. */
  functions: [name: string, create: Evaluate][];
  isFunction: boolean;
};

/** A variable before its `let` or `const`. */
const UNSET = {};
/** What `a?.b` gives to the rest of its chain. */
const SKIPPED = {};

const MAX_NESTING = 100;

const RESERVED =
  /^(var|let|const|function|class|new|return|if|else|for|while|do|switch|case|default|break|continue|throw|try|catch|finally|typeof|void|delete|in|instanceof|this|super|import|export|yield|await|async|null|true|false|with|debugger|enum)$/;

const compute =
  (run: (a: any, b: any) => unknown) => (a: unknown, b: unknown) =>
    run(toPrimitive(a), toPrimitive(b));

const add = (a: unknown, b: unknown) => {
  // Texts are paid for once, by the new one.
  const part = (value: unknown): any =>
    typeof value === "string" ? value : toPrimitive(value, true);
  const sum = part(a) + part(b);
  return typeof sum === "string" ? newText(sum) : sum;
};

const isSame = (a: unknown, b: unknown) => {
  if (typeof a === "string") charge(a.length >> 8);
  return a === b;
};

const isAlike = (a: unknown, b: unknown) => {
  const isObject = (value: unknown) =>
    (typeof value === "object" && value !== null) ||
    typeof value === "function";
  return a == null || b == null || (isObject(a) && isObject(b))
    ? a == b
    : toPrimitive(a, true) == toPrimitive(b, true);
};

/** How tightly each operator binds, and what it does. */
const createOperators = () =>
  new Map<unknown, [level: number, run?: (a: any, b: any) => unknown]>([
    ["**", [13, compute((a, b) => a ** b)]],
    ["*", [12, compute((a, b) => a * b)]],
    ["/", [12, compute((a, b) => a / b)]],
    ["%", [12, compute((a, b) => a % b)]],
    ["+", [11, add]],
    ["-", [11, compute((a, b) => a - b)]],
    ["<", [9, compute((a, b) => a < b)]],
    [">", [9, compute((a, b) => a > b)]],
    ["<=", [9, compute((a, b) => a <= b)]],
    [">=", [9, compute((a, b) => a >= b)]],
    ["in", [9, hasKey]],
    ["===", [8, isSame]],
    ["!==", [8, (a, b) => !isSame(a, b)]],
    ["==", [8, isAlike]],
    ["!=", [8, (a, b) => !isAlike(a, b)]],
    // These don't always need their right side.
    ["&&", [4]],
    ["||", [3]],
    ["??", [3]],
  ]);

const typeOf = (value: unknown) =>
  isCallable(value) ? "function" : typeof value;

const read = (scope: Scope, name: string) => {
  const value = scope[name];
  return value === UNSET
    ? fail(`it uses "${name}" before it has a value`)
    : value;
};

const store = (scope: Scope, name: string, value: unknown) => {
  while (!hasOwn(scope, name)) scope = Object.getPrototypeOf(scope);
  scope[name] = value;
};

const parse = (tokens: Token[]): Evaluate => {
  const operators = createOperators();
  let position = 0;
  let token = tokens[0];
  let nesting = 0;
  let blocks: Block[] = [];
  // Whether "break" and "continue" have something to refer to.
  let canBreak = false;
  let canContinue = false;
  // Methods that are called, and keys that the function itself gives out.
  const calls: { name: string; at: Token; on?: Reference }[] = [];
  const references = new WeakMap<Expression, Reference>();
  const ownKeys = new Set<string>();
  let hasComputedKeys = false;

  // ---- Reading tokens
  const textOf = ({ kind, value }: Token) =>
    kind === "template" ? "`" : `"${String(value).slice(0, 30)}"`;
  const refuse = (what = textOf(token), { start, kind } = token) =>
    fail(
      kind === "end"
        ? "its text ends too early"
        : `${what} is not supported here (at ${start})`
    );
  const next = () => (token = tokens[++position]);
  const is = (value: string, from = token) =>
    (from.kind === "mark" || from.kind === "name") && from.value === value;
  const eat = (value: string) => is(value) && !!next();
  const need = (value: string) => {
    if (!eat(value)) refuse();
  };
  const name = () => {
    const { value, kind } = token;
    if (
      kind !== "name" ||
      RESERVED.test(String(value)) ||
      value === "__proto__"
    )
      refuse();
    next();
    return String(value);
  };
  const deeper = <T>(parsePart: () => T): T => {
    if (++nesting > MAX_NESTING) fail("it is nested too deeply");
    const part = parsePart();
    nesting--;
    return part;
  };
  /** What the code since that token costs each time it runs. */
  const costSince = (start: number) => 1 + ((position - start) >> 4);

  // ---- Variables
  const isDeclared = (block: Block, name: string) => block.names.has(name);

  const inBlock = <T>(
    isFunction: boolean,
    parsePart: (block: Block) => T
  ): T => {
    const block: Block = {
      names: new Map(),
      references: [],
      functions: [],
      isFunction,
    };
    blocks.push(block);
    const part = deeper(() => parsePart(block));
    blocks.pop();
    const outer = blocks[blocks.length - 1];
    for (const reference of block.references) {
      if (!isDeclared(block, reference.name)) {
        outer.references.push(reference);
        continue;
      }
      reference.isLocal = true;
      if (reference.isAssigned && block.names.get(reference.name) === "const")
        fail(`it changes the constant "${reference.name}"`);
    }
    return part;
  };

  const declare = (name: string, kind: Kind) => {
    let i = blocks.length - 1;
    if (kind === "var") while (!blocks[i].isFunction) i--;
    const { names } = blocks[i];
    if (kind !== "var" || !names.has(name)) names.set(name, kind);
  };

  /** The variables of a block, as they are when it starts. */
  const enter = (scope: Scope, { names, functions }: Block): Scope => {
    if (!names.size) return scope;
    const inner = Object.create(scope);
    names.forEach((kind, name) => {
      inner[name] = kind === "var" ? undefined : UNSET;
    });
    for (const [name, create] of functions) inner[name] = create(inner);
    return inner;
  };

  const variable = (): Expression => {
    const reference: Reference = { start: token.start, name: name() };
    blocks[blocks.length - 1].references.push(reference);
    const node: Expression = (scope) =>
      reference.isLocal ? read(scope, reference.name) : reference.value;
    node.place = (scope) => ({
      get: () => read(scope, reference.name),
      set: (value) => {
        read(scope, reference.name);
        store(scope, reference.name, value);
      },
    });
    references.set(node, reference);
    return node;
  };
  const placeOf = (target: Expression) => {
    if (!target.place) return refuse();
    const reference = references.get(target);
    if (reference) reference.isAssigned = true;
    return target.place;
  };

  // ---- Patterns: a, { a, b: [c] = [], ...rest }
  const fillList = (kind: Kind): Fill => {
    const parts: ({ isRest: boolean; fill: Fill } | null)[] = [];
    while (!eat("]")) {
      if (eat(",")) {
        parts.push(null);
        continue;
      }
      const isRest = eat("...");
      parts.push({ isRest, fill: fillWithDefault(kind) });
      if (!is("]")) need(",");
    }
    return (scope, value) => {
      let list = value;
      if (typeof value === "string") {
        const hasRest = parts.some((part) => part?.isRest);
        // By whole characters, and no more of them than needed.
        list = [];
        for (const char of value) {
          if (!hasRest && (list as string[]).length >= parts.length) break;
          checkItems((list as string[]).push(char));
        }
        charge((list as string[]).length >> 4);
      }
      const items = listFrom(list);
      parts.forEach((part, i) =>
        part?.fill(
          scope,
          part.isRest ? ownList(items.slice(i)) : getValue(items, i)
        )
      );
    };
  };

  const fillObject = (kind: Kind): Fill => {
    const parts: { key: Evaluate; fill: Fill }[] = [];
    let rest: Fill | undefined;
    while (!eat("}")) {
      if (eat("...")) rest = fillVariables(kind);
      else {
        const isShort = [",", "}", "="].some((mark) =>
          is(mark, tokens[position + 1])
        );
        const key = isShort ? constant(token.value) : propertyKey();
        if (!isShort) need(":");
        parts.push({ key, fill: fillWithDefault(kind) });
      }
      if (!is("}")) need(",");
    }
    return (scope, value) => {
      if (value == null) fail(`it can't read from ${value}`);
      const used = parts.map(({ key, fill }) => {
        const name = toKey(key(scope));
        fill(scope, getValue(value, name));
        return String(name);
      });
      rest?.(scope, copyKeys(own({}), value, new Set(used)));
    };
  };

  const fillVariables = (kind: Kind): Fill =>
    deeper(() => {
      if (eat("[")) return fillList(kind);
      if (eat("{")) return fillObject(kind);
      const variable = name();
      declare(variable, kind);
      return (scope, value) => store(scope, variable, value);
    });

  const fillWithDefault = (kind: Kind): Fill => {
    const fill = fillVariables(kind);
    if (!eat("=")) return fill;
    const other = assignment();
    return (scope, value) =>
      fill(scope, value === undefined ? other(scope) : value);
  };

  // ---- Functions
  type Parameter = { isRest: boolean; fill: Fill };

  const parameters = (): Parameter[] => {
    need("(");
    const all: Parameter[] = [];
    while (!eat(")")) {
      const isRest = eat("...");
      all.push({ isRest, fill: fillWithDefault("let") });
      if (!is(")")) need(",");
    }
    return all;
  };

  const functionBody = (): Evaluate => {
    const outside = [canBreak, canContinue];
    canBreak = canContinue = false;
    const run = braces();
    [canBreak, canContinue] = outside;
    return (scope) => {
      const end = run(scope);
      return Array.isArray(end) ? end[0] : undefined;
    };
  };

  /** Parses the parameters and the body of a function. */
  const closure = (
    parseParameters: () => Parameter[],
    parseBody: () => Evaluate,
    ownName?: string
  ): Evaluate => {
    const start = position;
    return inBlock(true, (block) => {
      if (ownName) declare(ownName, "function");
      const all = parseParameters();
      const body = parseBody();
      const cost = costSince(start);
      return (scope) => {
        const self: Closure = new Closure((args) =>
          nestedCall(cost, () => {
            const inner = enter(scope, block);
            if (ownName && block.names.get(ownName) === "function")
              inner[ownName] = self;
            all.forEach(({ isRest, fill }, i) =>
              fill(inner, isRest ? ownList(args.slice(i)) : args[i])
            );
            return body(inner);
          })
        );
        return self;
      };
    });
  };

  const isArrow = () => {
    const after = is("(") ? tokens[token.close! + 1] : tokens[position + 1];
    return is("=>", after) && !after.isFresh && (is("(") || isName());
  };
  const isName = () =>
    token.kind === "name" && !RESERVED.test(String(token.value));

  const arrow = (): Evaluate =>
    closure(
      () => {
        const all = is("(")
          ? parameters()
          : [{ isRest: false, fill: fillVariables("let") }];
        need("=>");
        return all;
      },
      () => (is("{") ? functionBody() : assignment())
    );

  /** After "function" */
  const functionExpression = (): Evaluate =>
    closure(parameters, functionBody, is("(") ? undefined : name());

  // ---- Expressions
  const constant =
    (value: unknown): Evaluate =>
    () =>
      value;

  const listItems = (end: string) => {
    const items: { isSpread: boolean; item: Evaluate }[] = [];
    while (!eat(end)) {
      const isSpread = eat("...");
      items.push({ isSpread, item: assignment() });
      if (!is(end)) need(",");
    }
    return (scope: Scope): unknown[] => {
      const all: unknown[] = [];
      for (const { isSpread, item } of items) {
        const value = item(scope);
        if (!isSpread) {
          all.push(value);
          continue;
        }
        const list = typeof value === "string" ? value : listFrom(value);
        checkItems(all.length + list.length);
        charge(list.length >> 4);
        for (const each of list) all.push(each);
      }
      return all;
    };
  };

  /** a, "a", 1 or [a] in front of its value */
  const propertyKey = (): Evaluate => {
    if (eat("[")) {
      const key = assignment();
      need("]");
      hasComputedKeys = true;
      return key;
    }
    const { kind, value } = token;
    if (!["name", "text", "number"].includes(kind)) refuse();
    next();
    ownKeys.add(String(value));
    return constant(toStaticKey(value));
  };

  /** The rules for a key, with the place of the mistake. */
  const toStaticKey = (value: unknown) =>
    value === "__proto__" || value === "$$typeof"
      ? refuse(`the key "${value}"`)
      : value;

  const objectLiteral = (): Evaluate => {
    const parts: ((scope: Scope, object: Record<string, unknown>) => void)[] =
      [];
    while (!eat("}")) {
      if (eat("...")) {
        const value = assignment();
        parts.push((scope, object) => copyKeys(object, value(scope)));
      } else {
        const after = tokens[position + 1];
        const isShort = isName() && (is(",", after) || is("}", after));
        const key = isShort
          ? constant(toStaticKey(token.value))
          : propertyKey();
        const value = isShort
          ? variable()
          : is("(")
            ? closure(parameters, functionBody)
            : (need(":"), assignment());
        parts.push((scope, object) => {
          const name = toKey(key(scope));
          setKey(object, name, value(scope));
        });
      }
      if (!is("}")) need(",");
    }
    return (scope) => {
      const object = own({});
      parts.forEach((part) => part(scope, object));
      return object;
    };
  };

  const template = (): Evaluate => {
    const parts: Evaluate[] = [];
    for (;;) {
      const { value, isLast } = token;
      parts.push(constant(value));
      next();
      if (isLast) break;
      parts.push(expression());
      if (token.kind !== "template") refuse();
    }
    return (scope) =>
      newText(
        parts.reduce((text, part) => checkPart(text + toText(part(scope))), "")
      );
  };

  /** RegExp("^a", "i"), which is the same as /^a/i. */
  const patternFromTexts = (): Expression => {
    next();
    const texts: string[] = [];
    if (eat("("))
      while (!eat(")")) {
        const { kind, value, isLast } = token;
        if (kind !== "text" && !(kind === "template" && isLast)) break;
        texts.push(String(value));
        next();
        if (!is(")") && !eat(",")) break;
      }
    const [source, flags = ""] = texts;
    if (!is(")", tokens[position - 1]) || !texts.length || texts.length > 2)
      fail(
        `"RegExp" takes only a pattern that is written out, such as /^a/i or RegExp("^a", "i")`
      );
    const pattern = new Pattern(source, flags);
    return () => new PatternValue(pattern);
  };

  const primary = (): Expression => {
    const { kind, value, flags } = token;
    if (kind === "number" || kind === "text") {
      next();
      return constant(value);
    }
    if (kind === "template") return template();
    if (kind === "pattern") {
      next();
      const pattern = new Pattern(String(value), flags!);
      return () => new PatternValue(pattern);
    }
    if (isArrow()) return arrow();
    if (eat("(")) {
      const inner = expression();
      need(")");
      return (scope) => inner(scope);
    }
    if (eat("[")) {
      const items = listItems("]");
      return (scope) => ownList(items(scope));
    }
    if (eat("{")) return objectLiteral();
    if (kind !== "name") return refuse();
    if (eat("true")) return constant(true);
    if (eat("false")) return constant(false);
    if (eat("null")) return constant(null);
    if (eat("function")) return functionExpression();
    // A bundler makes this of a pattern that some older browsers can't read.
    const after = tokens[position + 1];
    if (is("RegExp") && is("(", after)) return patternFromTexts();
    if (eat("new")) {
      if (is("RegExp")) return patternFromTexts();
      if (!is("Date")) refuse(`"new ${token.value}"`);
      next();
      const args = eat("(") ? listItems(")") : () => [];
      return (scope) => newDate(args(scope));
    }
    if (value === "async") refuse('"async"');
    return variable();
  };

  const member = (
    object: Expression,
    key: Evaluate,
    isOptional: boolean,
    isInChain: boolean
  ): Expression => {
    const get = (value: unknown, name: string | number) => {
      const found = getValue(value, name);
      if (
        found === undefined &&
        (Array.isArray(value) || /^(s|nu)/.test(typeof value)) &&
        isMethod(String(name))
      )
        fail(`it can only call "${name}", not read it`);
      return found;
    };
    const set = (target: unknown, name: string | number, value: unknown) => {
      if (!isOwn(target))
        fail(
          "it can't change a value of the form. Copy it first: { ...value }"
        );
      if (Array.isArray(target)) {
        if (!Number.isInteger(name) || +name < 0 || +name >= MAX_ITEMS)
          fail(`it can't set ${show(name)} of a list`);
      } else if (!isPlain(target)) fail("it can't change this value");
      setKey(target as object, name, value);
    };
    const node: Expression = (scope) => {
      const value = object(scope);
      return value === SKIPPED || (isOptional && value == null)
        ? SKIPPED
        : get(value, toKey(key(scope)));
    };
    if (!isInChain)
      node.place = (scope) => {
        const target = object(scope);
        const name = toKey(key(scope));
        return {
          get: () => get(target, name),
          set: (value) => set(target, name, value),
        };
      };
    return node;
  };

  const call = (
    callee: Expression,
    target: { object: Expression; key: Evaluate; isOptional: boolean } | null,
    isOptional: boolean
  ): Expression => {
    const args = listItems(")");
    if (!target)
      return (scope) => {
        const func = callee(scope);
        if (func === SKIPPED || (isOptional && func == null)) return SKIPPED;
        return callValue(func, args(scope));
      };
    const { object, key } = target;
    return (scope) => {
      const value = object(scope);
      if (value === SKIPPED || (target.isOptional && value == null))
        return SKIPPED;
      const name = key(scope);
      // a.b?.()
      if (isOptional && getValue(value, name) == null) return SKIPPED;
      return invoke(value, name, args(scope));
    };
  };

  /** A value and what follows it: .a, [a], (a), ?.a */
  const chained = (): Expression => {
    let node = primary();
    let isInChain = false;
    let target: Parameters<typeof call>[1] = null;
    for (;;) {
      const object = node;
      const isOptional = eat("?.");
      isInChain ||= isOptional;
      if (eat("(")) {
        node = call(object, target, isOptional);
        target = null;
        continue;
      }
      let key: Evaluate;
      if (eat("[")) {
        key = expression();
        need("]");
      } else if (isOptional || eat(".")) {
        const at = token;
        if (at.kind !== "name") refuse();
        key = constant(toStaticKey(at.value));
        next();
        const on = references.get(object);
        if (on) on.member = String(at.value);
        if (is("(")) calls.push({ name: String(at.value), at, on });
      } else break;
      target = { object, key, isOptional };
      node = member(object, key, isOptional, isInChain);
      if (is("=") && token.kind === "mark") hasComputedKeys = true;
    }
    if (!isInChain) return node;
    const chain = node;
    return (scope) => {
      const value = chain(scope);
      return value === SKIPPED ? undefined : value;
    };
  };

  const postfix = (): Expression => {
    const node = chained();
    if (token.isFresh || !(is("++") || is("--"))) return node;
    const by = is("++") ? 1 : -1;
    const placeIn = placeOf(node);
    next();
    return (scope) => {
      const place = placeIn(scope);
      const before = toNumber(place.get());
      place.set(before + by);
      return before;
    };
  };

  const unary = (): Expression =>
    deeper(() => {
      const sign = ["!", "-", "+", "typeof", "void", "++", "--"].find((sign) =>
        is(sign)
      );
      if (!sign) return postfix();
      next();
      const value = unary();
      if (is("**")) refuse();
      switch (sign) {
        case "!":
          return (scope) => !value(scope);
        case "-":
          return (scope) => -toNumber(value(scope));
        case "+":
          return (scope) => toNumber(value(scope));
        case "typeof":
          return (scope) => typeOf(value(scope));
        case "void":
          return (scope) => void value(scope);
      }
      const by = sign === "++" ? 1 : -1;
      const placeIn = placeOf(value);
      return (scope) => {
        const place = placeIn(scope);
        const after = toNumber(place.get()) + by;
        place.set(after);
        return after;
      };
    });

  const binary = (above = 0): Expression => {
    let node = unary();
    for (;;) {
      const sign =
        token.kind === "mark" || token.kind === "name"
          ? token.value
          : undefined;
      const [level, run] = operators.get(sign) ?? [0];
      if (level <= above) return node;
      next();
      const left = node;
      const right = binary(sign === "**" ? level - 1 : level);
      node = run
        ? (scope) => run(left(scope), right(scope))
        : sign === "&&"
          ? (scope) => left(scope) && right(scope)
          : sign === "||"
            ? (scope) => left(scope) || right(scope)
            : (scope) => left(scope) ?? right(scope);
    }
  };

  const assignment = (): Expression =>
    deeper(() => {
      const left = binary();
      if (eat("?")) {
        const yes = assignment();
        need(":");
        const no = assignment();
        return (scope) => (left(scope) ? yes(scope) : no(scope));
      }
      const sign =
        token.kind === "mark" &&
        /^([-+*/%]|\*\*|&&|\|\||\?\?|)=$/.exec(String(token.value))?.[1];
      if (typeof sign !== "string") return left;
      const placeIn = placeOf(left);
      next();
      const right = assignment();
      const run = operators.get(sign)?.[1];
      return (scope) => {
        const place = placeIn(scope);
        let value: unknown;
        if (run) value = run(place.get(), right(scope));
        else {
          const before = sign ? place.get() : undefined;
          const isDone =
            sign === "&&"
              ? !before
              : sign === "||"
                ? before
                : sign === "??" && before != null;
          if (isDone) return before;
          value = right(scope);
        }
        place.set(value);
        return value;
      };
    });

  const expression = (): Expression => {
    let node = assignment();
    while (eat(",")) {
      const first = node;
      const second = assignment();
      node = (scope) => {
        first(scope);
        return second(scope);
      };
    }
    return node;
  };

  // ---- Statements
  const endStatement = () => {
    if (!eat(";") && !is("}") && !token.isFresh && token.kind !== "end")
      refuse();
  };

  const isDeclaration = () => is("const") || is("let") || is("var");

  const declaration = () => {
    const kind = token.value as Kind;
    next();
    const all: { fill: Fill; value?: Evaluate }[] = [];
    do {
      const fill = fillVariables(kind);
      const value = eat("=") ? assignment() : undefined;
      all.push({ fill, value });
    } while (eat(","));
    const run: Run = (scope) => {
      // "var a;" keeps what "a" has.
      for (const { fill, value } of all)
        if (value || kind !== "var") fill(scope, value?.(scope));
      return undefined;
    };
    return { all, kind, run };
  };

  const condition = () => {
    need("(");
    const test = expression();
    need(")");
    return test;
  };

  const loopBody = (start: number) => {
    const outside = [canBreak, canContinue];
    canBreak = canContinue = true;
    const run = statement();
    [canBreak, canContinue] = outside;
    const cost = costSince(start);
    return (scope: Scope) => {
      charge(cost);
      return run(scope);
    };
  };

  const whileLoop = (start: number): Run => {
    const test = condition();
    const run = loopBody(start);
    return (scope) => {
      while (test(scope)) {
        const end = run(scope);
        if (end === "break") break;
        if (Array.isArray(end)) return end;
      }
      return undefined;
    };
  };

  const forLoop = (start: number): Run =>
    inBlock(false, (block) => {
      need("(");
      const first = isDeclaration() ? declaration() : undefined;
      if (first && eat("of")) {
        const [{ fill, value }, another] = first.all;
        if (value || another) refuse();
        const items = expression();
        need(")");
        const run = loopBody(start);
        return (scope) => {
          const list = items(enter(scope, block));
          for (const item of typeof list === "string" ? list : listFrom(list)) {
            const inner = enter(scope, block);
            fill(inner, item);
            const end = run(inner);
            if (end === "break") break;
            if (Array.isArray(end)) return end;
          }
          return undefined;
        };
      }
      const init: Evaluate | undefined =
        first?.run ?? (is(";") ? undefined : expression());
      need(";");
      const test = is(";") ? constant(true) : expression();
      need(";");
      const advance = is(")") ? undefined : expression();
      need(")");
      const run = loopBody(start);
      return (scope) => {
        let inner = enter(scope, block);
        init?.(inner);
        while (test(inner)) {
          const end = run(inner);
          if (end === "break") break;
          if (Array.isArray(end)) return end;
          // Each round has variables of its own, for functions that use them.
          if (inner !== scope)
            inner = Object.assign(Object.create(scope), inner);
          advance?.(inner);
        }
        return undefined;
      };
    });

  const switchStatement = (): Run => {
    const value = condition();
    need("{");
    const outside = canBreak;
    canBreak = true;
    const run = inBlock(false, (block): Run => {
      const cases: { test?: Evaluate; run: Run }[] = [];
      while (!eat("}")) {
        const test = eat("default") ? undefined : (need("case"), expression());
        need(":");
        cases.push({ test, run: statements(["case", "default"]) });
      }
      return (scope) => {
        const wanted = value(scope);
        const inner = enter(scope, block);
        let from = cases.findIndex(
          ({ test }) => test && isSame(test(inner), wanted)
        );
        if (from < 0) from = cases.findIndex(({ test }) => !test);
        for (const { run } of from < 0 ? [] : cases.slice(from)) {
          const end = run(inner);
          if (end) return end === "break" ? undefined : end;
        }
        return undefined;
      };
    });
    canBreak = outside;
    return run;
  };

  const statement = (): Run =>
    deeper((): Run => {
      const start = position;
      if (is("{")) return braces();
      if (isDeclaration()) {
        const { all, kind, run } = declaration();
        if (kind === "const" && all.some(({ value }) => !value)) refuse();
        endStatement();
        return run;
      }
      if (eat("if")) {
        const test = condition();
        const yes = statement();
        const no = eat("else") ? statement() : undefined;
        return (scope) => (test(scope) ? yes(scope) : no?.(scope));
      }
      if (eat("return")) {
        const isEmpty = is(";") || is("}") || token.isFresh;
        const value = isEmpty ? undefined : expression();
        endStatement();
        return (scope) => [value?.(scope)];
      }
      if (is("break") ? canBreak : is("continue") && canContinue) {
        const signal = is("break") ? "break" : "continue";
        next();
        endStatement();
        return () => signal;
      }
      if (eat("while")) return whileLoop(start);
      if (eat("for")) return forLoop(start);
      if (eat("switch")) return switchStatement();
      if (eat("function")) {
        const ownName = name();
        declare(ownName, "function");
        blocks[blocks.length - 1].functions.push([
          ownName,
          closure(parameters, functionBody),
        ]);
        return () => undefined;
      }
      if (eat(";")) return () => undefined;
      const run = expression();
      endStatement();
      return (scope) => {
        run(scope);
        return undefined;
      };
    });

  /** Statements up to a "}" or one of these words. */
  const statements = (ends: string[] = []): Run => {
    const all: Run[] = [];
    while (!is("}") && !ends.some((end) => is(end))) all.push(statement());
    return (scope) => {
      for (const run of all) {
        const end = run(scope);
        if (end) return end;
      }
      return undefined;
    };
  };

  const braces = (): Run =>
    inBlock(false, (block) => {
      need("{");
      const run = statements();
      need("}");
      return (scope) => run(enter(scope, block));
    });

  // ---- The function as a whole
  const wholeFunction = (): Evaluate => {
    if (is("async")) refuse('"async"');
    // { validate(value) { … } } has the text "validate(value) { … }".
    const after = tokens[position + 1];
    if (isName() && is("(", after) && is("{", tokens[after.close! + 1])) {
      next();
      return closure(parameters, functionBody);
    }
    if (eat("function")) return functionExpression();
    return isArrow() ? arrow() : fail("it is not the text of a function");
  };

  /** Everything that is not declared in the function has to be a global. */
  const resolveGlobals = (references: Reference[]) => {
    const unknown = new Set<string>();
    for (const reference of references) {
      const { name, member, isAssigned } = reference;
      const found = globalNamed(name);
      if (!found) {
        unknown.add(`"${name}"`);
        continue;
      }
      const { value } = found;
      if (isAssigned) fail(`it changes "${name}"`);
      if (member && value instanceof Builtin && !hasOwn(value.members, member))
        fail(`"${name}.${member}" is not supported`);
      reference.value = value;
    }
    if (unknown.size)
      fail(
        `it uses ${[...unknown].join(", ")}, which ${unknown.size > 1 ? "are" : "is"} outside of it`
      );
  };

  const outermost: Block = {
    names: new Map(),
    references: [],
    functions: [],
    isFunction: true,
  };
  blocks = [outermost];
  const whole = wholeFunction();
  eat(";");
  if (token.kind !== "end") refuse();
  resolveGlobals(outermost.references);
  // Nothing else has methods, so such a call could only fail.
  const missing = calls.find(
    ({ name, on }) =>
      (!on || on.isLocal) &&
      !hasComputedKeys &&
      !ownKeys.has(name) &&
      !isMethod(name)
  );
  if (missing) refuse(`".${missing.name}()"`, missing.at);
  return whole;
};

/** What a function that is called from the outside may use and see. */
export type Terms = {
  budget: Budget;
  hidden: Hidden;
  /** See `toData`. */
  keep?: (path: string) => unknown;
  /** Calls a function in the result instead of giving the result back. */
  inner?: { index: number; key: string; args: unknown[] };
};
export type Compiled = (args: unknown[], terms: Terms) => Result;

/** Throws for a text that is no function of the supported subset. */
export const compile = (source: string): Compiled => {
  const tokens = tokenize(source);
  const names = new Set<unknown>(tokens.map(({ value }) => value));
  const create = parse(tokens);
  return (args, { budget, hidden, keep, inner }) =>
    startRun(budget, names, hidden, () => {
      // From the start each time, so that a call leaves nothing behind.
      const result = callValue(create(Object.create(null)), args);
      return toData(
        inner
          ? callValue(
              getValue(getValue(result, inner.index), inner.key),
              inner.args
            )
          : result,
        keep
      );
    });
};

// Reading that much takes about as long as the browser may be busy at once.
const MAX_SOURCES = 500_000;

/**
 * Compiles the functions of one schema, each text only once. `ids` are those of
 * the passwords, `valuesAt` is explained in `passwordReadIn`.
 */
export const createCompiler = (ids: Set<string>) => {
  const known = new Map<string, Compiled>();
  const checked = new Set<string>();
  let length = 0;
  return (source: string, valuesAt?: number): Compiled => {
    let compiled = known.get(source);
    if (!compiled) {
      // Counts also if it fails, which takes as long.
      length += source.length;
      if (length > MAX_SOURCES)
        fail("the functions of the schema are too long together");
      compiled = compile(source);
      known.set(source, compiled);
    }
    const use = `${valuesAt} ${source}`;
    if (ids.size && !checked.has(use)) {
      const id = passwordReadIn(tokenize(source), ids, valuesAt);
      if (id !== undefined)
        fail(
          `it reads the password "${id}", which stored functions never get${valuesAt === undefined ? "" : `. A rule can compare with it: { equalTo: "{{${id}}}" }`}`
        );
      checked.add(use);
    }
    return compiled;
  };
};
