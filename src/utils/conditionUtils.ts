import { SingleCondition, VisibilityConditionType } from "@/types";
import { isConvertableToNumber } from "./globalUtils";

type Values = Record<string, any>;
// Keys of the values something depends on; undefined stands for all.
type Reads = Set<string | undefined>;

/** A condition with more parts than this, or one that contains itself, is not evaluated. */
export const MAX_CONDITIONS = 1000;

const isNumeric = (value: unknown): value is string | number =>
  isConvertableToNumber(value as string | number);

// Text and number count as the same when both hold the same number: a select
// stores the text of a numeric option.
const isSame = (a: unknown, b: unknown) =>
  a === b ||
  (typeof a !== typeof b && isNumeric(a) && isNumeric(b) && +a === +b);

const includes = (list: unknown[], value: unknown) =>
  list.some((item) => isSame(item, value));

const compareValues = (
  parentValue: any,
  condition: VisibilityConditionType,
  value: any,
  hasSeveral: boolean
): boolean | undefined => {
  // Below, at or above zero, or NaN when the two can't be compared.
  const compare = (current: any) => {
    if (current === null || current === undefined) return NaN;
    if (isNumeric(current) && isNumeric(value)) return +current - +value;
    // Nothing was entered, so there is nothing to compare with a number.
    if (current === "" && isNumeric(value)) return NaN;
    return String(current).localeCompare(String(value));
  };
  // A list holds whole items, a text contains parts of itself.
  const contains = (current: unknown) =>
    Array.isArray(current)
      ? includes(current, value)
      : String(current).includes(String(value));
  const isEmptyText = parentValue === "" || value === "";
  // With several values, one that matches is enough.
  const any = (test: (current: any) => boolean) =>
    Array.isArray(parentValue) ? parentValue.some(test) : test(parentValue);

  switch (condition) {
    case "equals":
      return any((current) => isSame(current, value));
    case "not_equals":
      return !any((current) => isSame(current, value));
    case "greater_than":
      return any((current) => compare(current) > 0);
    case "greater_than_or_equal":
      return any((current) => compare(current) >= 0);
    case "less_than":
      return any((current) => compare(current) < 0);
    case "less_than_or_equal":
      return any((current) => compare(current) <= 0);
    case "contains":
    case "not_contains": {
      const found =
        !isEmptyText &&
        (hasSeveral
          ? (parentValue as unknown[]).some(contains)
          : contains(parentValue));
      return found === (condition === "contains");
    }
    case "in":
      return Array.isArray(value) && any((current) => includes(value, current));
    case "not_in":
      return !(
        Array.isArray(value) && any((current) => includes(value, current))
      );
  }
};

export const isSingleCondition = (value: object): value is SingleCondition =>
  "dependsOn" in value && "condition" in value && "value" in value;

/**
 * Whether a condition holds, or undefined if that can't be told because a part
 * that matters is malformed: `not` must not turn a mistake into a yes.
 * Evaluation stops as soon as the result is certain, and `reads` receives the
 * fields that were looked at: no other one can change the result.
 */
export const evaluateCondition = (
  condition: unknown,
  values: Values,
  reads?: Reads
): boolean | undefined => {
  let left = MAX_CONDITIONS;

  const evaluate = (node: any): boolean | undefined => {
    if (!node || typeof node !== "object" || --left < 0) return;

    if (isSingleCondition(node)) {
      const { dependsOn } = node;
      const hasSeveral = Array.isArray(dependsOn);
      if (!hasSeveral && typeof dependsOn === "object") return;
      try {
        const parentValue = hasSeveral
          ? dependsOn.map((dep) => values[dep])
          : values[dependsOn];
        // Only now: a key that can't be looked up must not get into `reads`.
        if (reads) [dependsOn].flat().forEach((key) => reads.add(key));
        const result = compareValues(
          parentValue,
          node.condition,
          node.value,
          hasSeveral
        );
        // Nothing was entered yet, so no condition on it holds.
        return result && parentValue !== null && parentValue !== undefined;
      } catch {
        // JSON can hold objects that can't be turned into a text or a key, such
        // as {"toString": 1, "valueOf": 1}.
        return;
      }
    }

    const [name, another] = ["and", "or", "not"].filter((key) => key in node);
    if (!name || another) return;
    const parts = node[name];
    if (name === "not") {
      const result = evaluate(parts);
      return result === undefined ? result : !result;
    }
    if (!Array.isArray(parts) || !parts.length) return;
    // One of these decides the result, whatever the other parts are.
    const decisive = name === "or";
    let result: boolean | undefined = !decisive;
    for (const part of parts) {
      const holds = evaluate(part);
      if (holds === decisive) return holds;
      if (holds === undefined) result = holds;
    }
    return result;
  };

  return evaluate(condition);
};

/** The value of a prop that is true or false, or a condition for it. */
export const resolveCondition = <T>(
  value: T,
  values: Values,
  reads: Reads,
  ifMalformed: boolean
): T | boolean =>
  value && typeof value === "object"
    ? (evaluateCondition(value, values, reads) ?? ifMalformed)
    : value;
