import { fail } from "./limits";

export type Token = {
  kind: "name" | "number" | "text" | "template" | "pattern" | "mark" | "end";
  /** The value of a number or a text; otherwise what stands in the source. */
  value: string | number;
  start: number;
  /** After a line break, which can end a statement. */
  isFresh: boolean;
  /** Of an opening bracket: the index of the closing one. */
  close?: number;
  /** Of a closing bracket: the index of the opening one. */
  open?: number;
  /** Of a part of a template: nothing in ${} follows. */
  isLast?: boolean;
  flags?: string;
};

const MAX_SOURCE = 10_000;

const ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  b: "\b",
  f: "\f",
  v: "\v",
  "0": "\0",
  "\n": "",
};

const unescape = (raw: string) =>
  raw.replace(
    /\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|(\r\n|[^]))/g,
    (_, long, short, byte, char) => {
      const code = long ?? short ?? byte;
      if (code) return String.fromCodePoint(parseInt(code, 16));
      return char === "\r\n" ? "" : (ESCAPES[char] ?? char);
    }
  );

const BLANK = /(?:\s|\/\/.*|\/\*[^]*?\*\/)*/y;
const NAME = /[\p{L}_$][\p{L}\p{N}_$]*/uy;
const NUMBER =
  /(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|(?:\d[\d_]*\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(?![\w$])/y;
const TEXT = /"((?:\\[^]|[^"\\\n])*)"|'((?:\\[^]|[^'\\\n])*)'/y;
const PATTERN = /\/((?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+)\/([a-z]*)/y;
const MARK =
  /=>|\.{3}|[=!]==?|\*\*=?|\?\?=?|\?\.(?!\d)|&&=?|\|\|=?|\+\+|--|[-+*/%<>]=?|[{}()[\];,.?:=!]/y;
const TEMPLATE = /((?:\\[^]|\$(?!\{)|[^`\\$])*)(`|\$\{)/y;

const CLOSING: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
// After one of these a "/" starts a pattern.
const BEFORE_VALUE = /^(return|typeof|case|in|of|else|void|delete|do|new)$/;

export const tokenize = (source: string): Token[] => {
  if (source.length > MAX_SOURCE) fail("it is too long");
  const tokens: Token[] = [];
  // The opening brackets that are not closed yet. "`" stands for a "${".
  const open: { index: number; bracket: string }[] = [];
  let at = 0;
  let isFresh = false;

  const read = (part: RegExp) => {
    part.lastIndex = at;
    const found = part.exec(source);
    if (found) at = part.lastIndex;
    return found;
  };
  const add = (token: Omit<Token, "start" | "isFresh">, start: number) =>
    tokens.push({ ...token, start, isFresh });

  const startsPattern = () => {
    const last = tokens[tokens.length - 1];
    if (!last) return true;
    if (last.kind === "name") return BEFORE_VALUE.test(String(last.value));
    if (last.kind === "template") return !last.isLast;
    if (last.kind !== "mark") return false;
    if (last.value === ")")
      return /^(if|while|for)$/.test(String(tokens[last.open! - 1]?.value));
    return !/^([\]}]|\+\+|--)$/.test(String(last.value));
  };

  // Each one without an end is looked for up to the end of the line.
  let misses = 0;
  const readPattern = () => {
    const found = read(PATTERN);
    return found || ++misses < 100 ? found : fail("a pattern has no end");
  };

  const readTemplate = (start: number) => {
    const found = read(TEMPLATE);
    if (!found) return fail(`a text in backticks has no end (at ${start})`);
    const isLast = found[2] === "`";
    if (!isLast) open.push({ index: tokens.length, bracket: "`" });
    add({ kind: "template", value: unescape(found[1]), isLast }, start);
  };

  for (;;) {
    isFresh = read(BLANK)![0].includes("\n");
    const start = at;
    if (at >= source.length) break;
    const char = source[at];
    let found: RegExpExecArray | null;
    if (char === "`") {
      at++;
      readTemplate(start);
    } else if ((found = read(NAME)))
      add({ kind: "name", value: found[0] }, start);
    else if ((found = read(NUMBER)))
      add({ kind: "number", value: Number(found[0].replace(/_/g, "")) }, start);
    else if ((found = read(TEXT)))
      add({ kind: "text", value: unescape(found[1] ?? found[2]) }, start);
    else if (char === "/" && startsPattern() && (found = readPattern()))
      add({ kind: "pattern", value: found[1], flags: found[2] }, start);
    else if ((found = read(MARK))) {
      const [value] = found;
      let opening: number | undefined;
      if (CLOSING[value]) open.push({ index: tokens.length, bracket: value });
      else if (/^[)\]}]$/.test(value)) {
        const last = open.pop();
        if (value === "}" && last?.bracket === "`") {
          readTemplate(start);
          continue;
        }
        if (!last || CLOSING[last.bracket] !== value)
          fail(`"${value}" closes nothing (at ${start})`);
        tokens[last!.index].close = tokens.length;
        opening = last!.index;
      }
      add({ kind: "mark", value, open: opening }, start);
    } else fail(`"${char}" is not supported (at ${start})`);
  }
  const last = open.pop();
  if (last) fail(`a bracket has no end (at ${tokens[last.index].start})`);
  add({ kind: "end", value: "" }, at);
  return tokens;
};
