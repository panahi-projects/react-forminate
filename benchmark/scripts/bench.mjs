#!/usr/bin/env node
// Benchmark runner: react-forminate (local dist and npm beta.15) vs React Hook Form vs Formik.
// Prerequisite: `npm run build` (produces dist/ and dist-npm/). See README.md for what every
// metric means. Usage: node scripts/bench.mjs [--quick] [--runs N] [--forms a,b] [--variants a,b]
//                                             [--scenarios a,b] [--profiles a,b] [--seed N]
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import spec from "../src/harness/spec.json" with { type: "json" };
import { expandForm } from "../src/harness/shared.mjs";
import { isFormSource, readManifest, sumSizes } from "./lib/bundle.mjs";
import { collectEnv, endEnv } from "./lib/env.mjs";
import {
  coldLoad,
  diag,
  emptySubmit,
  fillAndSubmit,
  functionalChecks,
  memory,
  openSession,
  PROFILES,
  TYPING_DELAY_MS,
  TYPING_SETTLE_MS,
  FILL_KEY_DELAY_MS,
  typing,
  warmMount,
} from "./lib/scenarios.mjs";
import { startPreview } from "./lib/server.mjs";
import { compare, median, seeded, shuffle, summarize } from "./lib/stats.mjs";

const benchDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// --- options ------------------------------------------------------------------------------------

const { values: opt } = parseArgs({
  options: {
    runs: { type: "string" },
    // Fewer runs for the slowest cells. Keys: a scenario (`cold:cpu4-net`) or `scenario/cell` (`fill/large@200`).
    "runs-for": { type: "string", default: "cold:cpu4-net=5,fill/large@200=5" },
    warmup: { type: "string", default: "1" },
    quick: { type: "boolean", default: false },
    forms: { type: "string" },
    variants: { type: "string" },
    scenarios: { type: "string" },
    profiles: { type: "string" },
    "typing-cpu": { type: "string", default: "1,4" },
    large: { type: "string" },
    seed: { type: "string" },
    chrome: { type: "string", default: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" },
    out: { type: "string", default: path.join(benchDir, "results") },
    "allow-stale": { type: "boolean", default: false },
    // Variants not measured in a scenario: `fill=forminate-npm,memory=forminate-npm` (scenario kind or key).
    "skip-variants": { type: "string", default: "" },
    // Continue an earlier run: take the samples of the listed (complete) scenarios from that results file.
    resume: { type: "string" },
    keep: { type: "string" },
    help: { type: "boolean", default: false },
  },
});

if (opt.help) {
  console.log(`node scripts/bench.mjs [options]
  --runs N            measured runs per cell (default 10; --quick = 2)
  --runs-for k=N,…    per-scenario or per-scenario/cell run counts, capped at --runs
                      (default "cold:cpu4-net=5,fill/large@200=5")
  --warmup N          discarded warm-up runs per cell (default 1)
  --quick             runs=2, for a smoke test (no verdicts are drawn below 5 runs)
  --forms a,b         ${Object.keys(spec.forms).join(",")}
  --large 50,200      field counts for the large form (default 50,200)
  --variants a,b      forminate,forminate-npm,rhf,formik
  --scenarios a,b     cold,warm,typing,submit,fill,memory,checks
  --profiles a,b      cold-load profiles: ${Object.keys(PROFILES).join(",")}
  --typing-cpu 1,4    CPU throttling rates for the typing scenario
  --seed N            seed for the per-round variant order
  --skip-variants s=v+v,…  variants not measured in a scenario (kind or key), e.g. fill=forminate-npm
  --resume FILE --keep k,…  reuse the samples of the listed scenario keys (e.g. cold:none,warm,typing:cpu1)
                      from an earlier results file of the same builds, and measure only the other scenarios;
                      the output is one results file covering both sessions (meta.sessions)
  --allow-stale       run even if dist/ looks older than the sources`);
  process.exit(0);
}

const list = (s, all) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : all);
const RUNS = opt.runs ? Number(opt.runs) : opt.quick ? 2 : 10;
const RUNS_FOR = Object.fromEntries(
  list(opt["runs-for"], []).map((kv) => {
    const [k, v] = kv.split("=");
    return [k.trim(), Number(v)];
  })
);
/** Measured runs for a scenario × cell: an override (never more than --runs) or --runs. */
const runsFor = (scenarioKey, cellKey) => Math.min(RUNS, RUNS_FOR[`${scenarioKey}/${cellKey}`] ?? RUNS_FOR[scenarioKey] ?? RUNS);
const WARMUP = Number(opt.warmup);
const SKIP = {};
for (const kv of list(opt["skip-variants"], [])) {
  const [k, v] = kv.split("=");
  SKIP[k.trim()] = (v ?? "").split("+").map((x) => x.trim()).filter(Boolean);
}
const skipped = (sc, v) => (SKIP[sc.key] ?? SKIP[sc.kind] ?? []).includes(v.id);
const SEED = opt.seed ? Number(opt.seed) : Math.floor(Math.random() * 2 ** 31);
const rng = seeded(SEED);

const ALL_VARIANTS = {
  forminate: { id: "forminate", lib: "forminate", build: "local" },
  "forminate-npm": { id: "forminate-npm", lib: "forminate", build: "npm" },
  rhf: { id: "rhf", lib: "rhf", build: "local" },
  formik: { id: "formik", lib: "formik", build: "local" },
};
const BLANK = { local: { id: "blank", lib: "", build: "local" }, npm: { id: "blank-npm", lib: "", build: "npm" } };
const variants = list(opt.variants, Object.keys(ALL_VARIANTS)).map((v) => {
  if (!ALL_VARIANTS[v]) throw new Error(`unknown variant ${v}`);
  return ALL_VARIANTS[v];
});
const builds = [...new Set(variants.map((v) => v.build))];
const PORTS = { local: 5310, npm: 5311 };
const DIST = { local: path.join(benchDir, "dist"), npm: path.join(benchDir, "dist-npm") };

const formIds = list(opt.forms, Object.keys(spec.forms));
const largeNs = list(opt.large, (spec.forms.large.benchN ?? [50]).map(String)).map(Number);
const cells = [];
for (const formId of formIds) {
  if (!spec.forms[formId]) throw new Error(`unknown form ${formId}`);
  if (spec.forms[formId].generated) {
    for (const n of largeNs) cells.push({ key: `${formId}@${n}`, formId, n, spec: expandForm(spec, formId, n) });
  } else cells.push({ key: formId, formId, n: undefined, spec: expandForm(spec, formId) });
}
const blankCell = { key: "blank", formId: "blank", blank: true };

const profiles = list(opt.profiles, Object.keys(PROFILES));
const typingCpus = list(opt["typing-cpu"], ["1", "4"]).map(Number);
const scenarioKinds = list(opt.scenarios, ["cold", "warm", "typing", "submit", "fill", "memory", "checks"]);

const TIMEOUTS = { none: 20000, cpu4: 40000, "cpu4-net": 90000 };
const SCENARIOS = [];
for (const kind of scenarioKinds) {
  if (kind === "cold") {
    for (const p of profiles) {
      if (!PROFILES[p]) throw new Error(`unknown profile ${p}`);
      SCENARIOS.push({ key: `cold:${p}`, kind, profile: p, baseline: true, timeout: TIMEOUTS[p] });
    }
  } else if (kind === "typing") {
    for (const cpu of typingCpus) SCENARIOS.push({ key: `typing:cpu${cpu}`, kind, cpu, timeout: 60000 });
  } else if (kind === "memory") SCENARIOS.push({ key: "memory", kind, baseline: true, timeout: 30000 });
  else if (kind === "warm") SCENARIOS.push({ key: "warm", kind, timeout: 60000 });
  else if (kind === "submit") SCENARIOS.push({ key: "submit", kind, timeout: 30000 });
  else if (kind === "fill") SCENARIOS.push({ key: "fill", kind, timeout: 180000 });
  else if (kind === "checks") SCENARIOS.push({ key: "checks", kind, once: true, timeout: 60000 });
  else throw new Error(`unknown scenario ${kind}`);
}

// --resume: samples of complete scenarios from an earlier run of the same builds.
const resumeFrom = opt.resume ? JSON.parse(readFileSync(path.resolve(opt.resume), "utf8")) : null;
const KEEP = resumeFrom ? list(opt.keep, []) : [];
if (resumeFrom) {
  if (!KEEP.length) throw new Error("--resume needs --keep with the scenario keys to reuse");
  const prev = resumeFrom.config;
  for (const k of KEEP) {
    if (!prev.scenarios.includes(k)) throw new Error(`--keep ${k}: not in ${opt.resume}`);
    const runsPrev = (cellKey) => Math.min(prev.runs, prev.runsFor?.[`${k}/${cellKey}`] ?? prev.runsFor?.[k] ?? prev.runs);
    for (const cellKey of prev.cells) {
      for (const v of prev.variants) {
        const n = resumeFrom.samples.filter((x) => x.scenario === k && x.cell === cellKey && x.variant === v).length;
        const want = k === "checks" ? 1 : prev.warmup + runsPrev(cellKey);
        if (n !== want) throw new Error(`--keep ${k}: ${cellKey}/${v} has ${n} samples in ${opt.resume}, expected ${want} (incomplete scenario)`);
      }
    }
  }
  for (const c of cells) if (!prev.cells.includes(c.key)) throw new Error(`--resume: cell ${c.key} is not in ${opt.resume}`);
  for (const v of variants) if (!prev.variants.includes(v.id)) throw new Error(`--resume: variant ${v.id} is not in ${opt.resume}`);
  for (let i = SCENARIOS.length - 1; i >= 0; i--) if (KEEP.includes(SCENARIOS[i].key)) SCENARIOS.splice(i, 1);
}

// Metrics shown in the console and compared pairwise. Lower is better for all of them.
const PRIMARY = {
  cold: ["readyMs", "readyAboveBlankMs", "paintMs"],
  warm: ["mountReadyMs", "firstMountReadyMs"],
  typing: ["keyLatencyMedianMs", "keyLatencyP95Ms", "keyInputTaskMedianMs", "commits", "renderMs", "eventTimingMaxMs", "taskMs"],
  submit: ["clickToErrorsMs", "clickToErrorsPaintMs", "commits", "renderMs"],
  fill: ["clickToSubmitMs", "fillCommits", "fillRenderMs", "fillTaskMs"],
  memory: ["heapAboveBlankKB", "domNodes"],
};
const PAIRS = [
  ["forminate", "rhf"],
  ["forminate", "formik"],
  ["rhf", "formik"],
  ["forminate", "forminate-npm"],
];

// --- helpers ------------------------------------------------------------------------------------

function urlFor(v, cell) {
  const base = `http://127.0.0.1:${PORTS[v.build]}/`;
  if (cell.blank) return `${base}#/run/blank`;
  return `${base}#/run/${cell.formId}/${v.lib}${cell.n ? `?n=${cell.n}` : ""}`;
}

function newestMtime(dir, exts) {
  let newest = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (exts.some((x) => e.name.endsWith(x))) newest = Math.max(newest, statSync(p).mtimeMs);
    }
  };
  walk(dir);
  return newest;
}

function staleness() {
  const problems = [];
  const src = newestMtime(path.join(benchDir, "src"), [".ts", ".tsx", ".css", ".json", ".mjs"]);
  const libDist = path.join(benchDir, "../dist/index.es.js");
  for (const b of builds) {
    const html = path.join(DIST[b], "index.html");
    if (!existsSync(html)) {
      problems.push(`${path.relative(benchDir, DIST[b])}/ is missing: run \`npm run build\``);
      continue;
    }
    const built = statSync(html).mtimeMs;
    if (src > built) problems.push(`${path.relative(benchDir, DIST[b])}/ is older than src/ (rebuild)`);
    if (b === "local" && existsSync(libDist) && statSync(libDist).mtimeMs > built) {
      problems.push("dist/ is older than the library's ../dist (rebuild)");
    }
  }
  return problems;
}

const fmt = (x, d = 1) => (x === null || x === undefined || !Number.isFinite(x) ? "–" : x.toFixed(d));
const log = (...a) => console.log(...a);

// --- main ---------------------------------------------------------------------------------------

const stale = staleness();
if (stale.length) {
  for (const p of stale) console.error(`! ${p}`);
  if (!opt["allow-stale"] && stale.some((p) => p.includes("missing"))) process.exit(1);
  if (!opt["allow-stale"]) {
    console.error("Refusing to measure a stale build. Rebuild, or pass --allow-stale (recorded in the results).");
    process.exit(1);
  }
}

const servers = [];
let browser;
const startedAt = new Date();
const samples = [];
const preflight = [];
let interrupted = false;

async function cleanup() {
  await browser?.close().catch(() => {});
  await Promise.all(servers.map((s) => s.stop().catch(() => {})));
}
process.on("SIGINT", () => {
  if (interrupted) process.exit(130);
  interrupted = true;
  console.error("\nInterrupted: finishing the current measurement, then writing partial results…");
});

try {
  for (const b of builds) {
    servers.push(await startPreview({ benchDir, port: PORTS[b], mode: b === "npm" ? "npm" : undefined }));
  }
  // handleSIGINT: false, or Playwright closes Chrome and exits on Ctrl+C before partial results and servers are dealt with.
  browser = await chromium.launch({ executablePath: opt.chrome, headless: true, handleSIGINT: false });
  const env = collectEnv({ benchDir, chromeVersion: browser.version(), chromePath: opt.chrome });
  if (resumeFrom) {
    const before = resumeFrom.meta.env.builds ?? {};
    const diff = Object.keys(env.builds ?? {}).filter((k) => before[k]?.sha256 !== env.builds[k]?.sha256);
    if (diff.length) throw new Error(`--resume: the builds changed since ${opt.resume} (${diff.join(", ")}); measure everything again`);
    samples.push(...resumeFrom.samples.filter((x) => KEEP.includes(x.scenario)));
    log(`resuming: ${KEEP.join(", ")} from ${opt.resume} (${samples.length} samples)`);
  }

  const totalMeasurements =
    SCENARIOS.reduce((s, sc) => {
      const per = (cellKey) => (sc.once ? 1 : WARMUP + runsFor(sc.key, cellKey));
      const baseline = sc.baseline ? builds.length * per("blank") : 0;
      return s + cells.reduce((t, c) => t + variants.filter((v) => !skipped(sc, v)).length * per(c.key), 0) + baseline;
    }, 0) + cells.length * variants.length;
  log(`seed ${SEED} · runs ${RUNS} (+${WARMUP} warm-up) · ${cells.length} cells × ${variants.length} variants · ${SCENARIOS.length} scenario profiles · ~${totalMeasurements} page loads`);
  log(`Chrome ${browser.version()} · ${env.machine.cpuModel} · ${env.machine.logicalCores} cores`);

  async function measure(sc, v, cell, extraOpts = {}) {
    const session = await openSession(browser);
    const url = urlFor(v, cell);
    const t0 = Date.now();
    let res;
    let timer;
    try {
      const args = { session, url, timeout: sc.timeout, formSpec: cell.spec, text: spec.typingText, ...extraOpts };
      const run = (() => {
        switch (sc.kind) {
          case "cold":
            return coldLoad({ ...args, profile: sc.profile, keepResources: sc.profile === "none" });
          case "warm":
            return warmMount(args);
          case "typing":
            return typing({ ...args, cpu: sc.cpu });
          case "submit":
            return emptySubmit(args);
          case "fill":
            return fillAndSubmit(args);
          case "memory":
            return memory(args);
          case "checks":
            return functionalChecks(args);
          default:
            throw new Error(sc.kind);
        }
      })();
      // If the hard timeout wins, `run` keeps going until the context is closed; its rejection is expected.
      run.catch(() => {});
      const hard = new Promise((_, rej) => {
        timer = setTimeout(() => rej(Object.assign(new Error(`hard timeout ${sc.timeout} ms`), { name: "TimeoutError" })), sc.timeout + 5000);
      });
      res = { status: "ok", ...(await Promise.race([run, hard])) };
    } catch (e) {
      const name = e?.name ?? "Error";
      res = {
        status: name === "TimeoutError" ? "timeout" : name === "FatalError" ? "fatal" : name === "StepError" ? "failed" : "error",
        reason: String(e?.message ?? e).split("\n")[0].slice(0, 500),
        diag: await diag(session.page),
        findings: e?.findings,
      };
    } finally {
      clearTimeout(timer);
      await session.context.close().catch(() => {});
    }
    res.wallMs = Date.now() - t0;
    if (session.logs.length) res.logs = session.logs.slice(0, 20);
    res.consoleLogsTotal = session.consoleCount.log;
    return res;
  }

  // Preflight: one plain load per variant × cell. A cell that never becomes ready is recorded once
  // with the reason and skipped everywhere else, instead of burning timeouts in every scenario.
  const blocked = new Map();
  log("\npreflight");
  for (const cell of cells) {
    for (const v of variants) {
      const r = await measure({ kind: "cold", profile: "none", timeout: 20000 }, v, cell);
      preflight.push({ cell: cell.key, variant: v.id, status: r.status, reason: r.reason, diag: r.diag, readyMs: r.metrics?.readyMs, logs: r.logs });
      if (r.status !== "ok") {
        blocked.set(`${v.id}|${cell.key}`, `${r.status}: ${r.reason}`);
        log(`  ${cell.key.padEnd(12)} ${v.id.padEnd(14)} ${r.status.toUpperCase()} ${r.reason}`);
      }
    }
  }
  if (!blocked.size) log("  every variant became ready on every form");

  let done = 0;
  const tStart = Date.now();
  outer: for (const sc of SCENARIOS) {
    const cellList = sc.baseline ? [blankCell, ...cells] : cells;
    for (const cell of cellList) {
      const measured = variants.filter((v) => !skipped(sc, v));
      const vs = cell.blank ? [...new Set(measured.map((v) => v.build))].map((b) => BLANK[b]) : measured;
      const rounds = sc.once ? 1 : WARMUP + runsFor(sc.key, cell.key);
      const consecutiveFails = new Map();
      for (let round = 0; round < rounds; round++) {
        for (const v of shuffle(vs, rng)) {
          if (interrupted) break outer;
          const k = `${v.id}|${cell.key}`;
          const base = { scenario: sc.key, kind: sc.kind, cell: cell.key, variant: v.id, round, warmup: !sc.once && round < WARMUP };
          if (blocked.has(k)) {
            if (round === 0) samples.push({ ...base, status: "skipped", reason: `preflight ${blocked.get(k)}` });
            continue;
          }
          if ((consecutiveFails.get(k) ?? 0) >= 2) {
            samples.push({ ...base, status: "skipped", reason: "two consecutive timeouts in this scenario" });
            continue;
          }
          const r = await measure(sc, v, cell);
          samples.push({ ...base, ...r });
          done++;
          consecutiveFails.set(k, r.status === "timeout" ? (consecutiveFails.get(k) ?? 0) + 1 : 0);
          if (r.status !== "ok") log(`  ${sc.key} ${cell.key} ${v.id} round ${round}: ${r.status} ${r.reason}`);
        }
      }
      const eta = ((Date.now() - tStart) / Math.max(done, 1)) * Math.max(totalMeasurements - cells.length * variants.length - done, 0);
      process.stderr.write(`  ${sc.key.padEnd(14)} ${cell.key.padEnd(12)} done · ${done} measurements · ~${Math.round(eta / 60000)} min left\n`);
    }
  }

  const results = analyse(env);
  writeResults(results);
  printSummary(results);
} finally {
  await cleanup();
}

// --- analysis -----------------------------------------------------------------------------------

function analyse(env) {
  const ok = samples.filter((s) => s.status === "ok" && !s.warmup);
  const group = (s) => `${s.scenario}|${s.cell}|${s.variant}`;

  // Baselines (blank page) per scenario and build, for derived "above blank" metrics.
  const blankMedian = (scenario, build, metric) =>
    median(ok.filter((s) => s.scenario === scenario && s.variant === BLANK[build].id).map((s) => s.metrics[metric]));
  for (const s of ok) {
    const v = ALL_VARIANTS[s.variant];
    if (!v) continue;
    if (s.kind === "cold") s.metrics.readyAboveBlankMs = s.metrics.readyMs - blankMedian(s.scenario, v.build, "readyMs");
    if (s.kind === "memory") s.metrics.heapAboveBlankKB = s.metrics.heapUsedKB - blankMedian(s.scenario, v.build, "heapUsedKB");
  }

  const summary = {};
  const groups = new Map();
  for (const s of ok) {
    if (!groups.has(group(s))) groups.set(group(s), []);
    groups.get(group(s)).push(s);
  }
  for (const [key, list] of groups) {
    const [scenario, cell, variant] = key.split("|");
    const metrics = {};
    for (const m of Object.keys(list[0].metrics ?? {})) metrics[m] = summarize(list.map((s) => s.metrics[m]));
    if (list[0].kind === "typing") {
      // All keystrokes of all measured runs. Keystrokes within one run are not independent, so
      // comparisons use the per-run medians above; this is for the shape of the distribution.
      metrics.keyLatencyPooledMs = summarize(list.flatMap((s) => s.extra?.latencies ?? []));
    }
    if (list[0].kind === "warm") metrics.mountReadyPooledMs = summarize(list.flatMap((s) => (s.extra?.mounts ?? []).slice(1).map((m) => m.ready)));
    ((summary[scenario] ??= {})[cell] ??= {})[variant] = { n: list.length, metrics };
  }

  const comparisons = [];
  for (const [scenario, byCell] of Object.entries(summary)) {
    const kind = scenario.split(":")[0];
    for (const [cell, byVariant] of Object.entries(byCell)) {
      for (const metric of PRIMARY[kind] ?? []) {
        for (const [a, b] of PAIRS) {
          const A = byVariant[a]?.metrics[metric];
          const B = byVariant[b]?.metrics[metric];
          if (!A || !B) continue;
          const c = compare(A, B);
          comparisons.push({ scenario, cell, metric, a, b, ...c, lowerVariant: c.lower === "a" ? a : c.lower === "b" ? b : null, medianA: A.median, medianB: B.median });
        }
      }
    }
  }

  const status = {};
  for (const s of samples) {
    const k = `${s.scenario}|${s.cell}|${s.variant}`;
    status[k] ??= { ok: 0, timeout: 0, fatal: 0, failed: 0, error: 0, skipped: 0, reasons: [] };
    status[k][s.status] = (status[k][s.status] ?? 0) + 1;
    if (s.status !== "ok" && s.reason && !status[k].reasons.includes(s.reason)) status[k].reasons.push(s.reason);
  }

  return {
    meta: {
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      durationMin: Math.round((Date.now() - startedAt.getTime()) / 6000) / 10,
      interrupted,
      staleBuild: stale,
      args: process.argv.slice(2),
      env: { ...env, ...endEnv() },
      sessions: [
        ...(resumeFrom
          ? (resumeFrom.meta.sessions ?? [sessionOf(resumeFrom.meta, resumeFrom.config)]).map((x) => ({ ...x, scenarios: x.scenarios.filter((k) => KEEP.includes(k)) }))
          : []),
        sessionOf(
          { startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), durationMin: Math.round((Date.now() - startedAt.getTime()) / 6000) / 10, interrupted, args: process.argv.slice(2), env },
          { seed: SEED, runs: RUNS, runsFor: RUNS_FOR, warmup: WARMUP, skipVariants: SKIP, scenarios: SCENARIOS.map((x) => x.key) }
        ),
      ],
    },
    config: {
      runs: RUNS,
      runsFor: RUNS_FOR,
      // Measured runs actually configured per scenario and cell, whichever session measured it.
      runsByScenario: runsByScenario(),
      skipVariants: SKIP,
      warmup: WARMUP,
      seed: SEED,
      variants: variants.map((v) => v.id),
      cells: cells.map((c) => c.key),
      scenarios: [...KEEP, ...SCENARIOS.map((s) => s.key)],
      profiles: Object.fromEntries(profiles.map((p) => [p, PROFILES[p]])),
      typing: { text: spec.typingText, delayMs: TYPING_DELAY_MS, settleMs: TYPING_SETTLE_MS, cpu: typingCpus },
      fillKeyDelayMs: FILL_KEY_DELAY_MS,
      verdictRule: "meaningful = medians differ by >10% AND IQRs do not overlap; fewer than 5 samples per side = insufficient-data; otherwise comparable",
    },
    preflight,
    status,
    summary,
    comparisons,
    bundle: bundleCost(),
    functional: functional(),
    samples,
  };
}

function sessionOf(meta, config) {
  const e = meta.env ?? {};
  return {
    startedAt: meta.startedAt,
    finishedAt: meta.finishedAt,
    durationMin: meta.durationMin,
    interrupted: meta.interrupted,
    args: meta.args,
    seed: config.seed,
    runs: config.runs,
    runsFor: config.runsFor,
    warmup: config.warmup,
    skipVariants: config.skipVariants ?? {},
    scenarios: config.scenarios,
    loadAvgAtStart: e.machine?.loadAvgAtStart,
    loadAvgAtEnd: e.loadAvgAtEnd,
  };
}

function runsByScenario() {
  const out = {};
  const prev = resumeFrom?.config;
  for (const k of KEEP) {
    const base = prev.runsByScenario?.[k];
    out[k] = base ?? { runs: Math.min(prev.runs, prev.runsFor?.[k] ?? prev.runs), cells: Object.fromEntries(prev.cells.map((c) => [c, Math.min(prev.runs, prev.runsFor?.[`${k}/${c}`] ?? prev.runsFor?.[k] ?? prev.runs)])) };
  }
  for (const sc of SCENARIOS) {
    out[sc.key] = sc.once
      ? { runs: 1, cells: Object.fromEntries(cells.map((c) => [c.key, 1])) }
      : { runs: runsFor(sc.key, "-"), cells: Object.fromEntries(cells.map((c) => [c.key, runsFor(sc.key, c.key)])) };
  }
  return out;
}

function bundleCost() {
  const cold = samples.filter((s) => s.scenario === "cold:none" && s.status === "ok" && s.extra?.resourcesAll);
  if (!cold.length) return null;
  const sets = new Map(); // variant|cell -> { before:Set, all:Set }
  for (const s of cold) {
    const k = `${s.variant}|${s.cell}`;
    if (!sets.has(k)) sets.set(k, { before: new Set(), all: new Set(), runs: 0, variantsSeen: new Set() });
    const e = sets.get(k);
    const sig = s.extra.resourcesAll.slice().sort().join(",");
    e.variantsSeen.add(sig);
    e.runs++;
    s.extra.resourcesBeforeReady.forEach((p) => e.before.add(p));
    s.extra.resourcesAll.forEach((p) => e.all.add(p));
  }
  const manifests = Object.fromEntries(builds.map((b) => [b, readManifest(DIST[b])]));
  const blankSet = (build) => sets.get(`${BLANK[build].id}|blank`)?.all ?? new Set();
  const perCell = {};
  for (const [k, e] of sets) {
    const [variant, cell] = k.split("|");
    const v = ALL_VARIANTS[variant] ?? Object.values(BLANK).find((x) => x.id === variant);
    const dist = DIST[v.build];
    const blank = blankSet(v.build);
    const minus = (set) => [...set].filter((p) => variant.startsWith("blank") || !blank.has(p)).sort();
    const label = (p) => manifests[v.build]?.get(p) ?? [];
    perCell[k] = {
      variant,
      cell,
      runs: e.runs,
      requestSetsDiffered: e.variantsSeen.size > 1,
      beforeReady: { ...sumSizes(dist, minus(e.before)), paths: minus(e.before).map((p) => ({ path: p, from: label(p) })) },
      all: { ...sumSizes(dist, minus(e.all)), paths: minus(e.all).map((p) => ({ path: p, from: label(p) })) },
    };
  }
  // Library code: files a variant requested on any of its forms that no other variant and no blank
  // page requested, minus our own form chunks (src/forms/**). Compared by file name, which is a
  // content hash, so identical chunks in the two builds count as shared.
  const libraryCode = {};
  for (const v of variants) {
    const mine = new Set();
    const others = new Set();
    for (const [k, e] of sets) {
      const [variant] = k.split("|");
      const target = variant === v.id ? mine : others;
      e.all.forEach((p) => target.add(p));
    }
    const manifest = manifests[v.build];
    const files = [...mine]
      .filter((p) => !others.has(p))
      .filter((p) => !(manifest?.get(p) ?? []).some(isFormSource))
      .sort();
    libraryCode[v.id] = { ...sumSizes(DIST[v.build], files), paths: files.map((p) => ({ path: p, from: manifest?.get(p) ?? [] })) };
  }
  return {
    method: "gzip -9 of the files on disk that the cold load (no throttling) requested, minus the files the blank run route of the same build requested; 'beforeReady' = requested before readyAt, 'all' = until 500 ms after first paint",
    perCell,
    libraryCode,
  };
}

function functional() {
  const out = {};
  for (const s of samples) {
    if (!["submit", "fill", "checks", "typing"].includes(s.kind) || s.variant.startsWith("blank")) continue;
    const k = `${s.cell}|${s.variant}`;
    const e = (out[k] ??= { cell: s.cell, variant: s.variant, findings: [], fillValues: { pass: 0, fail: 0 }, notes: [] });
    if (s.kind === "fill" && s.status === "ok") s.metrics.valuesPass ? e.fillValues.pass++ : e.fillValues.fail++;
    if (s.kind === "fill" && s.status !== "ok" && s.status !== "skipped") e.fillValues.fail++;
    for (const n of s.extra?.notes ?? []) if (!e.notes.includes(n)) e.notes.push(n);
    for (const n of s.extra?.valueCheck?.notes ?? []) if (!e.notes.includes(n)) e.notes.push(n);
    const fs = [...(s.findings ?? [])];
    if (s.status !== "ok" && s.status !== "skipped") fs.push({ kind: `${s.kind}-${s.status}`, reason: s.reason });
    for (const f of fs) {
      const sig = JSON.stringify({ scenario: s.scenario, ...f });
      const existing = e.findings.find((x) => x.sig === sig);
      if (existing) existing.count++;
      else e.findings.push({ sig, scenario: s.scenario, count: 1, ...f });
    }
  }
  for (const e of Object.values(out)) for (const f of e.findings) delete f.sig;
  return out;
}

// --- output -------------------------------------------------------------------------------------

function writeResults(results) {
  mkdirSync(opt.out, { recursive: true });
  const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
  const json = JSON.stringify(results, null, 1);
  const file = path.join(opt.out, `${stamp}.json`);
  writeFileSync(file, json);
  writeFileSync(path.join(opt.out, "latest.json"), json);
  log(`\nresults: ${path.relative(process.cwd(), file)} (and latest.json)`);
}

function printSummary(results) {
  const vOrder = [...variants.map((v) => v.id)];
  for (const [scenario, byCell] of Object.entries(results.summary)) {
    const kind = scenario.split(":")[0];
    for (const metric of PRIMARY[kind] ?? []) {
      log(`\n${scenario} · ${metric}   median [p25–p75] cv`);
      log(`  ${"form".padEnd(12)} ${vOrder.map((v) => v.padEnd(26)).join("")}`);
      for (const [cell, byVariant] of Object.entries(byCell)) {
        if (cell === "blank") continue;
        const row = vOrder.map((v) => {
          const st = byVariant[v]?.metrics[metric];
          if (!st?.n) {
            const s = results.status[`${scenario}|${cell}|${v}`];
            return (s ? (s.timeout ? "TIMEOUT" : s.skipped ? "skipped" : s.failed ? "FAILED" : s.fatal ? "FATAL" : "–") : "–").padEnd(26);
          }
          return `${fmt(st.median)} [${fmt(st.p25)}–${fmt(st.p75)}] ${st.cv === null ? "" : `${Math.round(st.cv * 100)}%`}`.padEnd(26);
        });
        log(`  ${cell.padEnd(12)} ${row.join("")}`);
      }
      const blank = byCell.blank;
      if (blank && metric === PRIMARY[kind][0]) {
        const m = { cold: "readyMs", memory: "heapUsedKB" }[kind];
        const parts = Object.entries(blank).map(([v, x]) => `${v} ${fmt(x.metrics[m]?.median)}`);
        log(`  baseline (blank run route, ${m}): ${parts.join(", ")}`);
      }
    }
  }
  const meaningful = results.comparisons.filter((c) => c.verdict === "meaningful");
  const insufficient = results.comparisons.filter((c) => c.verdict === "insufficient-data").length;
  log(`\ncomparisons: ${meaningful.length} meaningful, ${results.comparisons.filter((c) => c.verdict === "comparable").length} comparable, ${insufficient} insufficient-data (n<5)`);
  for (const c of meaningful) {
    const hi = c.lowerVariant === c.a ? c.b : c.a;
    log(`  ${c.scenario} ${c.cell} ${c.metric}: ${c.lowerVariant} lower; ${hi} ×${fmt(c.ratio, 2)}`);
  }
  if (results.bundle) {
    log(`\nbundle (gzip KB above the blank route, files requested before ready / all)`);
    const cellsSeen = [...new Set(Object.values(results.bundle.perCell).map((x) => x.cell))].filter((c) => c !== "blank");
    log(`  ${"form".padEnd(12)} ${vOrder.map((v) => v.padEnd(18)).join("")}`);
    for (const cell of cellsSeen) {
      const row = vOrder.map((v) => {
        const x = results.bundle.perCell[`${v}|${cell}`];
        return (x ? `${fmt(x.beforeReady.gzip / 1024)} / ${fmt(x.all.gzip / 1024)}` : "–").padEnd(18);
      });
      log(`  ${cell.padEnd(12)} ${row.join("")}`);
    }
    log(`  library-only code: ${Object.entries(results.bundle.libraryCode).map(([v, x]) => `${v} ${fmt(x.gzip / 1024)} KB (${x.files} files)`).join(", ")}`);
  }
  log(`\nfunctional findings`);
  let any = false;
  for (const e of Object.values(results.functional)) {
    const fv = e.fillValues.pass + e.fillValues.fail ? ` fill values ${e.fillValues.pass}/${e.fillValues.pass + e.fillValues.fail} pass` : "";
    if (!e.findings.length && !e.fillValues.fail) continue;
    any = true;
    log(`  ${e.cell} ${e.variant}:${fv}`);
    for (const f of e.findings) {
      const { scenario, count, kind, ...rest } = f;
      log(`    [${scenario}] ${kind} ×${count}: ${JSON.stringify(rest).slice(0, 300)}`);
    }
  }
  if (!any) log("  none");
  const notOk = Object.entries(results.status).filter(([, s]) => s.timeout || s.fatal || s.error || s.failed);
  if (notOk.length) {
    log(`\nnon-ok measurements`);
    for (const [k, s] of notOk) log(`  ${k}: ${JSON.stringify({ ok: s.ok, timeout: s.timeout, fatal: s.fatal, failed: s.failed, error: s.error })} ${s.reasons[0] ?? ""}`);
  }
}
