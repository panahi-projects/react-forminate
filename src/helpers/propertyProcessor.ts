import {
  ComputedValue,
  FieldPropContext,
  FormFieldType,
  FunctionOrValue,
  ProcessedFieldProps,
} from "@/types";
import { resolveCondition } from "@/utils/conditionUtils";
import { isMarker, warnOnce } from "@/utils/globalUtils";

export const COMPUTED_PROPS = [
  "label",
  "required",
  "disabled",
  "visibility",
  "className",
  "options",
  "placeholder",
  "validation",
  "requiredMessage",
  "content",
  "text",
  "description",
  "labelClassName",
  "stepLocked",
];

// A computed prop that throws, or returns a promise (they are synchronous),
// counts as not set. Some are safer with a value: the form must not accept less
// than it may have to ask for, and without options a checkbox group would turn
// into a single checkbox. The list is always the same one: a new one would mean
// new options, which drop the selection.
const FALLBACKS: Record<string, unknown> = {
  required: true,
  visibility: true,
  "submit.disabled": true,
  stepLocked: true,
  options: [],
};

// These also take a condition. A malformed one must not let the form accept
// less than it should: a disabled field is not validated.
const IF_MALFORMED: Record<string, boolean> = {
  required: true,
  disabled: false,
};

// Rules say themselves that nobody gave them to parseSchema. The others are data
// that can hold anything.
const MAY_HOLD_MARKERS = /^(validation|_|meta|params|extra)/;

type Reads = Set<string | undefined>;

// Records which values a computed prop reads; undefined stands for all.
const trackReads = (values: FieldPropContext["values"], reads: Reads) => {
  const track =
    (name: "get" | "has") => (target: typeof values, key: string | symbol) => {
      if (typeof key === "string") reads.add(key);
      return Reflect[name](target, key);
    };
  return new Proxy(values, {
    get: track("get"),
    has: track("has"),
    ownKeys: (target) => {
      reads.add(undefined);
      return Reflect.ownKeys(target);
    },
  });
};

export function processProp<
  T,
  C extends Pick<FieldPropContext, "fieldId" | "values">,
>(prop: FunctionOrValue<T, C>, context: C, reads: Reads, name: string): T {
  const isFunction = typeof prop === "function";
  const isComputed =
    typeof (prop as Partial<ComputedValue<T, C>> | null)?.fn === "function";
  const isUnbound =
    !MAY_HOLD_MARKERS.test(name) &&
    [prop, (prop as Partial<ComputedValue<T, C>> | null)?.fn].some(isMarker);
  if (!isFunction && !isComputed && !isUnbound) return prop as T;

  const { fn, dependsOn, defaultValue } = (
    isFunction ? { fn: prop } : prop
  ) as ComputedValue<T, C>;
  const ignore = (problem: string, ...details: unknown[]): T => {
    warnOnce(
      `"${name}" of the field "${context.fieldId}" ${problem}, which is ignored.`,
      ...details
    );
    return defaultValue !== undefined ? defaultValue : (FALLBACKS[name] as T);
  };
  if (isUnbound) return ignore("needs parseSchema");
  const run = (values: FieldPropContext["values"]): T => {
    const result: any = fn({ ...context, values });
    if (typeof result?.then !== "function") return result;
    result.then(undefined, () => {}); // nobody else handles a rejection
    return ignore("returns a promise");
  };
  // What the schema declares is used as it is; otherwise the reads count.
  const declared = [dependsOn ?? []].flat();
  declared.forEach((key) => reads.add(key));
  try {
    if (declared.length) return run(context.values);
    try {
      return run(trackReads(context.values, reads));
    } catch (error: any) {
      // A stored function would only fail again, after as much work.
      if (error?.isFinal) throw error;
      // Not everything accepts a proxy (structuredClone does not).
      reads.add(undefined);
      return run(context.values);
    }
  } catch (error) {
    // Whatever value changes next may be what it needs, declared or not.
    reads.add(undefined);
    return ignore("throws an error", error);
  }
}

export function processFieldProps(
  field: FormFieldType,
  context: FieldPropContext,
  reads: Reads
): ProcessedFieldProps<FormFieldType> {
  const processed: any = { ...field };
  for (const key in processed)
    if (COMPUTED_PROPS.includes(key) || isMarker(processed[key]))
      processed[key] = processProp(processed[key], context, reads, key);
  for (const key in IF_MALFORMED)
    processed[key] = resolveCondition(
      processed[key],
      context.values,
      reads,
      IF_MALFORMED[key]
    );
  return processed;
}
