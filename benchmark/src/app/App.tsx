import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import type { BenchFormProps, FormId, FormValues, Lib } from "../bench-types";
import { FORM_IDS, LIBS } from "../bench-types";
import { snapshotValues } from "../harness/instrument";
import { getLoader, isFormId, isLib, LIB_LABEL, loadLibCss, spec } from "../harness/registry";
import { countLoc, expandForm } from "../harness/shared.mjs";
import "./app.css";
import { Code } from "./Code";

// Sources are only needed by the UI, which is itself a lazy chunk, so eager is fine here.
const sources = import.meta.glob<string>("../forms/*/{forminate,rhf,formik}.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
});

function sourceOf(formId: string, lib: string): string | undefined {
  return sources[`../forms/${formId}/${lib}.tsx`];
}

const LARGE_SIZES = [50, 200];

// --- routing ------------------------------------------------------------------------------------

type Route =
  | { page: "index" }
  | { page: "form"; formId: FormId; n: number; lib: Lib }
  | { page: "missing"; hash: string };

function parse(hash: string): Route {
  if (hash === "" || hash === "#" || hash === "#/") return { page: "index" };
  const m = /^#\/form\/([^/?]+)(?:\?(.*))?$/.exec(hash);
  if (m && isFormId(m[1])) {
    const q = new URLSearchParams(m[2] ?? "");
    const n = Number(q.get("n"));
    const lib = q.get("lib") ?? "";
    return {
      page: "form",
      formId: m[1],
      n: LARGE_SIZES.includes(n) ? n : 50,
      lib: isLib(lib) ? lib : "forminate",
    };
  }
  return { page: "missing", hash };
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return parse(hash);
}

// --- live forms ---------------------------------------------------------------------------------

const lazyCache = new Map<string, ComponentType<BenchFormProps>>();

function lazyForm(formId: FormId, lib: Lib) {
  const key = `${formId}/${lib}`;
  let C = lazyCache.get(key);
  if (!C) {
    const loader = getLoader(formId, lib)!;
    C = lazy(async () => {
      const [mod] = await Promise.all([loader(), loadLibCss(lib)]);
      return mod;
    });
    lazyCache.set(key, C);
  }
  return C;
}

class Boundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    return this.state.error ? (
      <p className="notice notice-error" role="alert">
        This implementation crashed: {this.state.error}
      </p>
    ) : (
      this.props.children
    );
  }
}

type Submitted = { at: string; values: unknown };

function LibPanel({
  formId,
  lib,
  n,
  submitted,
  onSubmitted,
}: {
  formId: FormId;
  lib: Lib;
  n: number;
  submitted: Submitted | undefined;
  onSubmitted: (lib: Lib, s: Submitted) => void;
}) {
  const onSubmit = useCallback(
    (values: FormValues) => onSubmitted(lib, { at: new Date().toLocaleTimeString(), values: snapshotValues(values) }),
    [lib, onSubmitted]
  );
  const source = sourceOf(formId, lib);
  if (!source || !getLoader(formId, lib)) {
    return (
      <p className="notice">
        Not implemented: there is no <code>src/forms/{formId}/{lib}.tsx</code>.
      </p>
    );
  }
  const Form = lazyForm(formId, lib);
  return (
    <div className="panel-grid">
      <section className="live" aria-label="Live form">
        <Boundary>
          <Suspense fallback={<p className="notice">Loading…</p>}>
            {/* Formik reads initialValues once, so a new field count needs a new instance. */}
            <Form key={n} onSubmit={onSubmit} fieldCount={formId === "large" ? n : undefined} />
          </Suspense>
        </Boundary>
      </section>
      <section className="side">
        <p>
          <strong>{countLoc(source)}</strong> LOC ·{" "}
          <a href={`#/run/${formId}/${lib}${formId === "large" ? `?n=${n}` : ""}`}>open the measurement page</a>
        </p>
        <h3>Last submitted values</h3>
        {submitted ? (
          <>
            <p className="muted">at {submitted.at}</p>
            <pre className="values">{JSON.stringify(submitted.values, null, 2)}</pre>
          </>
        ) : (
          <p className="muted">Nothing yet. onSubmit is only called for a valid submit.</p>
        )}
      </section>
      <details className="source" open>
        <summary>
          Source <code>src/forms/{formId}/{lib}.tsx</code>
        </summary>
        <Code source={source} label={`Source of the ${LIB_LABEL[lib]} ${formId} form`} />
      </details>
    </div>
  );
}

// --- pages --------------------------------------------------------------------------------------

function fieldCountLabel(formId: FormId) {
  if (formId === "large") return `${LARGE_SIZES.join(" / ")} (generated)`;
  const f = expandForm(spec, formId);
  const conditional = f?.fields.filter((x) => x.conditional).length ?? 0;
  return `${f?.fields.length ?? "?"}${conditional ? ` (${conditional} conditional)` : ""}`;
}

function IndexPage() {
  return (
    <main>
      <h2>Forms</h2>
      <p>
        Each form is written three times, once per library, to the same spec (<code>SPEC.md</code>). LOC counts
        non-blank, non-comment lines of the implementation file. Shared data (<code>dependent/data.ts</code>), types and
        <code> form.css</code> are not counted.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Form</th>
              <th scope="col">Fields</th>
              {LIBS.map((lib) => (
                <th scope="col" key={lib}>
                  {LIB_LABEL[lib]} LOC
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FORM_IDS.map((formId) => (
              <tr key={formId}>
                <th scope="row">
                  <a href={`#/form/${formId}`}>{spec.forms[formId]?.title ?? formId}</a> <code>{formId}</code>
                </th>
                <td>{fieldCountLabel(formId)}</td>
                {LIBS.map((lib) => {
                  const src = sourceOf(formId, lib);
                  return <td key={lib}>{src ? countLoc(src) : <span className="muted">not implemented</span>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

function formHash(formId: FormId, n: number, lib: Lib) {
  const q = new URLSearchParams();
  if (formId === "large") q.set("n", String(n));
  q.set("lib", lib);
  return `#/form/${formId}?${q}`;
}

function FormPage({ formId, n, lib }: { formId: FormId; n: number; lib: Lib }) {
  const title = spec.forms[formId]?.title ?? formId;
  const [submitted, setSubmitted] = useState<Partial<Record<Lib, Submitted>>>({});
  const onSubmitted = useCallback((l: Lib, s: Submitted) => setSubmitted((prev) => ({ ...prev, [l]: s })), []);
  const select = (l: Lib, focus: boolean) => {
    location.replace(formHash(formId, n, l));
    if (focus) document.getElementById(`tab-${l}`)?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const i = LIBS.indexOf(lib);
    const next =
      e.key === "ArrowRight" ? LIBS[(i + 1) % LIBS.length]
      : e.key === "ArrowLeft" ? LIBS[(i + LIBS.length - 1) % LIBS.length]
      : e.key === "Home" ? LIBS[0]
      : e.key === "End" ? LIBS[LIBS.length - 1]
      : null;
    if (!next) return;
    e.preventDefault();
    select(next, true);
  };
  return (
    <main>
      <h2>
        {title} <code>{formId}</code>
      </h2>
      {formId === "large" && (
        <p>
          <label htmlFor="large-n">Field count </label>
          <select id="large-n" value={n} onChange={(e) => location.replace(formHash(formId, Number(e.target.value), lib))}>
            {LARGE_SIZES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </p>
      )}
      <p className="muted">
        One library at a time: the three forms use the same field ids, so showing them together would give the page
        duplicate ids and mis-wired labels.
      </p>
      <div role="tablist" aria-label="Library" className="tabs" onKeyDown={onKeyDown}>
        {LIBS.map((l) => {
          const src = sourceOf(formId, l);
          return (
            <button
              key={l}
              type="button"
              role="tab"
              id={`tab-${l}`}
              aria-selected={l === lib}
              aria-controls="lib-panel"
              tabIndex={l === lib ? 0 : -1}
              onClick={() => select(l, false)}
            >
              {LIB_LABEL[l]} <span className="tab-loc">{src ? `${countLoc(src)} LOC` : "not implemented"}</span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="lib-panel" aria-labelledby={`tab-${lib}`} className="tabpanel">
        <LibPanel key={lib} formId={formId} lib={lib} n={n} submitted={submitted[lib]} onSubmitted={onSubmitted} />
      </div>
    </main>
  );
}

function App() {
  const route = useRoute();
  return (
    <div className="app">
      <header className="app-head">
        <h1>
          <a href="#/">react-forminate vs React Hook Form vs Formik</a>
        </h1>
        <p className="build">
          react-forminate build: <code>{import.meta.env.FORMINATE_BUILD}</code>
        </p>
      </header>
      {route.page === "index" && <IndexPage />}
      {route.page === "form" && <FormPage key={route.formId} formId={route.formId} n={route.n} lib={route.lib} />}
      {route.page === "missing" && (
        <main>
          <p className="notice">
            Unknown page <code>{route.hash}</code>. <a href="#/">All forms</a>
          </p>
        </main>
      )}
    </div>
  );
}

export function mountApp(container: HTMLElement) {
  createRoot(container).render(<App />);
}
