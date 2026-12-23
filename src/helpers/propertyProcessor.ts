import {
  ComputedValue,
  FieldPropContext,
  FormFieldType,
  ProcessedFieldProps,
} from "@/types";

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
];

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
  static process<T>(
    prop: T | ComputedValue<T>,
    context: FieldPropContext,
    reads: Reads
  ): T {
    const isFunction = typeof prop === "function";
    const isComputed =
      typeof (prop as Partial<ComputedValue<T>> | null)?.fn === "function";
    if (!isFunction && !isComputed) return prop as T;

    const { fn, dependsOn, defaultValue } = (
      isFunction ? { fn: prop } : prop
    ) as ComputedValue<T>;
    const run = (values: FieldPropContext["values"]) =>
      fn({ ...context, values });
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
        processed[key] = this.process(processed[key], context, reads);
    }
    return processed;
  }
}
