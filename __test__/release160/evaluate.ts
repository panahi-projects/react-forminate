import { compile } from "@/storedFunctions/compile";
import { createBudget, Hidden, startRun } from "@/storedFunctions/limits";

/** Compiles the text of a function, which then has all steps for each call. */
export const compiled = (source: string) => {
  const func = compile(source);
  return (args: unknown[], hidden: Hidden = new Map()) =>
    func(args, { budget: createBudget("open"), hidden }).data;
};

export const evaluate = (source: string, ...args: unknown[]) =>
  compiled(source)(args);

/** Runs something that charges steps, as a stored function would. */
export const withSteps = <T>(compute: () => T): T =>
  startRun(createBudget("open"), new Set(), new Map(), compute);
