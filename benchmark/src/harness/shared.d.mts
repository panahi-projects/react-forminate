export type FieldSpec = {
  id: string;
  label: string;
  type: string;
  options?: string[];
  conditional?: boolean;
};

export type FillStep = {
  op: "type" | "select" | "radio" | "check" | "date" | "expectValue";
  field: string;
  value?: string;
  why?: string;
};

export type FormSpec = {
  title: string;
  generated?: boolean;
  defaultN?: number;
  benchN?: number[];
  fields?: FieldSpec[];
  controls?: number;
  emptySubmitErrors?: string[];
  typingField?: string;
  fill?: FillStep[];
  expected?: Record<string, unknown>;
};

export type ExpandedFormSpec = Required<
  Pick<FormSpec, "fields" | "controls" | "emptySubmitErrors" | "typingField" | "fill" | "expected">
> &
  FormSpec & { n: number | undefined };

export type BenchSpec = {
  typingText: string;
  forms: Record<string, FormSpec>;
  largeTemplate: { fieldId: string; label: string; requiredMessage: string; value: string };
};

export function countLoc(source: string): number;
export function expandForm(spec: BenchSpec, formId: string, n?: number): ExpandedFormSpec | null;
