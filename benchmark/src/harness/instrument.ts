// In-page measurement primitives. Nothing here imports React or a form library, so the same code
// (and the same overhead) runs for every variant, including the blank baseline.

export type Commit = {
  phase: "mount" | "update" | "nested-update";
  actualDuration: number;
  baseDuration: number;
  startTime: number;
  commitTime: number;
};

/** One keystroke. All times are performance.now() milliseconds since navigation start. */
export type KeySample = {
  key: string;
  /** keydown Event.timeStamp: when the browser created the event (includes input delay). */
  t0: number;
  /** When our capture-phase keydown listener ran. */
  handlerAt: number;
  /** When the matching `input` event reached our capture listener (null for non-text keys). */
  inputAt: number | null;
  /** MessageChannel task posted from the `input` listener: input task (and its microtasks) done. */
  inputDone: number | null;
  /** rAF after the keystroke, then a MessageChannel task: the frame that shows it was produced. */
  paint: number | null;
  /** How many frames we had to wait for the `input` event to be processed (0 is normal). */
  deferredFrames: number;
};

export type EventEntry = {
  name: string;
  startTime: number;
  duration: number;
  processingStart: number;
  processingEnd: number;
  interactionId: number;
};

export const CONTROL_SELECTOR =
  'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea';
export const SUBMIT_SELECTOR = 'button[type="submit"], input[type="submit"]';

// --- next paint -----------------------------------------------------------------------------------

const channel = new MessageChannel();
const queue: Array<(t: number) => void> = [];
channel.port1.onmessage = () => {
  const cb = queue.shift();
  cb?.(performance.now());
};

/** Runs `cb` in a fresh task (MessageChannel), after the current task and its microtasks. */
export function postTask(cb: (t: number) => void) {
  queue.push(cb);
  channel.port2.postMessage(null);
}

/**
 * rAF, then a MessageChannel task. rAF callbacks run just before the frame's style/layout/paint;
 * the task posted from there runs after that frame has been produced. This is the usual
 * "next paint" approximation; it does not see the GPU/compositor part of presentation.
 */
export function afterNextPaint(cb: (t: number) => void) {
  requestAnimationFrame(() => postTask(cb));
}

// --- visibility -------------------------------------------------------------------------------------

const VIS = { opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true };

/** Visible to a user: rendered, non-zero box, and no ancestor (or self) with opacity 0 / visibility hidden. */
export function isShown(el: Element) {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  return el.checkVisibility(VIS);
}

/**
 * For controls: checks the parent instead of the element, so a library that styles native
 * radios/checkboxes as opacity 0 behind a custom box is still "shown" while the gate it sits
 * in (react-forminate's opacity: 0 wrapper) is not.
 */
export function isControlShown(el: Element) {
  const p = el.parentElement;
  return !!p && p.checkVisibility(VIS);
}

export type ReadyCheck = {
  controls: number;
  expected: number;
  submitPresent: boolean;
  submitShown: boolean;
  controlsShown: boolean;
  ready: boolean;
};

export function checkReady(root: Element, expectedControls: number, requireSubmit: boolean): ReadyCheck {
  const controls = root.querySelectorAll(CONTROL_SELECTOR);
  const res: ReadyCheck = {
    controls: controls.length,
    expected: expectedControls,
    submitPresent: false,
    submitShown: false,
    controlsShown: false,
    ready: false,
  };
  if (controls.length < expectedControls) return res;
  const submit = root.querySelector(SUBMIT_SELECTOR);
  res.submitPresent = !!submit;
  if (requireSubmit && !submit) return res;
  // Only now touch computed style (it forces a style recalc, which we keep to the final check).
  res.submitShown = !!submit && isShown(submit);
  if (requireSubmit && !res.submitShown) return res;
  res.controlsShown =
    controls.length === 0 ||
    (isControlShown(controls[0]) && isControlShown(controls[controls.length - 1]));
  res.ready = res.controlsShown;
  return res;
}

/**
 * Calls `onReady(t)` (t = performance.now() inside the MutationObserver callback) the first time the
 * form is ready for the user. MutationObserver callbacks run as a microtask right after the DOM
 * change, so `t` is taken in the same task as React's commit, before the browser paints.
 */
export function watchReady(
  root: Element,
  expectedControls: number,
  requireSubmit: boolean,
  onReady: (t: number) => void
) {
  let done = false;
  const mo = new MutationObserver(() => {
    if (done) return;
    if (checkReady(root, expectedControls, requireSubmit).ready) {
      done = true;
      const t = performance.now();
      mo.disconnect();
      onReady(t);
    }
  });
  mo.observe(root, { childList: true, subtree: true, attributes: true });
  return () => {
    done = true;
    mo.disconnect();
  };
}

/** Visible, non-empty `[role="alert"]` texts in DOM order. */
export function visibleAlerts(root: Element) {
  const out: string[] = [];
  root.querySelectorAll('[role="alert"]').forEach((el) => {
    const text = (el.textContent ?? "").trim();
    if (text && isShown(el)) out.push(text);
  });
  return out;
}

// --- input latency ----------------------------------------------------------------------------------

export function installKeyLatency(samples: KeySample[], latency: number[]) {
  let current: KeySample | null = null;
  document.addEventListener(
    "keydown",
    (e) => {
      const s: KeySample = {
        key: e.key,
        t0: e.timeStamp,
        handlerAt: performance.now(),
        inputAt: null,
        inputDone: null,
        paint: null,
        deferredFrames: 0,
      };
      samples.push(s);
      current = s;
      const target = e.target as HTMLElement | null;
      const expectsInput =
        e.key.length === 1 &&
        !e.ctrlKey &&
        !e.metaKey &&
        !!target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const onFrame = () => {
        // A frame produced before the keystroke's `input` event was processed does not show it.
        if (expectsInput && s.inputAt === null && s.deferredFrames < 3) {
          s.deferredFrames++;
          requestAnimationFrame(onFrame);
          return;
        }
        postTask((t) => {
          s.paint = t;
          latency.push(t - s.t0);
        });
      };
      requestAnimationFrame(onFrame);
    },
    true
  );
  document.addEventListener(
    "input",
    () => {
      const s = current;
      if (!s || s.inputAt !== null) return;
      s.inputAt = performance.now();
      postTask((t) => {
        s.inputDone = t;
      });
    },
    true
  );
}

export function installEventTiming(entries: EventEntry[]) {
  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries() as PerformanceEventTiming[]) {
        entries.push({
          name: e.name,
          startTime: e.startTime,
          duration: e.duration,
          processingStart: e.processingStart,
          processingEnd: e.processingEnd,
          interactionId: (e as PerformanceEventTiming & { interactionId?: number }).interactionId ?? 0,
        });
      }
    });
    po.observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
  } catch {
    // Event Timing unsupported: the runner reports an empty list.
  }
}

// --- values -----------------------------------------------------------------------------------------

/** JSON-safe snapshot of whatever the library passed to onSubmit, keeping type hints. */
export function snapshotValues(values: unknown): unknown {
  const seen = new WeakSet<object>();
  const walk = (v: unknown): unknown => {
    if (v instanceof Date) return { $type: "Date", iso: isNaN(v.getTime()) ? null : v.toISOString() };
    if (typeof File !== "undefined" && v instanceof File) return { $type: "File", name: v.name };
    if (typeof v === "function") return { $type: "function" };
    if (typeof v === "undefined") return { $type: "undefined" };
    if (typeof v === "bigint") return v.toString();
    if (v && typeof v === "object") {
      if (seen.has(v)) return { $type: "circular" };
      seen.add(v);
      if (Array.isArray(v)) return v.map(walk);
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    }
    return v;
  };
  return walk(values);
}
