import { Component, Profiler, type ComponentType, type ProfilerOnRenderCallback, type ReactNode } from "react";
// Aliased to react-dom/profiling in vite.config.ts: in a production build <Profiler> only reports
// commits with the profiling build of react-dom.
import { createRoot, type Root } from "react-dom/client";
import type { BenchFormProps, FormValues } from "../bench-types";
import { getLoader, isFormId, isLib, loadLibCss, spec } from "./registry";
import { expandForm } from "./shared.mjs";
import {
  afterNextPaint,
  checkReady,
  installEventTiming,
  installKeyLatency,
  snapshotValues,
  SUBMIT_SELECTOR,
  visibleAlerts,
  watchReady,
  type Commit,
  type EventEntry,
  type KeySample,
} from "./instrument";

export type RunRoute = { formId: string; lib: string; n?: number };

type MountResult = { ready: number; paint: number };

type SubmitWatch = {
  expected: number;
  armedAt: number;
  commitIndex: number;
  clickAt: number | null;
  alertsAt: number | null;
  alertsPaintAt: number | null;
  alerts: string[];
};

export type Bench = {
  route: RunRoute;
  build: string;
  expectedControls: number;
  requireSubmit: boolean;
  fatal: string | null;
  errors: string[];
  navStartIsZero: true;
  moduleRequestedAt: number;
  moduleLoadedAt: number | null;
  mountStartAt: number | null;
  readyAt: number | null;
  firstPaintAfterReadyAt: number | null;
  commits: Commit[];
  keyLatency: number[];
  keySamples: KeySample[];
  events: EventEntry[];
  lastSubmitClickAt: number | null;
  submittedAt: number | null;
  submitCount: number;
  submittedValues: unknown;
  mounted: boolean;
  mount(): Promise<MountResult>;
  unmount(): void;
  armSubmit(expectedAlerts: number): void;
  submitResult(timeoutMs: number): Promise<SubmitWatch & { timedOut: boolean }>;
  diag(): Record<string, unknown>;
};

declare global {
  interface Window {
    __bench: Bench;
  }
}

class Boundary extends Component<{ onError: (e: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  render() {
    return this.state.failed ? <p role="status">Render error (see window.__bench.fatal)</p> : this.props.children;
  }
}

export function parseRunHash(hash: string): RunRoute | null {
  const m = /^#\/run\/([^/?]+)(?:\/([^/?]+))?(?:\?(.*))?$/.exec(hash);
  if (!m) return null;
  const params = new URLSearchParams(m[3] ?? "");
  const n = params.get("n");
  return { formId: m[1], lib: m[2] ?? "", n: n ? Number(n) : undefined };
}

export async function startRun(route: RunRoute, container: HTMLElement) {
  const isBlank = route.formId === "blank";
  const formSpec = isBlank ? null : expandForm(spec, route.formId, route.n);
  const bench: Bench = {
    route,
    build: import.meta.env.FORMINATE_BUILD,
    expectedControls: formSpec?.controls ?? 0,
    requireSubmit: !isBlank,
    fatal: null,
    errors: [],
    navStartIsZero: true,
    moduleRequestedAt: performance.now(),
    moduleLoadedAt: null,
    mountStartAt: null,
    readyAt: null,
    firstPaintAfterReadyAt: null,
    commits: [],
    keyLatency: [],
    keySamples: [],
    events: [],
    lastSubmitClickAt: null,
    submittedAt: null,
    submitCount: 0,
    submittedValues: null,
    mounted: false,
    mount: () => Promise.reject(new Error("not ready")),
    unmount: () => {},
    armSubmit: () => {},
    submitResult: () => Promise.reject(new Error("not armed")),
    diag: () => ({}),
  };
  window.__bench = bench;

  window.addEventListener("error", (e) => bench.errors.push(String(e.message)));
  window.addEventListener("unhandledrejection", (e) => bench.errors.push(`unhandledrejection: ${String(e.reason)}`));
  installKeyLatency(bench.keySamples, bench.keyLatency);
  installEventTiming(bench.events);
  document.addEventListener(
    "click",
    (e) => {
      if ((e.target as Element | null)?.closest?.(SUBMIT_SELECTOR)) bench.lastSubmitClickAt = e.timeStamp;
    },
    true
  );

  bench.diag = () => ({
    fatal: bench.fatal,
    errors: bench.errors.slice(0, 10),
    moduleLoadedAt: bench.moduleLoadedAt,
    readyAt: bench.readyAt,
    commits: bench.commits.length,
    check: checkReady(container, bench.expectedControls, bench.requireSubmit),
    alerts: visibleAlerts(container),
    loadingOverlay: !!container.querySelector(".form-loading-overlay"),
    ariaBusy: container.querySelector("form")?.getAttribute("aria-busy") ?? null,
  });

  let FormComponent: ComponentType<BenchFormProps> | null = null;
  if (!isBlank) {
    if (!formSpec || !isFormId(route.formId) || !isLib(route.lib)) {
      bench.fatal = `unknown route ${route.formId}/${route.lib}`;
      container.textContent = bench.fatal;
      return;
    }
    const loader = getLoader(route.formId, route.lib);
    if (!loader) {
      bench.fatal = "not-implemented";
      container.textContent = `${route.formId}/${route.lib}: not implemented`;
      return;
    }
    try {
      // The implementation chunk (with its own CSS imports) and the library's app-level CSS load in
      // parallel; the form renders once both are in, as it would with the CSS linked in <head>.
      const [mod] = await Promise.all([loader(), loadLibCss(route.lib)]);
      FormComponent = mod.default;
    } catch (e) {
      bench.fatal = `load-error: ${String(e)}`;
      container.textContent = bench.fatal;
      return;
    }
  }
  bench.moduleLoadedAt = performance.now();

  const onRender: ProfilerOnRenderCallback = (_id, phase, actualDuration, baseDuration, startTime, commitTime) => {
    bench.commits.push({ phase, actualDuration, baseDuration, startTime, commitTime });
  };
  const onSubmit = (values: FormValues) => {
    const t = performance.now();
    bench.submittedAt = t;
    bench.submitCount++;
    bench.submittedValues = snapshotValues(values);
  };
  const onError = (e: unknown) => {
    bench.fatal = `render-error: ${e instanceof Error ? e.message : String(e)}`;
  };

  let root: Root | null = null;
  bench.mount = () =>
    new Promise<MountResult>((resolve) => {
      if (root) throw new Error("already mounted");
      const t0 = performance.now();
      bench.mountStartAt = t0;
      watchReady(container, bench.expectedControls, bench.requireSubmit, (readyAt) => {
        afterNextPaint((paintAt) => resolve({ ready: readyAt - t0, paint: paintAt - t0 }));
        if (bench.readyAt === null) {
          bench.readyAt = readyAt;
          afterNextPaint((paintAt) => {
            bench.firstPaintAfterReadyAt = paintAt;
          });
        }
      });
      root = createRoot(container);
      bench.mounted = true;
      root.render(
        <Boundary onError={onError}>
          <Profiler id="bench" onRender={onRender}>
            {FormComponent ? (
              <FormComponent onSubmit={onSubmit} fieldCount={formSpec?.n} />
            ) : (
              <div data-bench-blank="" />
            )}
          </Profiler>
        </Boundary>
      );
    });
  bench.unmount = () => {
    root?.unmount();
    root = null;
    bench.mounted = false;
  };

  // Empty-submit watch: armed before the runner's real click; resolves once `expected` visible,
  // non-empty [role="alert"] elements exist and the next frame after that has been produced.
  let watch: SubmitWatch | null = null;
  let watchMo: MutationObserver | null = null;
  let notify: (() => void) | null = null;
  bench.armSubmit = (expected) => {
    watchMo?.disconnect();
    const w: SubmitWatch = {
      expected,
      armedAt: performance.now(),
      commitIndex: bench.commits.length,
      clickAt: null,
      alertsAt: null,
      alertsPaintAt: null,
      alerts: [],
    };
    watch = w;
    notify = null;
    bench.lastSubmitClickAt = null;
    const mo = new MutationObserver(() => {
      const alerts = visibleAlerts(container);
      if (alerts.length < expected || w.alertsAt !== null) return;
      w.alertsAt = performance.now();
      w.alerts = alerts;
      mo.disconnect();
      afterNextPaint((t) => {
        w.alertsPaintAt = t;
        notify?.();
      });
    });
    mo.observe(container, { childList: true, subtree: true, attributes: true, characterData: true });
    watchMo = mo;
  };
  bench.submitResult = (timeoutMs) =>
    new Promise((resolve, reject) => {
      const w = watch;
      if (!w) return reject(new Error("not armed"));
      const finish = (timedOut: boolean) => {
        notify = null;
        watchMo?.disconnect();
        w.clickAt = bench.lastSubmitClickAt;
        if (timedOut) w.alerts = visibleAlerts(container);
        resolve({ ...w, timedOut });
      };
      if (w.alertsPaintAt !== null) return finish(false);
      const timer = setTimeout(() => finish(true), timeoutMs);
      notify = () => {
        clearTimeout(timer);
        finish(false);
      };
    });

  await bench.mount();
}
