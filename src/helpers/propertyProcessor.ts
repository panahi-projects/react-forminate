import {
  ComputedValue,
  FieldPropContext,
  FormFieldType,
  FunctionOrValue,
  ProcessedFieldProps,
} from "@/types";
import { resolveCondition } from "@/utils/conditionUtils";
import { warnOnce } from "@/utils/globalUtils";

const COMPUTED_PROPS = [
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
];

// Computed props are synchronous, so one that returns a promise counts as not
// set. Some are safer with a value: the form must not accept less than it may
// have to ask for, and without options a checkbox group would turn into a
// single checkbox. The list is always the same one: a new one would mean new
// options, which drop the selection.
const INSTEAD_OF_PROMISE: Record<string, unknown> = {
  required: true,
  "submit.disabled": true,
  options: [],
};

// These also take a condition. A malformed one must not let the form accept
// less than it should: a disabled field is not validated.
const IF_MALFORMED: Record<string, boolean> = {
  required: true,
  disabled: false,
};

type Reads = Set<string | undefined>;

// Records which values a computed prop reads; undefined stands for all.
const trackReads = (values: FieldPropContext["values"], reads: Reads) =>
  new Proxy(values, {
    get: (target, key) => {
      if (typeof key === "string") reads.add(key);
      return target[key as string];
    },
    has: (target, key) => {
      if (typeof key === "string") reads.add(key);
      return key in target;
    },
    ownKeys: (target) => {
      reads.add(undefined);
      return Reflect.ownKeys(target);
    },
  });

export class PropertyProcessor {
  static process<T, C extends Pick<FieldPropContext, "fieldId" | "values">>(
    prop: FunctionOrValue<T, C>,
    context: C,
    reads: Reads,
    name: string
  ): T {
    const isFunction = typeof prop === "function";
    const isComputed =
      typeof (prop as Partial<ComputedValue<T, C>> | null)?.fn === "function";
    if (!isFunction && !isComputed) return prop as T;

    const { fn, dependsOn, defaultValue } = (
      isFunction ? { fn: prop } : prop
    ) as ComputedValue<T, C>;
    const run = (values: FieldPropContext["values"]): T => {
      const result: any = fn({ ...context, values });
      if (typeof result?.then !== "function") return result;
      result.then(undefined, () => {}); // nobody else handles a rejection
      warnOnce(
        `"${name}" of the field "${context.fieldId}" returns a promise, which is ignored.`
      );
      return defaultValue !== undefined
        ? defaultValue
        : (INSTEAD_OF_PROMISE[name] as T);
    };
    // What the schema declares is used as it is; otherwise the reads count.
    const declared = [dependsOn ?? []].flat();
    declared.forEach((key) => reads.add(key));
    try {
      if (declared.length) return run(context.values);
      try {
        return run(trackReads(context.values, reads));
      } catch {
        // Not everything accepts a proxy (structuredClone does not).
        reads.add(undefined);
        return run(context.values);
      }
    } catch (error) {
      if (isFunction) return prop as T;
      if (defaultValue !== undefined) return defaultValue;
      throw error;
    }
  }

  static processFieldProps(
    field: FormFieldType,
    context: FieldPropContext,
    reads: Reads
  ): ProcessedFieldProps<FormFieldType> {
    const processed: any = { ...field };
    for (const key of COMPUTED_PROPS) {
      if (key in processed)
        processed[key] = this.process(processed[key], context, reads, key);
      if (key in IF_MALFORMED)
        processed[key] = resolveCondition(
          processed[key],
          context.values,
          reads,
          IF_MALFORMED[key]
        );
    }
    return processed;
  }
}
