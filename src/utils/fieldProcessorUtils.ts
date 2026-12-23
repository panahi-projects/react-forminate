import { PropertyProcessor } from "@/helpers/propertyProcessor";
import {
  FormDataCollectionType,
  FormFieldType,
  ProcessedFieldProps,
  SupportedTypes,
} from "@/types";
import { sameShape, shallowEqual } from "./globalUtils";

type Values = Record<string, SupportedTypes>;
type Handler = (...args: any[]) => unknown;
// The latest field behind the handlers of a processed one.
type Holder = { current: Record<string, any> };

export type ProcessedField<T extends FormFieldType = FormFieldType> = {
  source: T;
  values: Values;
  // Keys of the values the computed props depend on; undefined stands for all.
  reads: Set<string | undefined>;
  holders: Holder[];
  processed: ProcessedFieldProps<T>;
};

const isFresh = (
  entry: ProcessedField<any>,
  field: FormFieldType,
  values: Values
) => {
  if (!shallowEqual(entry.source as any, field as any)) return false;
  if (entry.values === values) return true;
  for (const key of entry.reads) {
    if (key === undefined || !Object.is(entry.values[key], values[key]))
      return false;
  }
  return true;
};

// Handlers that call whatever the latest field holds, so a schema built inline
// can replace its functions without the processed field changing.
const forwardHandlers = (
  handlers: Record<string, any>,
  latest: () => Record<string, any>,
  isHandler: (key: string) => boolean
) => {
  const forwarded = { ...handlers };
  for (const key in handlers) {
    if (typeof handlers[key] === "function" && isHandler(key))
      forwarded[key] = ((...args) => latest()[key]?.(...args)) as Handler;
  }
  return forwarded;
};

export class FieldProcessor {
  private static instance: FieldProcessor;
  // Per field object: two forms never share an entry, whatever their ids, and
  // an entry goes away with its schema.
  private cache = new WeakMap<object, ProcessedField<any>>();
  private constructor() {}

  public static getInstance(): FieldProcessor {
    if (!FieldProcessor.instance) {
      FieldProcessor.instance = new FieldProcessor();
    }
    return FieldProcessor.instance;
  }

  public process<T extends FormFieldType>(
    field: T,
    values: Values = {},
    formSchema: FormDataCollectionType
  ): ProcessedFieldProps<T> {
    let entry = this.cache.get(field);
    if (!entry || !isFresh(entry, field, values)) {
      // A copy, so that a field the app mutates in place is noticed.
      entry = this.compute({ ...field }, values, formSchema);
      this.cache.set(field, entry);
    }
    return entry.processed;
  }

  /** Whether a computed prop or condition of the field uses this value. */
  public readsValue(
    field: FormFieldType,
    key: string,
    values: Values,
    formSchema: FormDataCollectionType
  ): boolean {
    this.process(field, values, formSchema);
    const { reads } = this.cache.get(field)!;
    return reads.has(key) || reads.has(undefined);
  }

  /**
   * For a mounted field: the previous result as long as nothing in it changed,
   * apart from functions, which are kept current behind the same handlers.
   */
  public refresh<T extends FormFieldType>(
    previous: ProcessedField<T> | null,
    field: T,
    values: Values,
    formSchema: FormDataCollectionType
  ): ProcessedField<T> {
    if (previous && isFresh(previous, field, values)) return previous;
    const next = this.compute(field, values, formSchema, true);
    if (previous && sameShape(previous.processed, next.processed)) {
      previous.holders.forEach((holder, i) => {
        holder.current = next.holders[i].current;
      });
      next.holders = previous.holders;
      next.processed = previous.processed;
    }
    return next;
  }

  private compute<T extends FormFieldType>(
    field: T,
    values: Values,
    formSchema: FormDataCollectionType,
    forward = false
  ): ProcessedField<T> {
    const entry = {
      source: field,
      values,
      reads: new Set<string | undefined>(),
      holders: [] as Holder[],
    };
    const processed = this.processField(
      field,
      values,
      formSchema,
      entry.reads,
      forward ? entry.holders : undefined
    );
    // A visibility condition is evaluated on every render of the field.
    const { visibility } = processed as FormFieldType;
    if (visibility && typeof visibility === "object" && "value" in visibility)
      [visibility.dependsOn].flat().forEach((key) => entry.reads.add(key));
    return { ...entry, processed };
  }

  public processField<T extends FormFieldType>(
    field: T,
    values: Values,
    formSchema: FormDataCollectionType,
    reads: Set<string | undefined> = new Set(),
    holders?: Holder[]
  ): ProcessedFieldProps<T> {
    let processed: any = PropertyProcessor.processFieldProps(
      field,
      { fieldId: field.fieldId, values, fieldSchema: field, formSchema },
      reads
    );

    if (holders) {
      const holder: Holder = { current: field };
      holders.push(holder);
      processed = forwardHandlers(
        processed,
        () => holder.current,
        (key) => /^on[A-Z]/.test(key)
      );
      if (processed.events)
        processed.events = forwardHandlers(
          processed.events,
          () => holder.current.events ?? {},
          () => true
        );
    }

    // Nested fields are resolved along with their parent.
    if (field.fields?.length) {
      processed.fields = field.fields.map((nested) =>
        this.processField(nested, values, formSchema, reads, holders)
      );
    }

    return processed;
  }
}
