// One function per scenario. Each runs in a fresh browser context (fresh renderer, empty cache)
// opened by `runIsolated`, and returns { metrics, extra, findings } or throws.
import { checkErrorTexts, checkValues } from "./normalize.mjs";
import { median, quantile } from "./stats.mjs";

export const PROFILES = {
  none: { cpu: 1, network: null, label: "no throttling" },
  cpu4: { cpu: 4, network: null, label: "CPU 4x" },
  "cpu4-net": {
    cpu: 4,
    // Lighthouse's mobile values (150 ms RTT, 1.6 Mbps down, 750 kbps up), applied as DevTools
    // request-level throttling.
    network: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
    label: "CPU 4x + 150 ms / 1.6 Mbps",
  },
};

export const TYPING_DELAY_MS = 50;
export const TYPING_SETTLE_MS = 1000;
export const FILL_KEY_DELAY_MS = 10;

export class FatalError extends Error {
  name = "FatalError";
}
export class StepError extends Error {
  name = "StepError";
}

// --- page plumbing ------------------------------------------------------------------------------

export async function openSession(browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const logs = [];
  const consoleCount = { log: 0 };
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") logs.push(`${m.type()}: ${m.text().slice(0, 300)}`);
    // console.log/info/debug from page code. Chrome's own "[DOM] …" hints arrive as "verbose" and are ignored.
    else if (m.type() === "log" || m.type() === "info" || m.type() === "debug") consoleCount.log++;
  });
  page.on("pageerror", (e) => logs.push(`pageerror: ${e.message.slice(0, 300)}`));
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Performance.enable");
  return { context, page, cdp, logs, consoleCount };
}

export async function waitReady(page, timeout) {
  await page.waitForFunction(
    () => {
      const b = window.__bench;
      return !!b && (b.firstPaintAfterReadyAt !== null || b.fatal !== null);
    },
    null,
    { polling: 50, timeout }
  );
  const fatal = await page.evaluate(() => window.__bench.fatal);
  if (fatal) throw new FatalError(fatal);
}

export async function diag(page) {
  try {
    return await Promise.race([
      page.evaluate(() =>
        window.__bench
          ? window.__bench.diag()
          : { noBench: true, body: (document.body?.innerText ?? "").slice(0, 300) }
      ),
      new Promise((r) => setTimeout(() => r({ diagTimeout: true }), 3000)),
    ]);
  } catch (e) {
    return { diagError: String(e).slice(0, 200) };
  }
}

const sleep = (page, ms) => page.waitForTimeout(ms);

async function perfMetrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}

/** Main-thread time deltas (ms) from CDP Performance.getMetrics (wall-clock, includes throttling). */
function perfDelta(a, b) {
  const d = (k) => Math.round(((b[k] ?? 0) - (a[k] ?? 0)) * 1000 * 1000) / 1000;
  return {
    taskMs: d("TaskDuration"),
    scriptMs: d("ScriptDuration"),
    layoutMs: Math.round((d("LayoutDuration") + d("RecalcStyleDuration")) * 1000) / 1000,
  };
}

function sumRender(commits) {
  return Math.round(commits.reduce((s, c) => s + c.actualDuration, 0) * 1000) / 1000;
}

async function gotoAndWait(page, url, timeout) {
  await page.goto(url, { waitUntil: "commit", timeout });
  await waitReady(page, timeout);
}

// --- locating controls --------------------------------------------------------------------------

const ROOT = "#root";

export function textControl(page, id) {
  return page
    .locator(`${ROOT} :is(input, select, textarea)[id="${id}"]`)
    .or(page.locator(`${ROOT} :is(input, select, textarea)[name="${id}"]`))
    .first();
}

// RHF/Formik radios carry name=<fieldId>; react-forminate's carry no name and all share id=<fieldId>.
function radioControl(page, id, value) {
  return page
    .locator(`${ROOT} input[type="radio"][name="${id}"][value="${value}"]`)
    .or(page.locator(`${ROOT} input[type="radio"][id="${id}"][value="${value}"]`))
    .first();
}

function checkboxControl(page, id, value) {
  if (value === undefined) {
    return page
      .locator(`${ROOT} input[type="checkbox"][id="${id}"]`)
      .or(page.locator(`${ROOT} input[type="checkbox"][name="${id}"]`))
      .first();
  }
  return page
    .locator(`${ROOT} input[type="checkbox"][name="${id}"][value="${value}"]`)
    .or(page.locator(`${ROOT} input[type="checkbox"][id="${id}-item-${value}"]`))
    .or(page.locator(`${ROOT} input[type="checkbox"][value="${value}"]`))
    .first();
}

export function submitButton(page) {
  return page.locator(`${ROOT} :is(button[type="submit"], input[type="submit"])`).first();
}

/** Click a radio/checkbox like a user; if the native input itself is not clickable, click its label. */
async function clickToggle(loc, notes, what) {
  try {
    await loc.click({ timeout: 3000 });
  } catch {
    const label = loc.locator("xpath=ancestor::label[1]");
    await label.click({ timeout: 3000 });
    notes.push(`${what}: native input not clickable, clicked its <label>`);
  }
}

/** Performs one SPEC fill step with real input. Throws StepError when the UI does not allow it. */
export async function doStep(page, step, notes, findings) {
  const what = `${step.op} ${step.field}${step.value !== undefined ? `=${JSON.stringify(step.value)}` : ""}`;
  try {
    switch (step.op) {
      case "type": {
        const loc = textControl(page, step.field);
        await loc.click({ timeout: 5000 });
        await page.keyboard.type(step.value, { delay: FILL_KEY_DELAY_MS });
        return;
      }
      case "select": {
        const loc = textControl(page, step.field);
        await loc.focus({ timeout: 5000 });
        // Waits (up to the timeout) for the option to exist, e.g. dependent city options.
        await loc.selectOption(step.value, { timeout: 5000 });
        return;
      }
      case "radio":
        return await clickToggle(radioControl(page, step.field, step.value), notes, what);
      case "check":
        return await clickToggle(checkboxControl(page, step.field, step.value), notes, what);
      case "date": {
        // Real keyboard input into Chrome's date control: en-US segment order is MM DD YYYY.
        const loc = textControl(page, step.field);
        await loc.focus({ timeout: 5000 });
        const [y, m, d] = step.value.split("-");
        await page.keyboard.type(`${m}${d}${y}`, { delay: FILL_KEY_DELAY_MS });
        const got = await loc.inputValue();
        if (got !== step.value) {
          await loc.fill(step.value);
          notes.push(`${what}: keyboard entry gave ${JSON.stringify(got)}; used fill()`);
        }
        return;
      }
      case "expectValue": {
        const loc = textControl(page, step.field);
        const t0 = Date.now();
        let got = await loc.inputValue();
        while (got !== step.value && Date.now() - t0 < 2000) {
          await sleep(page, 50);
          got = await loc.inputValue();
        }
        if (got !== step.value) {
          findings.push({
            kind: "fill-step",
            step: what,
            why: step.why,
            expected: step.value,
            actual: got,
            waitedMs: Date.now() - t0,
          });
        } else if (Date.now() - t0 > 0) {
          notes.push(`${what}: DOM value matched after ${Date.now() - t0} ms`);
        }
        return;
      }
      default:
        throw new Error(`unknown op ${step.op}`);
    }
  } catch (e) {
    if (e instanceof StepError) throw e;
    throw new StepError(`${what}: ${String(e.message ?? e).split("\n")[0]}`);
  }
}

// --- scenarios ----------------------------------------------------------------------------------

export async function coldLoad({ session, url, profile, timeout, keepResources }) {
  const { page, cdp } = session;
  const p = PROFILES[profile];
  if (p.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
  if (p.network) {
    await cdp.send("Network.emulateNetworkConditions", { offline: false, ...p.network });
  }
  await gotoAndWait(page, url, timeout);
  // Keep the page a little longer so requests made after "ready" (idle-time preloading) are seen.
  // Only the run that feeds the bundle numbers needs it.
  if (keepResources) await sleep(page, 500);
  const r = await page.evaluate(() => {
    const b = window.__bench;
    const resources = performance
      .getEntriesByType("resource")
      .map((e) => ({
        path: new URL(e.name).pathname,
        start: e.startTime,
        end: e.responseEnd,
        encoded: e.encodedBodySize,
      }))
      .filter((e) => /\.(js|css)$/.test(e.path));
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    const toReady = b.commits.filter((c) => c.commitTime <= b.readyAt);
    return {
      readyAt: b.readyAt,
      paintAt: b.firstPaintAfterReadyAt,
      moduleLoadedAt: b.moduleLoadedAt,
      mountStartAt: b.mountStartAt,
      commitsToReady: toReady.length,
      renderToReady: toReady.reduce((s, c) => s + c.actualDuration, 0),
      fcp: fcp ? fcp.startTime : null,
      resources,
      resourceBufferFull: performance.getEntriesByType("resource").length >= 250,
    };
  });
  const beforeReady = r.resources.filter((x) => x.start <= r.readyAt).map((x) => x.path);
  const all = r.resources.map((x) => x.path);
  return {
    metrics: {
      readyMs: r.readyAt,
      paintMs: r.paintAt,
      moduleLoadedMs: r.moduleLoadedAt,
      mountToReadyMs: r.readyAt - r.mountStartAt,
      commitsToReady: r.commitsToReady,
      renderMsToReady: Math.round(r.renderToReady * 1000) / 1000,
      fcpMs: r.fcp,
      jsCssRequests: all.length,
      jsCssRequestsBeforeReady: beforeReady.length,
    },
    extra: keepResources
      ? { resourcesBeforeReady: beforeReady, resourcesAll: all, resourceBufferFull: r.resourceBufferFull }
      : undefined,
  };
}

export async function warmMount({ session, url, timeout, mounts = 10 }) {
  const { page } = session;
  await gotoAndWait(page, url, timeout);
  await sleep(page, 300);
  const samples = await page.evaluate(async (count) => {
    const b = window.__bench;
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    b.unmount();
    await pause(100);
    const out = [];
    for (let i = 0; i < count; i++) {
      const m = await b.mount();
      await pause(100);
      const t = performance.now();
      b.unmount();
      out.push({ ...m, unmount: performance.now() - t });
      await pause(50);
    }
    return out;
  }, mounts);
  const rest = samples.slice(1);
  return {
    metrics: {
      firstMountReadyMs: samples[0].ready,
      firstMountPaintMs: samples[0].paint,
      mountReadyMs: median(rest.map((s) => s.ready)),
      mountPaintMs: median(rest.map((s) => s.paint)),
      unmountMs: median(rest.map((s) => s.unmount)),
    },
    extra: { mounts: samples },
  };
}

export async function typing({ session, url, timeout, cpu, formSpec, text }) {
  const { page, cdp } = session;
  await gotoAndWait(page, url, timeout);
  await sleep(page, 300);
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const loc = textControl(page, formSpec.typingField);
  await loc.click({ timeout: 5000 });
  // Longer than react-forminate's 500 ms debounce, so focus-related work is over before we start.
  await sleep(page, 600);
  const mark = await page.evaluate(() => {
    const b = window.__bench;
    return { commits: b.commits.length, keys: b.keySamples.length, events: b.events.length, t: performance.now() };
  });
  const m0 = await perfMetrics(cdp);
  const c0 = session.consoleCount.log;
  await page.keyboard.type(text, { delay: TYPING_DELAY_MS });
  await sleep(page, TYPING_SETTLE_MS);
  const m1 = await perfMetrics(cdp);
  const d = await page.evaluate((mk) => {
    const b = window.__bench;
    return {
      commits: b.commits.slice(mk.commits),
      keys: b.keySamples.slice(mk.keys),
      events: b.events.slice(mk.events).filter((e) => e.startTime >= mk.t),
      t1: performance.now(),
    };
  }, mark);
  const value = await loc.inputValue();
  const keys = d.keys.filter((k) => k.key.length === 1);
  const lat = keys.filter((k) => k.paint !== null).map((k) => k.paint - k.t0);
  const task = keys.filter((k) => k.inputDone !== null).map((k) => k.inputDone - k.t0);
  const sorted = [...lat].sort((a, b) => a - b);
  const findings = [];
  if (value !== text) {
    findings.push({ kind: "typing-value", expected: text, actual: value });
  }
  if (keys.length !== text.length) {
    findings.push({ kind: "typing-keys", expected: text.length, measured: keys.length });
  }
  return {
    metrics: {
      keyLatencyMedianMs: quantile(sorted, 0.5),
      keyLatencyP95Ms: quantile(sorted, 0.95),
      keyInputTaskMedianMs: median(task),
      commits: d.commits.length,
      renderMs: sumRender(d.commits),
      eventTimingMaxMs: d.events.length ? Math.max(...d.events.map((e) => e.duration)) : 0,
      eventTimingOver16: d.events.length,
      ...perfDelta(m0, m1),
      consoleLogs: session.consoleCount.log - c0,
      keysMeasured: lat.length,
      deferredFrames: keys.reduce((s, k) => s + k.deferredFrames, 0),
    },
    extra: { latencies: lat, inputTask: task, events: d.events },
    findings,
  };
}

export async function emptySubmit({ session, url, timeout, formSpec }) {
  const { page, cdp } = session;
  await gotoAndWait(page, url, timeout);
  await sleep(page, 300);
  const expected = formSpec.emptySubmitErrors;
  const m0 = await perfMetrics(cdp);
  const c0 = session.consoleCount.log;
  await page.evaluate((n) => window.__bench.armSubmit(n), expected.length);
  await submitButton(page).click({ timeout: 5000 });
  const res = await page.evaluate((t) => window.__bench.submitResult(t), 5000);
  await sleep(page, 700);
  const m1 = await perfMetrics(cdp);
  const after = await page.evaluate((idx) => {
    const b = window.__bench;
    return { commits: b.commits.slice(idx), submitCount: b.submitCount, alerts: b.diag().alerts };
  }, res.commitIndex);
  const findings = [];
  const texts = checkErrorTexts(after.alerts, expected);
  if (!texts.pass) findings.push({ kind: "error-texts", missing: texts.missing, unexpected: texts.unexpected });
  if (after.submitCount > 0) findings.push({ kind: "submitted-when-empty", submitCount: after.submitCount });
  if (res.timedOut) {
    const err = new Error(
      `only ${res.alerts.length} of ${expected.length} expected errors visible 5 s after the click`
    );
    err.findings = findings;
    throw err;
  }
  if (res.clickAt === null) throw new Error("the click on submit was not observed in the page");
  return {
    metrics: {
      clickToErrorsMs: res.alertsAt - res.clickAt,
      clickToErrorsPaintMs: res.alertsPaintAt - res.clickAt,
      commits: after.commits.length,
      renderMs: sumRender(after.commits),
      ...perfDelta(m0, m1),
      consoleLogs: session.consoleCount.log - c0,
    },
    extra: { alerts: after.alerts },
    findings,
  };
}

export async function fillAndSubmit({ session, url, timeout, formSpec }) {
  const { page, cdp } = session;
  await gotoAndWait(page, url, timeout);
  await sleep(page, 300);
  const idx = await page.evaluate(() => window.__bench.commits.length);
  const m0 = await perfMetrics(cdp);
  const c0 = session.consoleCount.log;
  const t0 = Date.now();
  const notes = [];
  const findings = [];
  for (const step of formSpec.fill) await doStep(page, step, notes, findings);
  const before = await page.evaluate(() => window.__bench.submitCount);
  await submitButton(page).click({ timeout: 5000 });
  try {
    await page.waitForFunction((n) => window.__bench.submitCount > n, before, { polling: 20, timeout: 5000 });
  } catch {
    const d = await diag(page);
    const err = new StepError(`onSubmit was not called within 5 s of a valid fill (visible errors: ${JSON.stringify(d.alerts)})`);
    err.findings = [...findings, { kind: "no-submit", alerts: d.alerts }];
    throw err;
  }
  await sleep(page, 300);
  const m1 = await perfMetrics(cdp);
  const wallMs = Date.now() - t0;
  const r = await page.evaluate((i) => {
    const b = window.__bench;
    return {
      commits: b.commits.slice(i),
      submittedAt: b.submittedAt,
      clickAt: b.lastSubmitClickAt,
      values: b.submittedValues,
      submitCount: b.submitCount,
    };
  }, idx);
  const check = checkValues(r.values, formSpec);
  if (!check.pass) findings.push({ kind: "values", diffs: check.diffs });
  if (r.submitCount > 1) findings.push({ kind: "multiple-submits", submitCount: r.submitCount });
  return {
    metrics: {
      clickToSubmitMs: r.clickAt !== null ? r.submittedAt - r.clickAt : null,
      fillCommits: r.commits.length,
      fillRenderMs: sumRender(r.commits),
      ...Object.fromEntries(Object.entries(perfDelta(m0, m1)).map(([k, v]) => [`fill${k[0].toUpperCase()}${k.slice(1)}`, v])),
      fillWallMs: wallMs,
      fillConsoleLogs: session.consoleCount.log - c0,
      valuesPass: check.pass ? 1 : 0,
    },
    extra: { values: r.values, valueCheck: check, notes },
    findings,
  };
}

export async function memory({ session, url, timeout }) {
  const { page, cdp } = session;
  await gotoAndWait(page, url, timeout);
  await sleep(page, 500);
  await cdp.send("HeapProfiler.enable");
  await cdp.send("HeapProfiler.collectGarbage");
  await cdp.send("HeapProfiler.collectGarbage");
  const heap = await cdp.send("Runtime.getHeapUsage");
  const dom = await cdp.send("Memory.getDOMCounters");
  return {
    metrics: {
      heapUsedKB: Math.round((heap.usedSize / 1024) * 10) / 10,
      domNodes: dom.nodes,
      jsEventListeners: dom.jsEventListeners,
    },
  };
}

/** Behavioural checks from the spec that are not timed. */
export async function functionalChecks({ session, url, timeout, formSpec }) {
  const { page } = session;
  const results = [];
  for (const check of formSpec.checks ?? []) {
    await gotoAndWait(page, url, timeout);
    await sleep(page, 300);
    const notes = [];
    const findings = [];
    const out = { name: check.name, pass: true, details: {} };
    try {
      for (const step of check.steps) await doStep(page, step, notes, findings);
      await sleep(page, 700);
      if (check.expectControls !== undefined) {
        const n = await page.evaluate(() => window.__bench.diag().check.controls);
        out.details.controls = n;
        if (n !== check.expectControls) out.pass = false;
      }
      if (check.expectSelectOptionCount) {
        const { field, max } = check.expectSelectOptionCount;
        const n = await textControl(page, field).evaluate((el) => el.options.length);
        out.details.options = n;
        if (n > max) out.pass = false;
      }
      if (check.expectErrorsAfterSubmit) {
        const before = await page.evaluate(() => window.__bench.submitCount);
        await submitButton(page).click({ timeout: 5000 });
        await sleep(page, 1000);
        const d = await page.evaluate(() => ({ alerts: window.__bench.diag().alerts, n: window.__bench.submitCount }));
        const texts = checkErrorTexts(d.alerts, check.expectErrorsAfterSubmit);
        out.details.alerts = d.alerts;
        out.details.submitted = d.n > before;
        if (!texts.pass) {
          out.pass = false;
          out.details.missing = texts.missing;
          out.details.unexpected = texts.unexpected;
        }
        if (check.expectNoSubmit && d.n > before) out.pass = false;
      }
    } catch (e) {
      out.pass = false;
      out.details.error = String(e.message ?? e).split("\n")[0];
    }
    out.details.notes = notes;
    if (findings.length) out.details.findings = findings;
    results.push(out);
  }
  return {
    metrics: { checksPassed: results.filter((r) => r.pass).length, checks: results.length },
    extra: { checks: results },
    findings: results.filter((r) => !r.pass).map((r) => ({ kind: "check", name: r.name, details: r.details })),
  };
}
