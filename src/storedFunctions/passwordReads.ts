import type { Token } from "./tokens";

/**
 * The password that a function reads by its name, if there is one. Such a
 * function can only fail, so it is better told when the schema is made. What
 * this misses, e.g. a computed name, fails when it is read.
 *
 * `at` is the position of the parameter with the values, or undefined for a
 * computed property, which gets them as `values` in its first parameter.
 */
export const passwordReadIn = (
  tokens: Token[],
  ids: Set<string>,
  at?: number
): string | undefined => {
  const is = (i: number, ...values: string[]) =>
    ["mark", "name"].includes(tokens[i]?.kind) &&
    values.includes(String(tokens[i].value));
  const isVariable = (i: number) => tokens[i]?.kind === "name";
  // The variables that hold the values.
  const names = new Set<unknown>();
  const found: unknown[] = [];
  const add = (i: number) => {
    if (ids.has(String(tokens[i].value))) found.push(tokens[i].value);
  };

  /** { a, pw: b, "pw": c } */
  const lookInPattern = (open: number) => {
    for (let i = open + 1; i < tokens[open].close!; i++) {
      if (is(i - 1, "{", ",")) add(i);
      if (is(i, "{", "[", "(")) i = tokens[i].close!;
    }
  };
  /** The variable or the pattern that gets the values. */
  const lookAt = (i: number) => {
    if (is(i, "{")) lookInPattern(i);
    else if (isVariable(i)) names.add(tokens[i].value);
  };

  if (at === undefined) {
    tokens.forEach((_, i) => {
      if (is(i, "values") && is(i + 1, ":")) lookAt(i + 2);
    });
  } else {
    // "(a, b) =>", "function name(a, b)" or "a =>"
    const open = [0, 1, 2].find((i) => is(i, "("));
    if (open === undefined) {
      if (!at) lookAt(0);
    } else {
      let index = 0;
      for (let i = open + 1; i < tokens[open].close!; i++) {
        if (index === at && is(i - 1, "(", ",")) lookAt(i);
        if (is(i, ",")) index++;
        if (is(i, "{", "[", "(")) i = tokens[i].close!;
      }
    }
  }

  const holdsValues = (i: number) =>
    isVariable(i) &&
    ((names.has(tokens[i].value) && !is(i - 1, ".", "?.")) ||
      (at === undefined && is(i, "values")));

  tokens.forEach(({ close }, i) => {
    // const { pw } = values
    if (close && is(i, "{") && is(close + 1, "=")) {
      let from = close + 2;
      while (is(from + 1, ".", "?.")) from += 2;
      if (holdsValues(from) && !is(from + 1, "[", "(")) lookInPattern(i);
    }
    if (!holdsValues(i)) return;
    // values.pw, values["pw"]
    if (is(i + 1, ".", "?.") && isVariable(i + 2)) add(i + 2);
    const open = is(i + 1, "?.") ? i + 2 : i + 1;
    if (is(open, "[") && tokens[open].close === open + 2) add(open + 1);
  });
  return found.length ? String(found[0]) : undefined;
};
