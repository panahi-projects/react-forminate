// What stored functions may use up. A step stands for roughly a microsecond of
// work or for 64 characters of a new text, so steps limit the memory as well.
const MAX_STEPS = 50_000;
// All functions of a parsed schema, until the browser gets to do something else.
const MAX_STEPS_PER_SCHEMA = 1_000_000;
// The last part of it is for functions that need little: they still work after
// others have used up the rest.
const RESERVE = 200_000;
const SMALL = 1_000;
// All schemas of the page or server. Only a last stop, which one form alone
// can't reach: it must not break another.
const MAX_STEPS_PER_TASK = 5_000_000;
const MAX_CALLS = 100;
export const MAX_ITEMS = 10_000;
export const MAX_TEXT = 100_000;

/**
 * Only messages of such errors are shown. Those of the browser can quote a
 * value, which might be a password.
 */
export class Problem extends Error {
  /** For processProp: running the function again would only cost time. */
  isFinal = true;
  constructor(
    message: string,
    /** Others have used up the steps, so it may work in the next task. */
    readonly isShortage = false
  ) {
    super(message);
  }
}

export const fail = (problem: string): never => {
  throw new Problem(problem);
};

/** Functions that get a password don't share with those that must not learn
 * anything about it, such as how much it made another function work. */
export type Kind = "open" | "secret";

export type Budget = {
  kind: Kind;
  left: number;
  /** How many functions were stopped in this task, and before that. */
  shortages: number;
  lastShortages: number;
  /** Computes again what was stopped. */
  refresh?: () => void;
};

export const createBudget = (kind: Kind): Budget => ({
  kind,
  left: MAX_STEPS_PER_SCHEMA,
  shortages: 0,
  lastShortages: Infinity,
});

const leftInTask = { open: MAX_STEPS_PER_TASK, secret: MAX_STEPS_PER_TASK };
const used = new Set<Budget>();
let later: (() => void)[] | undefined;

/** Runs something when the browser has got to do something else. */
export const afterTask = (run: () => void) => {
  if (!later) {
    const runs: (() => void)[] = (later = []);
    setTimeout(() => {
      later = undefined;
      leftInTask.open = leftInTask.secret = MAX_STEPS_PER_TASK;
      runs.forEach((run) => run());
    });
  }
  later.push(run);
};

const use = (budget: Budget) => {
  if (used.has(budget)) return;
  if (!used.size)
    afterTask(() => {
      const budgets = [...used];
      used.clear();
      for (const budget of budgets) {
        const { shortages, lastShortages } = budget;
        budget.left = MAX_STEPS_PER_SCHEMA;
        budget.shortages = 0;
        budget.lastShortages = shortages || Infinity;
        // Only as long as it helps, or a form could keep the browser busy.
        if (shortages && shortages < lastShortages) budget.refresh?.();
      }
    });
  used.add(budget);
};

type Run = {
  left: number;
  /** Whether others are the reason for having so little. */
  isShort: boolean;
  calls: number;
  /** The length of all texts that it made. */
  textMade: number;
  /** The lists, objects and dates that the function made: it may change them. */
  own: WeakSet<object>;
  /** The names in its text. */
  names: Set<unknown>;
  hidden: Hidden;
};
/** The values of the form that a function gets, with the ids of passwords. */
export type Hidden = Map<unknown, Set<string>[]>;

let run: Run;

/** Pays for work, before it is done. */
export const charge = (steps: number) => {
  // Not "< 0", which NaN would pass.
  if (!((run.left -= steps) >= 0))
    throw new Problem(
      run.isShort
        ? "it takes too long, together with the other functions of the form"
        : "it takes too long",
      run.isShort
    );
};

/** Runs a stored function from the outside. */
export const startRun = <T>(
  budget: Budget,
  names: Set<unknown>,
  hidden: Hidden,
  compute: () => T
): T => {
  use(budget);
  const outer = run;
  const { kind, left } = budget;
  const given = Math.min(
    MAX_STEPS,
    Math.max(left - RESERVE, Math.min(left, SMALL)),
    leftInTask[kind]
  );
  const current: Run = {
    left: given,
    isShort: given < MAX_STEPS,
    calls: 0,
    textMade: 0,
    own: new WeakSet(),
    names,
    hidden,
  };
  run = current;
  try {
    return compute();
  } catch (error) {
    if (error instanceof Problem && error.isShortage) budget.shortages++;
    throw error;
  } finally {
    const steps = given - Math.max(current.left, 0);
    budget.left -= steps;
    leftInTask[kind] -= steps;
    run = outer;
  }
};

/** Whether the value of this key is that of a password. */
export const isSecret = (object: unknown, key: unknown): boolean =>
  !!run.hidden.get(object)?.some((ids) => ids.has(String(key)));

/** A key for a message. One that was computed might be a password. */
export const show = (key: unknown): string =>
  run.names.has(key) ? `"${key}"` : "a value";

/** Runs a function that a stored function calls. */
export const nestedCall = <T>(cost: number, compute: () => T): T => {
  const current = run;
  charge(cost);
  if (++current.calls > MAX_CALLS) fail("it calls itself too deeply");
  try {
    return compute();
  } finally {
    current.calls--;
  }
};

export const own = <T extends object>(value: T): T => {
  run.own.add(value);
  return value;
};

export const isOwn = (value: unknown) => run.own.has(value as object);

const checkLength = (length: number) => {
  if (!(length <= MAX_TEXT)) fail("it makes a text that is too long");
};

/** Pays for a text of that length before it is made. */
export const chargeText = (length: number) => {
  checkLength(length);
  charge(length >> 6);
  run.textMade += length;
};

export const textMade = () => run.textMade;

/** A text that is still being put together. */
export const checkPart = (text: string): string => {
  checkLength(text.length);
  return text;
};

/** A text that the function made. The browser may put it together only later. */
export const newText = (text: string): string => {
  chargeText(text.length);
  return text;
};

export const checkItems = (count: number) => {
  if (!(count <= MAX_ITEMS)) fail("it makes a list that is too long");
};

/** A list that the function gets as its own. */
export const ownList = <T>(items: T[]): T[] => {
  checkItems(items.length);
  charge(items.length >> 4);
  return own(items);
};
