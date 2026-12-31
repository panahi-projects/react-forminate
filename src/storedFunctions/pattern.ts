import { charge, fail } from "./limits";

// The browser can't be stopped while it matches a regular expression, and some
// take it years. So this file matches them itself and pays for each step. Only
// whether a single character fits is left to the browser.

type Text = string;

type Repeat = {
  type: "repeat";
  inner: Node;
  min: number;
  max: number;
  isLazy: boolean;
  /** The groups in it, which each round clears. */
  groups: [from: number, to: number];
};

type Node =
  | { type: "char"; fits: (char: string) => boolean; cost: number }
  | { type: "sequence"; parts: Node[] }
  | { type: "either"; ways: Node[] }
  | { type: "group"; index: number; inner: Node }
  | { type: "position"; holds: (text: Text, at: number) => boolean }
  | { type: "look"; inner: Node; isNegative: boolean }
  | Repeat;

type Step =
  | Node
  | { type: "close"; index: number; from: number }
  | { type: "again"; repeat: Repeat; count: number; from: number };

/** What is left to match. */
type Todo = { step: Step; then: Todo } | null;

type Groups = (string | undefined)[];

type Way = {
  at: number;
  groups: Groups;
  todo: Todo;
  /** If it fails, the same one character earlier counts too, down to here. */
  downTo?: number;
};

export type Match = { index: number; end: number; groups: Groups };

const LINE_END = /[\n\r\u2028\u2029]/;
const MAX_NESTING = 50;

const isWordAt = (text: Text, at: number) => /\w/.test(text[at] ?? "");

/** The next whole character, or the next half of one without the flag "u". */
const charAt = (text: Text, at: number, isUnicode: boolean) =>
  at >= text.length
    ? ""
    : isUnicode
      ? String.fromCodePoint(text.codePointAt(at)!)
      : text[at];

export class Pattern {
  readonly isGlobal: boolean;
  private isUnicode: boolean;
  private node: Node;
  private groupCount = 0;

  constructor(
    readonly source: string,
    flags: string
  ) {
    if (/[^gimsu]|(.).*\1/.test(flags))
      fail(`the flags of /${source}/${flags} are not supported`);
    this.isGlobal = flags.includes("g");
    this.isUnicode = flags.includes("u");
    this.node = this.parse(flags);
  }

  private parse(flags: string): Node {
    const { source, isUnicode } = this;
    const hasLines = flags.includes("m");
    const charFlags = flags.replace(/[gm]/g, "");
    let at = 0;
    let nesting = 0;

    const refuse = () => fail(`the pattern /${source}/ is not supported`);
    const read = (part: RegExp) => {
      const found = part.exec(source.slice(at));
      at += found?.[0].length ?? 0;
      return found;
    };

    const either = (): Node => {
      if (++nesting > MAX_NESTING) refuse();
      const ways = [sequence()];
      while (read(/^\|/)) ways.push(sequence());
      nesting--;
      return ways.length === 1 ? ways[0] : { type: "either", ways };
    };

    const sequence = (): Node => {
      const parts: Node[] = [];
      while (at < source.length && !"|)".includes(source[at]))
        parts.push(repeated());
      return parts.length === 1 ? parts[0] : { type: "sequence", parts };
    };

    const repeated = (): Node => {
      const before = this.groupCount;
      const inner = single();
      const found = read(/^(?:([*+?])|\{(\d+)(,?)(\d*)\})(\??)/);
      if (!found) return inner;
      const [, sign, least, comma, most, lazy] = found;
      const min = sign ? Number(sign === "+") : +least;
      const max = sign
        ? sign === "?"
          ? 1
          : Infinity
        : comma
          ? most === ""
            ? Infinity
            : +most
          : min;
      if (min > max) refuse();
      return {
        type: "repeat",
        inner,
        min,
        max,
        isLazy: !!lazy,
        groups: [before + 1, this.groupCount],
      };
    };

    const group = (kind: string): Node => {
      const index = kind ? 0 : ++this.groupCount;
      const inner = either();
      if (!read(/^\)/)) refuse();
      if (kind === "?:") return inner;
      return kind
        ? { type: "look", inner, isNegative: kind === "?!" }
        : { type: "group", index, inner };
    };

    const single = (): Node => {
      const bracket = read(/^\((\?[:=!])?(?!\?)/);
      if (bracket) return group(bracket[1] ?? "");
      if (read(/^\^/))
        return {
          type: "position",
          holds: (text, at) => !at || (hasLines && LINE_END.test(text[at - 1])),
        };
      if (read(/^\$/))
        return {
          type: "position",
          holds: (text, at) =>
            at === text.length || (hasLines && LINE_END.test(text[at])),
        };
      const edge = read(/^\\([bB])/);
      if (edge)
        return {
          type: "position",
          holds: (text, at) =>
            (isWordAt(text, at - 1) !== isWordAt(text, at)) ===
            (edge[1] === "b"),
        };
      const char =
        read(/^\[(?:\\[^]|[^\]\\])*\]/) ??
        read(/^\\(?:u[\da-f]{4}|x[\da-f]{2}|[^1-9kuxpPc])/i) ??
        (isUnicode
          ? (read(/^\\(?:u\{[\da-f]+\}|p\{[\w=]+\})/i) ??
            read(/^[^*+?{}()[\]\\]/u))
          : read(/^[^*+?{}()[\]\\]/));
      if (!char) return refuse();
      try {
        const one = new RegExp(`^(?:${char[0]})$`, charFlags);
        return {
          type: "char",
          fits: (char) => one.test(char),
          cost: 1 + (char[0].length >> 6),
        };
      } catch {
        return refuse();
      }
    };

    const node = either();
    return at < source.length ? refuse() : node;
  }

  /** Follows the first way through the pattern, and the others if it fails. */
  private follow(
    node: Node,
    text: Text,
    start: number,
    startGroups: Groups
  ): Way | undefined {
    const others: Way[] = [];
    let way: Way | undefined = {
      at: start,
      groups: startGroups,
      todo: { step: node, then: null },
    };

    const round = (
      { at, groups }: Way,
      repeat: Repeat,
      count: number,
      then: Todo
    ): Way | undefined => {
      const { inner, min, max, isLazy } = repeat;
      const stop: Way = { at, groups, todo: then };
      if (count >= max) return stop;
      if (inner.type === "char" && !isLazy && !this.isUnicode) {
        // By far the most common case, without an entry for each character.
        let end = at;
        while (end - at < max && end < text.length) {
          charge(inner.cost);
          if (!inner.fits(text[end])) break;
          end++;
        }
        if (end - at < min) return undefined;
        return { at: end, groups, todo: then, downTo: at + min };
      }
      let cleared = groups;
      const [from, to] = repeat.groups;
      if (to >= from) {
        charge(groups.length >> 3);
        cleared = groups.slice().fill(undefined, from, to + 1);
      }
      const more: Way = {
        at,
        groups: cleared,
        todo: {
          step: inner,
          then: {
            step: { type: "again", repeat, count: count + 1, from: at },
            then,
          },
        },
      };
      if (count < min) return more;
      others.push(isLazy ? more : stop);
      return isLazy ? stop : more;
    };

    const advance = (current: Way): Way | undefined => {
      const { at, groups } = current;
      const { step, then } = current.todo!;
      switch (step.type) {
        case "char": {
          charge(step.cost);
          const char = charAt(text, at, this.isUnicode);
          return char && step.fits(char)
            ? { at: at + char.length, groups, todo: then }
            : undefined;
        }
        case "sequence": {
          charge(step.parts.length >> 3);
          let todo = then;
          for (let i = step.parts.length; i--; )
            todo = { step: step.parts[i], then: todo };
          return { at, groups, todo };
        }
        case "either":
          charge(step.ways.length >> 3);
          for (let i = step.ways.length; --i; )
            others.push({ at, groups, todo: { step: step.ways[i], then } });
          return { at, groups, todo: { step: step.ways[0], then } };
        case "group": {
          const close: Step = { type: "close", index: step.index, from: at };
          return {
            at,
            groups,
            todo: { step: step.inner, then: { step: close, then } },
          };
        }
        case "close": {
          charge(groups.length >> 3);
          const filled = groups.slice();
          filled[step.index] = text.slice(step.from, at);
          return { at, groups: filled, todo: then };
        }
        case "position":
          return step.holds(text, at) ? { at, groups, todo: then } : undefined;
        case "look": {
          const found = this.follow(step.inner, text, at, groups);
          if (!found === !step.isNegative) return undefined;
          return { at, groups: found?.groups ?? groups, todo: then };
        }
        case "repeat":
          return round(current, step, 0, then);
        case "again":
          // A round that matched nothing would go on for ever.
          return at === step.from && step.count > step.repeat.min
            ? undefined
            : round(current, step.repeat, step.count, then);
      }
    };

    while (way) {
      charge(1);
      if (way.downTo !== undefined && way.at > way.downTo)
        others.push({ ...way, at: way.at - 1 });
      if (!way.todo) return way;
      way = advance(way) ?? others.pop();
    }
    return undefined;
  }

  /** The first match that starts at `from` or later. */
  find(text: Text, from = 0): Match | undefined {
    for (
      let index = from;
      index <= text.length;
      index += charAt(text, index, this.isUnicode).length || 1
    ) {
      charge(this.groupCount >> 3);
      const none: Groups = Array(this.groupCount + 1).fill(undefined);
      const way = this.follow(this.node, text, index, none);
      if (way) {
        const groups = way.groups.slice();
        groups[0] = text.slice(index, way.at);
        return { index, end: way.at, groups };
      }
    }
    return undefined;
  }

  all(text: Text): Match[] {
    const found: Match[] = [];
    let match = this.find(text);
    while (match) {
      found.push(match);
      const { index, end } = match;
      // After an empty match it goes on one character further.
      const next =
        end === index
          ? end + (charAt(text, end, this.isUnicode).length || 1)
          : end;
      match = this.find(text, next);
    }
    return found;
  }
}
