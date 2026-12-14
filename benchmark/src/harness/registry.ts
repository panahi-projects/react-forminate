import type { ComponentType } from "react";
import type { BenchFormProps, FormId, Lib } from "../bench-types";
import { FORM_IDS, LIBS } from "../bench-types";
import type { BenchSpec } from "./shared.mjs";
import specJson from "./spec.json";

export const spec = specJson as unknown as BenchSpec;

type FormModule = { default: ComponentType<BenchFormProps> };
type Loader = () => Promise<FormModule>;

// Discovered from the folder structure: a missing file is simply absent from this map.
// Lazy (not eager), so every implementation is its own chunk and nothing loads until asked for.
const modules = import.meta.glob<FormModule>("../forms/*/{forminate,rhf,formik}.tsx");

function keyOf(formId: string, lib: string) {
  return `../forms/${formId}/${lib}.tsx`;
}

export function getLoader(formId: string, lib: string): Loader | undefined {
  return modules[keyOf(formId, lib)];
}

export function isImplemented(formId: FormId, lib: Lib) {
  return keyOf(formId, lib) in modules;
}

export function isFormId(x: string): x is FormId {
  return (FORM_IDS as readonly string[]).includes(x);
}

export function isLib(x: string): x is Lib {
  return (LIBS as readonly string[]).includes(x);
}

/**
 * react-forminate's default CSS, which a consumer imports once at the app level, so the harness
 * loads it for forminate runs. The RHF and Formik files import `../form.css` themselves; that
 * import is part of the implementation and arrives with its chunk, so nothing is loaded here.
 */
export function loadLibCss(lib: Lib): Promise<unknown> {
  return lib === "forminate" ? import("react-forminate/style.css") : Promise.resolve();
}

export const LIB_LABEL: Record<Lib, string> = {
  forminate: "react-forminate",
  rhf: "React Hook Form",
  formik: "Formik",
};
