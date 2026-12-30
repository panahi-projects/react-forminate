// What a stored function may use up. A step stands for roughly a microsecond of
// work, so that even a hostile function ends after some tens of milliseconds.
const MAX_STEPS = 50_000;
// All functions together, until the browser gets to do something else.
const MAX_STEPS_PER_TASK = 1_000_000;
const MAX_CALLS = 100;
export const MAX_ITEMS = 10_000;
export const MAX_TEXT = 100_000;

type Run = {
  left: number;
  calls: number;
  /** The lists, objects and dates that the function made: it may change them. */
  own: WeakSet<object>;
};

let run: Run;
let leftInTask = MAX_STEPS_PER_TASK;
let isTaskWatched = false;

export const fail = (problem: string): never => {
  throw new Error(problem);
};

/** Pays for work, before it is done. */
export const charge = (steps: number) => {
  // Not "< 0", which NaN would pass.
  if (!((run.left -= steps) >= 0))
    fail(
      leftInTask < MAX_STEPS
        ? "it takes too long, together with the other functions of the form"
        : "it takes too long"
    );
};

/** Runs a stored function from the outside, with a budget of its own. */
export const startRun = <T>(compute: () => T): T => {
  if (!isTaskWatched) {
    isTaskWatched = true;
    setTimeout(() => {
      isTaskWatched = false;
      leftInTask = MAX_STEPS_PER_TASK;
    });
  }
  const outer = run;
  const given = Math.min(MAX_STEPS, leftInTask);
  const current: Run = { left: given, calls: 0, own: new WeakSet() };
  run = current;
  try {
    return compute();
  } finally {
    leftInTask -= given - Math.max(current.left, 0);
    run = outer;
  }
};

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

export const checkText = (text: string): string =>
  text.length > MAX_TEXT ? fail("it makes a text that is too long") : text;

export const checkItems = (count: number) => {
  if (!(count <= MAX_ITEMS)) fail("it makes a list that is too long");
};

/** A list that the function gets as its own. */
export const ownList = <T>(items: T[]): T[] => {
  checkItems(items.length);
  charge(items.length >> 5);
  return own(items);
};
