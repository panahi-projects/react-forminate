export type FormValues = Record<string, unknown>;

/** Props every benchmark form implementation receives (see SPEC.md). */
export type BenchFormProps = {
  /** Call once per valid submit with the library's natural values object. */
  onSubmit: (values: FormValues) => void;
  /** Only used by the `large` form. */
  fieldCount?: number;
};

export const FORM_IDS = [
  "login",
  "signup",
  "contact",
  "shipping",
  "profile",
  "conditional",
  "dependent",
  "large",
] as const;
export type FormId = (typeof FORM_IDS)[number];

export const LIBS = ["forminate", "rhf", "formik"] as const;
export type Lib = (typeof LIBS)[number];
