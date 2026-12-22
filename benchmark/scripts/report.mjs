#!/usr/bin/env node
// npm run report: builds the benchmark report from a results file (default results/latest.json).
//   report/benchmark-report.md    Markdown, charts as report/charts/*.svg (relative paths)
//   report/benchmark-report.html  one self-contained file: inline CSS and SVG, no external requests
// Hand-written inputs: report/narrative.md (Verdict, Pros and cons, Recommendations) and report/root-cause.md
// (its {{scenario|cell|variant|metric}} tokens are filled from the results, so its numbers match the run).
// Pure Node, no dependencies, no browser: it only reads files and writes files.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compare } from "./lib/stats.mjs";
import { THEME_CSS, fmt, groupedBars, simpleBars } from "./lib/charts.mjs";
import { mdToHtml, stripComments } from "./lib/md.mjs";
import { countLoc } from "../src/harness/shared.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_DIR = path.join(ROOT, "report");
const CHART_DIR = path.join(REPORT_DIR, "charts");

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  console.log(`usage: node scripts/report.mjs [--in results/latest.json] [--before results/2026-12-14-before-perf.json | none]

Writes report/benchmark-report.md, report/charts/*.svg and report/benchmark-report.html from the results file,
report/root-cause.md and report/narrative.md. --before names an earlier results file to compare with ("What changed").`);
  process.exit(0);
}
const inArg = argv.indexOf("--in");
const IN = path.resolve(ROOT, inArg >= 0 && argv[inArg + 1] ? argv[inArg + 1] : "results/latest.json");
const R = JSON.parse(fs.readFileSync(IN, "utf8"));
const beforeArg = argv.indexOf("--before");
const BEFORE_IN = beforeArg >= 0 ? argv[beforeArg + 1] : "results/2026-12-14-before-perf.json";
const BEFORE_FILE = BEFORE_IN && BEFORE_IN !== "none" ? path.resolve(ROOT, BEFORE_IN) : null;
const B = BEFORE_FILE && fs.existsSync(BEFORE_FILE) ? JSON.parse(fs.readFileSync(BEFORE_FILE, "utf8")) : null;
const readIf = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
const warnings = [];

// --- vocabulary ---------------------------------------------------------------------------------

const ENV = R.meta.env;
const NPM_VERSION = ENV.versions?.["react-forminate (npm)"] ?? "npm";
const VARIANT_INFO = {
  forminate: { label: "react-forminate (this branch)", short: "forminate", cls: "s1" },
  "forminate-npm": { label: `react-forminate ${NPM_VERSION} (npm)`, short: "forminate-npm", cls: "s2" },
  rhf: { label: "React Hook Form + zod", short: "RHF", cls: "s3" },
  formik: { label: "Formik + Yup", short: "Formik", cls: "s4" },
};
const VARIANTS = R.config.variants.filter((id) => VARIANT_INFO[id]).map((id) => ({ id, ...VARIANT_INFO[id] }));
const SERIES = VARIANTS.map((v) => ({ key: v.id, label: v.label, cls: v.cls }));
const short = (id) => VARIANT_INFO[id]?.short ?? id;
const CELLS = R.config.cells;
const cellLabel = (c) => (c.includes("@") ? `${c.split("@")[0]} (${c.split("@")[1]})` : c);
const LARGE = CELLS.filter((c) => c.startsWith("large@"));
const PROFILES = Object.keys(R.config.profiles ?? {});
const profileLabel = (p) => R.config.profiles[p]?.label ?? p;
const NOISY_CV = 0.2;
// Typing CPU rates actually measured (sessions may differ in --typing-cpu).
const TYPING_CPUS = Object.keys(R.summary ?? {})
  .filter((k) => /^typing:cpu\d+$/.test(k))
  .map((k) => Number(k.slice("typing:cpu".length)))
  .sort((a, b) => a - b);
const DAGGER = "†";
const SCENARIO_LABEL = {
  "cold:none": "Cold load, no throttling",
  "cold:cpu4": "Cold load, CPU 4×",
  "cold:cpu4-net": "Cold load, CPU 4× + 150 ms / 1.6 Mbps",
  warm: "Warm re-mount",
  "typing:cpu1": "Typing, CPU 1×",
  "typing:cpu4": "Typing, CPU 4×",
  submit: "Empty submit",
  fill: "Fill and submit",
  memory: "Memory",
};
// Metrics with no "lower is better" verdict: pooled (not independent), counts of what happened, or informational.
const NO_VERDICT = new Set([
  "keyLatencyPooledMs",
  "mountReadyPooledMs",
  "keysMeasured",
  "deferredFrames",
  "valuesPass",
  "checksPassed",
  "checks",
  "consoleLogs",
  "fillConsoleLogs",
  "jsCssRequests",
  "jsCssRequestsBeforeReady",
  "fillWallMs",
  "heapUsedKB",
]);

// --- data access --------------------------------------------------------------------------------

const st = (scenario, cell, variant, metric) => R.summary?.[scenario]?.[cell]?.[variant]?.metrics?.[metric] ?? null;
const bundleKB = (variant, cell, which = "beforeReady") => {
  const x = R.bundle?.perCell?.[`${variant}|${cell}`]?.[which];
  return x ? x.gzip / 1024 : null;
};
const value = (scenario, cell, variant, metric) =>
  scenario === "bundle" ? bundleKB(variant, cell) : st(scenario, cell, variant, metric)?.median ?? null;
const noisy = (s) => Boolean(s && s.n > 1 && Number.isFinite(s.cv) && s.cv > NOISY_CV);
const SKIP = R.config.skipVariants ?? {};
const notMeasured = (scenario, variant) => (SKIP[scenario] ?? SKIP[scenario.split(":")[0]] ?? []).includes(variant);
const expectedN = (scenario, cell) => {
  const by = R.config.runsByScenario?.[scenario];
  if (by) return by.cells?.[cell] ?? by.runs;
  const rf = R.config.runsFor ?? {};
  return Math.min(R.config.runs, rf[`${scenario}/${cell}`] ?? rf[scenario] ?? R.config.runs);
};
const whyMissing = (scenario, cell, variant) => {
  if (notMeasured(scenario, variant)) return "not measured (by design)";
  const s = R.status?.[`${scenario}|${cell}|${variant}`];
  if (!s) return "not run";
  const parts = ["timeout", "fatal", "failed", "error", "skipped"].filter((k) => s[k]).map((k) => `${k} ×${s[k]}`);
  return parts.length ? parts.join(", ") : "no data";
};
/** Integers (counts, identical runs) print without decimals; everything else through fmt. */
const num = (v) => (Number.isInteger(v) ? v.toLocaleString("en-US") : fmt(v));
const fmtStat = (s, scenario, cell) => {
  if (!s) return "–";
  const f = [s.median, s.p25, s.p75].every(Number.isInteger) ? num : fmt;
  const iqr = s.n > 1 ? ` [${f(s.p25)}–${f(s.p75)}]` : "";
  const n = scenario && s.n < expectedN(scenario, cell) ? ` (n=${s.n})` : "";
  return `${f(s.median)}${iqr}${noisy(s) ? ` ${DAGGER}` : ""}${n}`;
};

/** The runner's rule (stats.compare); bundle sizes are deterministic, so only the 10 % threshold applies. */
function verdict(scenario, cell, metric, a, b) {
  if (scenario === "bundle") {
    const A = bundleKB(a, cell);
    const B = bundleKB(b, cell);
    if (!Number.isFinite(A) || !Number.isFinite(B)) return { verdict: "missing" };
    const [lo, hi] = A <= B ? [A, B] : [B, A];
    return { verdict: hi / lo > 1.1 ? "meaningful" : "comparable", lower: A <= B ? "a" : "b", ratio: hi / lo };
  }
  return compare(st(scenario, cell, a, metric), st(scenario, cell, b, metric));
}

const pairs = [];
VARIANTS.forEach((a, i) => VARIANTS.slice(i + 1).forEach((b) => pairs.push([a.id, b.id])));

function verdictText(scenario, cell, metric) {
  if (NO_VERDICT.has(metric)) return "–";
  const out = [];
  let insufficient = 0;
  let compared = 0;
  for (const [a, b] of pairs) {
    const c = verdict(scenario, cell, metric, a, b);
    if (c.verdict === "missing") continue;
    compared++;
    if (c.verdict === "insufficient-data") insufficient++;
    if (c.verdict !== "meaningful") continue;
    const [lo, hi] = c.lower === "a" ? [a, b] : [b, a];
    const ratio = Number.isFinite(c.ratio) && c.ratio !== null ? fmt(c.ratio, "×") : `${num(value(scenario, cell, lo, metric))} vs ${num(value(scenario, cell, hi, metric))}`;
    out.push(`${short(lo)} < ${short(hi)} ${ratio}`);
  }
  if (!compared) return "–";
  if (insufficient === compared) return "n<5, no verdict";
  const s = out.length ? out.join("; ") : "all comparable";
  return insufficient ? `${s} (some pairs n<5)` : s;
}

// --- document model ------------------------------------------------------------------------------

const parts = [];
const md = (text) => parts.push({ type: "md", text });
const charts = [];
function chart(id, alt, make) {
  const c = { id, alt, file: make(true), inline: make(false) };
  charts.push(c);
  return c;
}
const figure = (c) => parts.push({ type: "charts", list: [c] });
const figureGrid = (list) => parts.push({ type: "charts", list, grid: true });

// --- 1. header ----------------------------------------------------------------------------------

const SESSIONS = R.meta.sessions?.length ? R.meta.sessions : [{ ...R.meta, scenarios: R.config.scenarios, seed: R.config.seed, runs: R.config.runs }];
const MULTI = SESSIONS.length > 1;
const measuringMin = Math.round(SESSIONS.reduce((a, x) => a + (x.durationMin ?? 0), 0));
const started = new Date(SESSIONS[0].startedAt ?? R.meta.startedAt);
const finished = new Date(R.meta.finishedAt);
const utc = (d) => d.toISOString().slice(0, 16).replace("T", " ");
const m = ENV.machine ?? {};
const v = ENV.versions ?? {};
const sha = ENV.git?.sha ?? "unknown";
const TITLE = "react-forminate vs React Hook Form vs Formik: performance benchmark";

md(`# ${TITLE}

Run ${utc(started)}–${utc(finished).slice(started.toDateString() === finished.toDateString() ? 11 : 0)} UTC${MULTI ? ` in ${SESSIONS.length} sessions (${measuringMin} min of measuring)` : ` (${measuringMin} min)`} · git \`${sha.slice(0, 7)}\` on \`${ENV.git?.branch ?? "?"}\`${ENV.git?.dirtyPaths ? ` (${ENV.git.dirtyPaths} uncommitted path${ENV.git.dirtyPaths > 1 ? "s" : ""} at run time)` : ""} · headless Chrome ${ENV.chrome?.version ?? "?"}

| Item | Value |
|---|---|
| Machine | ${m.cpuModel ?? "?"}, ${m.logicalCores ?? "?"} logical cores, ${m.totalMemGB ?? "?"} GB RAM, ${m.osPretty ?? ""} (${m.os ?? ""}) |
| Power | CPU governor \`${m.cpuGovernor ?? "?"}\` (not pinned), on AC power: ${m.onAcPower === "1" ? "yes" : m.onAcPower === "0" ? "no" : "unknown"}; load average ${(m.loadAvgAtStart ?? []).join(" / ")} at start, ${(ENV.loadAvgAtEnd ?? []).join(" / ")} at end |
| Browser | Chrome ${ENV.chrome?.version ?? "?"} (headless) driven by playwright-core ${v["playwright-core"] ?? "?"}; Node ${ENV.node ?? "?"} |
| react-forminate | this branch: ${v["react-forminate (local)"] ?? "?"}; npm: ${NPM_VERSION} |
| Others | react-hook-form ${v["react-hook-form"]} + @hookform/resolvers ${v["@hookform/resolvers"]} + zod ${v.zod}; formik ${v.formik} + yup ${v.yup}; react / react-dom ${v.react} (profiling build); vite ${v.vite} |
| Git | \`${sha}\` |
| Builds | library dist ${ENV.builds?.libraryDist?.sha256 ?? "?"}, benchmark dist ${ENV.builds?.benchDist?.sha256 ?? "?"}, npm-variant dist ${ENV.builds?.benchDistNpm?.sha256 ?? "?"} (sha256 prefixes) |`);

const problems = [];
if (R.meta.interrupted) problems.push("the run was **interrupted**; some cells may have fewer samples than configured");
if (R.meta.staleBuild === true || R.meta.staleBuild?.length) problems.push("the runner reported a **stale build** (sources newer than dist); numbers may not reflect the current source");
const nonOk = Object.entries(R.status ?? {}).filter(([, s]) => s.timeout || s.fatal || s.failed || s.error || s.skipped);
if (nonOk.length) problems.push(`${nonOk.length} scenario × form × variant cell${nonOk.length > 1 ? "s" : ""} had samples that were not ok (see "Methodology and limitations")`);
if (problems.length) md(`> **Read first:** ${problems.join("; ")}.`);

// --- 2. what was measured -----------------------------------------------------------------------

function runCountText() {
  const rbs = R.config.runsByScenario;
  if (!rbs) return `${R.config.runs} times${overrides.length ? ` (${overrides.join(", ")})` : ""}`;
  const byN = new Map();
  const exceptions = [];
  for (const [k, x] of Object.entries(rbs)) {
    if (k === "checks") continue;
    if (!byN.has(x.runs)) byN.set(x.runs, []);
    byN.get(x.runs).push(`\`${k}\``);
    for (const [c, n] of Object.entries(x.cells ?? {})) if (n !== x.runs) exceptions.push(`${n} for \`${k}\` on \`${c}\``);
  }
  const groups = [...byN].sort((a, b) => b[0] - a[0]).map(([n, ks]) => `${n} times in ${ks.join(", ")}`);
  return `${groups.join("; ")}${exceptions.length ? ` (except ${exceptions.join(", ")})` : ""}`;
}
const skippedBy = new Map();
for (const [k, vs] of Object.entries(SKIP)) for (const x of vs) skippedBy.set(x, [...(skippedBy.get(x) ?? []), `\`${k}\``]);
const skipText = [...skippedBy].map(([x, ks]) => `**${VARIANT_INFO[x]?.label ?? x}** was not measured in ${ks.join(" and ")}`);
const realForms = [...new Set(CELLS.map((c) => c.split("@")[0]))].filter((f) => f !== "large");
const rf = R.config.runsFor ?? {};
const overrides = Object.entries(rf).filter(([, n]) => n < R.config.runs).map(([k, n]) => `${n} for \`${k}\``);
md(`## What was measured

The same forms (${realForms.map((f) => `\`${f}\``).join(", ")}, plus a generated \`large\` form at ${LARGE.map((c) => c.split("@")[1]).join(" and ")} fields) were written once per library following each library's documentation, and each was measured in four variants: ${VARIANTS.map((x) => `**${x.label}**`).join(", ")}. Every measurement loads a production build (\`vite preview\`) in a fresh headless-Chrome context and records, inside the page, when the form is ready for the user, how long keystrokes take to reach the next frame, how long an empty submit takes to show its errors, how long filling and submitting valid values takes and how much React work it causes, the JS heap after garbage collection, and the bytes downloaded. Cold loads run without throttling, at CPU 4× and at CPU 4× with a slow network. Each cell is measured ${runCountText()} after ${R.config.warmup} warm-up round${R.config.warmup === 1 ? "" : "s"}, with the four variants interleaved in a seeded random order (seed ${SESSIONS.map((x) => x.seed).join(" and ")}).${skipText.length ? ` ${skipText.join("; ")}.` : ""}${
  MULTI
    ? ` The measurements were taken in ${SESSIONS.length} sessions on the same builds: ${SESSIONS.map((x, i) => `session ${i + 1} (${utc(new Date(x.startedAt)).slice(11)}–${utc(new Date(x.finishedAt)).slice(11)} UTC) measured ${x.scenarios.map((k) => `\`${k}\``).join(", ")}`).join("; ")}. All variants of a scenario were measured in the same session, interleaved, so every comparison is within one session.`
    : ""
} Medians are reported with their interquartile range; a difference is called meaningful only if the medians differ by more than 10 % **and** the interquartile ranges do not overlap.`);

// --- 3. narrative: verdict ----------------------------------------------------------------------

const narrative = readIf(path.join(REPORT_DIR, "narrative.md"));
function narrativeSection(name) {
  if (!narrative) return null;
  const body = stripComments(narrative);
  const re = new RegExp(`^##\\s+${name}\\s*$`, "m");
  const hit = re.exec(body);
  if (!hit) return null;
  const rest = body.slice(hit.index + hit[0].length);
  const next = rest.search(/^##\s/m);
  return (next >= 0 ? rest.slice(0, next) : rest).trim() || null;
}
const notWritten = "*(not written yet)*";
md(`## Verdict\n\n${narrativeSection("Verdict") ?? notWritten}`);
// "What changed" goes here; it is built after the totals, which it reuses.
const CHANGES_AT = parts.length;

// --- 4. totals ----------------------------------------------------------------------------------

const GROUPS = [
  { key: "cold", label: "Cold load", entries: PROFILES.map((p) => ({ scenario: `cold:${p}`, metric: "readyMs", what: `ready time, ${profileLabel(p)}` })) },
  { key: "warm", label: "Warm mount", entries: [{ scenario: "warm", metric: "mountReadyMs", what: "re-mount → ready" }] },
  {
    key: "typing",
    label: "Typing",
    entries: TYPING_CPUS.map((c) => ({ scenario: `typing:cpu${c}`, metric: "keyLatencyMedianMs", what: `keystroke → next frame, CPU ${c}×` })),
  },
  { key: "submit", label: "Empty submit", entries: [{ scenario: "submit", metric: "clickToErrorsMs", what: "click → errors visible" }] },
  {
    key: "fill",
    label: "Fill and submit",
    entries: [
      { scenario: "fill", metric: "fillTaskMs", what: "main-thread task time while filling" },
      { scenario: "fill", metric: "clickToSubmitMs", what: "submit click → onSubmit" },
    ],
  },
  { key: "memory", label: "Memory", entries: [{ scenario: "memory", metric: "heapAboveBlankKB", what: "JS heap above the blank page" }] },
  { key: "bundle", label: "Bundle", entries: [{ scenario: "bundle", metric: "gzipKB", what: "gzip KB requested before ready, above the blank page" }] },
]
  .map((g) => ({ ...g, entries: g.entries.filter((e) => (e.scenario === "bundle" ? R.bundle : R.summary?.[e.scenario])) }))
  .filter((g) => g.entries.length);

function groupTotals(g) {
  const ratios = Object.fromEntries(VARIANTS.map((x) => [x.id, []]));
  const wcl = Object.fromEntries(VARIANTS.map((x) => [x.id, { W: 0, C: 0, L: 0, I: 0 }]));
  const excluded = [];
  for (const e of g.entries) {
    for (const cell of CELLS) {
      const present = VARIANTS.filter((x) => Number.isFinite(value(e.scenario, cell, x.id, e.metric)));
      for (const x of VARIANTS) {
        if (!present.includes(x) && !notMeasured(e.scenario, x.id)) excluded.push(`${e.scenario} · ${cell} · ${short(x.id)}: ${whyMissing(e.scenario, cell, x.id)}`);
      }
      if (present.length < 2) continue;
      const vals = present.map((x) => value(e.scenario, cell, x.id, e.metric));
      const best = Math.min(...vals);
      if (!(best > 0)) {
        excluded.push(`${e.scenario} · ${cell}: best median is ${fmt(best)}, no ratio`);
        continue;
      }
      present.forEach((x, i) => ratios[x.id].push(vals[i] / best));
      for (const a of present) {
        for (const b of present) {
          if (a === b) continue;
          const c = verdict(e.scenario, cell, e.metric, a.id, b.id);
          const k = c.verdict === "meaningful" ? (c.lower === "a" ? "W" : "L") : c.verdict === "comparable" ? "C" : "I";
          wcl[a.id][k]++;
        }
      }
    }
  }
  const geo = Object.fromEntries(
    Object.entries(ratios).map(([k, r]) => [k, r.length ? Math.exp(r.reduce((s2, x) => s2 + Math.log(x), 0) / r.length) : null])
  );
  return { ...g, geo, wcl, n: Math.max(...Object.values(ratios).map((r) => r.length)), excluded };
}
const TOTALS = GROUPS.map(groupTotals);

const totalCharts = TOTALS.map((t) =>
  chart(`total-${t.key}`, `${t.label}: geometric mean of median ÷ best median`, (standalone) =>
    simpleBars({
      title: `${t.label}: relative to the best variant`,
      subtitle: [t.entries.map((e) => e.what).join("; "), `geometric mean over ${t.n} form${t.entries.length > 1 ? " × condition" : ""} cells · lower is better · 1.0 = best everywhere`],
      unit: "×",
      rows: VARIANTS.map((x) => ({ label: x.label, value: t.geo[x.id], cls: x.cls, status: "not measured", note: `W ${t.wcl[x.id].W} · C ${t.wcl[x.id].C} · L ${t.wcl[x.id].L}` })),
      ref: 1,
      refLabel: "1.0 = best",
      width: 560,
      standalone,
    })
  )
);

md(`## Totals

For each metric group, each variant's median on each form (and condition) is divided by the best variant's median on that form, and the ratios are averaged geometrically: **1.0 means best on every form; 2.0 means twice the best, typically**. The best variant overall can be above 1.0 if it is not the best on every form. These are ratios of medians; their spread is in the per-form charts and the full table. There is deliberately no single overall score: any weighting of cold load against typing against memory would be arbitrary.`);
figureGrid(totalCharts);

const geoTable = [
  `| Variant | ${TOTALS.map((t) => t.label).join(" | ")} |`,
  `|---|${TOTALS.map(() => "---:").join("|")}|`,
  ...VARIANTS.map((x) => `| ${x.label} | ${TOTALS.map((t) => (t.geo[x.id] === null ? "not measured" : fmt(t.geo[x.id], "×"))).join(" | ")} |`),
];
const wclTable = [
  `| Variant | ${TOTALS.map((t) => t.label).join(" | ")} |`,
  `|---|${TOTALS.map(() => "---:").join("|")}|`,
  ...VARIANTS.map((x) => `| ${x.label} | ${TOTALS.map((t) => { const w = t.wcl[x.id]; return t.geo[x.id] === null ? "–" : `${w.W} / ${w.C} / ${w.L}${w.I ? ` (+${w.I} n<5)` : ""}`; }).join(" | ")} |`),
];
md(`**Geometric mean of median ÷ best median** (lower is better):

${geoTable.join("\n")}

**Wins / comparable / losses** against each of the other ${VARIANTS.length - 1} variants, over every form and condition in the group, using the runner's rule (meaningful = medians differ by more than 10 % and the IQRs do not overlap). Bundle sizes are deterministic, so for them only the 10 % threshold applies.

${wclTable.join("\n")}

Metrics per group: ${TOTALS.map((t) => `**${t.label}**: ${t.entries.map((e) => (e.scenario === "bundle" ? "gzip KB requested before ready, minus the blank page" : `\`${e.metric}\` (${e.scenario})`)).join(", ")}`).join("; ")}.${
  TOTALS.some((t) => t.excluded.length) ? `\n\nMissing from the totals because a variant had no data: ${TOTALS.flatMap((t) => t.excluded).join("; ")}.` : ""
}`);

// --- 4b. what changed since an earlier report ----------------------------------------------------

if (B) {
  const start = parts.length;
  const stB = (scenario, cell, variant, metric) => B.summary?.[scenario]?.[cell]?.[variant]?.metrics?.[metric] ?? null;
  const valueB = (scenario, cell, variant, metric) => {
    if (scenario !== "bundle") return stB(scenario, cell, variant, metric)?.median ?? null;
    const x = B.bundle?.perCell?.[`${variant}|${cell}`]?.beforeReady;
    return x ? x.gzip / 1024 : null;
  };
  const bDate = new Date(B.meta.sessions?.[0]?.startedAt ?? B.meta.startedAt);
  const bDay = bDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const bGit = B.meta.env?.git ?? {};
  const bDirty = bGit.dirtyPaths ? ` plus ${bGit.dirtyPaths} uncommitted path${bGit.dirtyPaths > 1 ? "s" : ""}` : "";
  const ratioText = (x) => (!Number.isFinite(x) ? "–" : x < 0.1 ? `${x.toPrecision(2)}×` : fmt(x, "×"));
  const changeText = (x) => (!Number.isFinite(x) ? "–" : x < 1 ? `−${Math.round((1 - x) * 100)} %` : `+${Math.round((x - 1) * 100)} %`);
  // Geometric mean, min and max over the forms of a ÷ b; forms where either median is missing or 0 are left out.
  const ratios = (a, b) => {
    const rs = CELLS.map((cell) => [a(cell), b(cell)]).filter(([x, y]) => x > 0 && y > 0).map(([x, y]) => x / y);
    if (!rs.length) return null;
    return { geo: Math.exp(rs.reduce((t, x) => t + Math.log(x), 0) / rs.length), min: Math.min(...rs), max: Math.max(...rs), n: rs.length };
  };
  const rangeText = (x) => (x && x.n > 1 ? `${ratioText(x.min)}–${ratioText(x.max)}` : "–");
  // In-session verdicts by the runner's rule: this branch better (lower) / comparable / worse than the npm build.
  const tally = (scenario, metric) => {
    const t = { better: 0, same: 0, worse: 0, none: 0 };
    if (NO_VERDICT.has(metric)) return null;
    for (const cell of CELLS) {
      const c = verdict(scenario, cell, metric, "forminate", "forminate-npm");
      if (c.verdict === "missing") continue;
      if (c.verdict === "meaningful") t[c.lower === "a" ? "better" : "worse"]++;
      else if (c.verdict === "comparable") t.same++;
      else t.none++;
    }
    return t;
  };
  const tallyText = (t) => (!t ? "–" : `${t.better} / ${t.same} / ${t.worse}${t.none ? ` (+${t.none} n<5)` : ""}`);
  const inSession = (scenario, metric) =>
    ratios((cell) => value(scenario, cell, "forminate", metric), (cell) => value(scenario, cell, "forminate-npm", metric));

  const CHANGE_METRICS = [
    ...PROFILES.map((p) => ({ scenario: `cold:${p}`, metric: "readyMs", what: SCENARIO_LABEL[`cold:${p}`] ?? `Cold load, ${profileLabel(p)}` })),
    { scenario: "warm", metric: "mountReadyMs", what: "Warm re-mount" },
    ...TYPING_CPUS.map((c) => ({ scenario: `typing:cpu${c}`, metric: "keyLatencyMedianMs", what: `Keystroke latency, CPU ${c}×` })),
    ...TYPING_CPUS.slice(0, 1).map((c) => ({ scenario: `typing:cpu${c}`, metric: "renderMs", what: `Render time while typing, CPU ${c}×` })),
    { scenario: "submit", metric: "clickToErrorsMs", what: "Empty submit" },
    { scenario: "fill", metric: "fillRenderMs", what: "Fill: React render time" },
    { scenario: "fill", metric: "fillTaskMs", what: "Fill: main-thread task time" },
    { scenario: "fill", metric: "clickToSubmitMs", what: "Fill: submit click → onSubmit" },
    { scenario: "memory", metric: "heapAboveBlankKB", what: "Memory above the blank page" },
    { scenario: "bundle", metric: "gzipKB", what: "Bundle before ready (gzip)" },
  ].filter((x) => (x.scenario === "bundle" ? R.bundle : R.summary?.[x.scenario]));

  const inRows = CHANGE_METRICS.map((x) => ({ ...x, r: inSession(x.scenario, x.metric), t: tally(x.scenario, x.metric) }));
  const UNCHANGED = ["forminate-npm", "rhf", "formik"].filter((id) => VARIANTS.some((x) => x.id === id) && B.config.variants.includes(id));
  const crossRows = CHANGE_METRICS.map((x) => ({
    ...x,
    r: ratios((cell) => value(x.scenario, cell, "forminate", x.metric), (cell) => valueB(x.scenario, cell, "forminate", x.metric)),
    // The builds that did not change between the runs show the drift between the sessions.
    drift: UNCHANGED.map((id) => [id, ratios((cell) => value(x.scenario, cell, id, x.metric), (cell) => valueB(x.scenario, cell, id, x.metric))]).filter(([, r]) => r),
  }));
  const driftText = (drift) => (drift.length ? drift.map(([id, r]) => `${short(id)} ${ratioText(r.geo)}`).join(" · ") : `not measured on ${bDay}`);
  const drifted = crossRows.filter((x) => x.drift.some(([, r]) => r.geo < 0.9 || r.geo > 1.1)).map((x) => x.what);

  // Every metric the two react-forminate variants share, for the in-session comparison.
  const allRows = [];
  for (const scenario of ["cold:none", "cold:cpu4", "cold:cpu4-net", "warm", "typing:cpu1", "typing:cpu4", "submit", "fill", "memory"].filter((k) => R.summary?.[k])) {
    const metrics = [];
    for (const cell of CELLS) for (const k of Object.keys(R.summary[scenario]?.[cell]?.["forminate-npm"]?.metrics ?? {})) if (!metrics.includes(k)) metrics.push(k);
    for (const metric of metrics) {
      const x = inSession(scenario, metric);
      if (x) allRows.push(`| ${SCENARIO_LABEL[scenario] ?? scenario} | \`${metric}\` | ${ratioText(x.geo)} | ${rangeText(x)} | ${tallyText(tally(scenario, metric))} |`);
    }
  }

  const blankRows = [
    ...PROFILES.map((p) => [`${SCENARIO_LABEL[`cold:${p}`] ?? `Cold load, ${profileLabel(p)}`}: ready (ms)`, stB(`cold:${p}`, "blank", "blank", "readyMs")?.median, st(`cold:${p}`, "blank", "blank", "readyMs")?.median]),
    ["JS heap after GC (KB)", stB("memory", "blank", "blank", "heapUsedKB")?.median, st("memory", "blank", "blank", "heapUsedKB")?.median],
    ["Bytes the page requests (gzip KB)", (B.bundle?.perCell?.["blank|blank"]?.all?.gzip ?? NaN) / 1024, (R.bundle?.perCell?.["blank|blank"]?.all?.gzip ?? NaN) / 1024],
  ].map(([what, a, b]) => `| ${what} | ${fmt(a)} | ${fmt(b)} | ${a > 0 && b > 0 ? ratioText(b / a) : "–"} |`);

  // Totals of both runs, computed the same way (median ÷ best median of the same session, geometric mean).
  const totalsOf = (src, vals, variants) =>
    Object.fromEntries(
      GROUPS.map((g) => {
        const rs = Object.fromEntries(variants.map((x) => [x, []]));
        for (const e of g.entries) {
          for (const cell of CELLS) {
            const present = variants.map((x) => [x, vals(e.scenario, cell, x, e.metric)]).filter(([, y]) => Number.isFinite(y));
            if (present.length < 2) continue;
            const best = Math.min(...present.map(([, y]) => y));
            if (best > 0) for (const [x, y] of present) rs[x].push(y / best);
          }
        }
        return [g.key, Object.fromEntries(Object.entries(rs).map(([x, list]) => [x, list.length ? Math.exp(list.reduce((t, y) => t + Math.log(y), 0) / list.length) : null]))];
      })
    );
  const oldTotals = totalsOf(B, valueB, B.config.variants);
  const totalsRows = VARIANTS.map(
    (x) => `| ${x.label} | ${GROUPS.map((g) => `${oldTotals[g.key]?.[x.id] ? fmt(oldTotals[g.key][x.id], "×") : "not measured"} → ${TOTALS.find((t) => t.key === g.key)?.geo[x.id] ? fmt(TOTALS.find((t) => t.key === g.key).geo[x.id], "×") : "not measured"}`).join(" | ")} |`
  );

  const changeChart = chart("change-in-session", `This branch ÷ ${NPM_VERSION} in the same session`, (standalone) =>
    simpleBars({
      title: `This branch ÷ react-forminate ${NPM_VERSION}, same session`,
      subtitle: ["geometric mean over the forms of the ratio of the two medians", "lower is better · 1.0 = unchanged"],
      unit: "×",
      rows: inRows.map((x) => ({ label: x.what, value: x.r?.geo, cls: "s1", status: "not measured", note: x.r ? `range ${rangeText(x.r)} over ${x.r.n} forms` : "" })),
      ref: 1,
      refLabel: "1.0 = unchanged",
      width: 660,
      standalone,
    })
  );

  md(`## What changed since the ${bDay} report

The ${bDay} report measured this branch before the performance work (git \`${(bGit.sha ?? "?").slice(0, 7)}\`${bDirty}), next to the published ${NPM_VERSION}, React Hook Form and Formik. Its results are kept in \`${path.relative(ROOT, BEFORE_FILE)}\`. There are two ways to compare.

**In the same session: this branch against ${NPM_VERSION}.** ${NPM_VERSION} is what the branch started from, measured interleaved with it in this run, so these ratios carry no drift between days. A ratio below 1 means this branch is faster or smaller. "Better / same / worse" counts the forms by the runner's rule (medians more than 10 % apart and IQRs not overlapping).

| Metric | This branch ÷ ${NPM_VERSION} | Change | Range over the forms | Better / same / worse |
|---|---:|---:|---:|---:|
${inRows.map((x) => `| ${x.what} | ${ratioText(x.r?.geo)} | ${changeText(x.r?.geo)} | ${rangeText(x.r)} | ${tallyText(x.t)} |`).join("\n")}`);
  figure(changeChart);
  md(`<details>
<summary>Every metric the two react-forminate builds share (${allRows.length})</summary>

Geometric mean over the forms of this branch's median ÷ ${NPM_VERSION}'s median. Counts, pooled and informational metrics get no verdict ("–").

| Scenario | Metric | Ratio | Range | Better / same / worse |
|---|---|---:|---:|---:|
${allRows.join("\n")}

</details>

**Across sessions: this branch now against this branch on ${bDay}.** This compares two runs on different days (the ${bDay} data itself came from two sessions that day), so machine state can move every number. The last column shows how far the builds that are the same in both runs moved between them (geometric mean over the forms): that is the drift to allow for.${drifted.length ? ` At least one of them moved by more than 10 % on ${drifted.length} of the ${crossRows.length} metrics (${drifted.join("; ")}). For those, the cross-session ratio is not a reliable measure of what the branch changed; the in-session table above is.` : ""}

| Metric | Now ÷ ${bDay} (this branch) | Range over the forms | Unchanged builds, now ÷ ${bDay} (drift) |
|---|---:|---:|---|
${crossRows.map((x) => `| ${x.what} | ${ratioText(x.r?.geo)} | ${rangeText(x.r)} | ${driftText(x.drift)} |`).join("\n")}

The blank page (React and the harness, no form library) in both runs:

| Blank page | ${bDay} | Now | Now ÷ ${bDay} |
|---|---:|---:|---:|
${blankRows.join("\n")}

**Totals of both reports**, each against the best variant of its own session (see "Totals" below), as ${bDay} → now:

| Variant | ${GROUPS.map((g) => g.label).join(" | ")} |
|---|${GROUPS.map(() => "---:").join("|")}|
${totalsRows.join("\n")}

Read this table with care: each ratio is against the best variant of its own session, so a variant whose code did not change still moves when the best one moves. Formik's fill going from 1.36× to 1.76× is RHF getting faster between the runs, not Formik getting slower, and the same drift understates this branch's improvement on fill. For what changed in this branch, use the in-session table above.`);
  parts.splice(CHANGES_AT, 0, ...parts.splice(start));
} else if (BEFORE_FILE) warnings.push(`--before: ${path.relative(ROOT, BEFORE_FILE)} not found, no "What changed" section`);

// --- 5. per-form charts -------------------------------------------------------------------------

const FORM_CHARTS = [
  ...PROFILES.map((p) => ({
    id: `cold-${p}-ready`,
    scenario: `cold:${p}`,
    metric: "readyMs",
    unit: "ms",
    section: "Cold load",
    title: `Cold load, ${profileLabel(p)}: ready for the user`,
    sub: "navigation start → every control visible and submit present",
  })),
  { id: "warm-mount", scenario: "warm", metric: "mountReadyMs", unit: "ms", section: "Warm re-mount", title: "Warm re-mount: mount → ready", sub: "median of re-mounts 2–10 in one page; code cached, nothing suspends" },
  ...TYPING_CPUS.map((c) => ({
    id: `typing-cpu${c}-latency`,
    scenario: `typing:cpu${c}`,
    metric: "keyLatencyMedianMs",
    unit: "ms",
    section: "Typing",
    title: `Typing, CPU ${c}×: keystroke → next frame`,
    sub: "per run: median of 20 keystrokes; headless Chrome, so no vsync wait is included",
  })),
  { id: "typing-commits", scenario: `typing:cpu${TYPING_CPUS[0] ?? 1}`, metric: "commits", unit: "commits", section: "Typing", title: `Typing, CPU ${TYPING_CPUS[0] ?? 1}×: React commits for 20 keystrokes`,
    sub: "Profiler commits of the form, first key → 1 s after the last" },
  { id: "submit-errors", scenario: "submit", metric: "clickToErrorsMs", unit: "ms", section: "Empty submit", title: "Empty submit: click → all errors visible", sub: "click event timestamp → the expected number of error messages are in the DOM" },
  { id: "fill-render", scenario: "fill", metric: "fillRenderMs", unit: "ms", section: "Fill and submit", title: "Fill and submit: React render time", sub: "summed Profiler actualDuration, first fill step → 300 ms after onSubmit" },
  { id: "fill-submit", scenario: "fill", metric: "clickToSubmitMs", unit: "ms", section: "Fill and submit", title: "Fill and submit: submit click → onSubmit", sub: "after a valid fill; react-forminate validates asynchronously first" },
  { id: "memory-heap", scenario: "memory", metric: "heapAboveBlankKB", unit: "KB", section: "Memory", title: "Memory: JS heap above the blank page", sub: "after two forced GCs; includes the code the page loaded" },
  { id: "bundle-before-ready", scenario: "bundle", unit: "KB", section: "Bundle", title: "Bundle: gzip KB requested before ready", sub: "same-origin JS and CSS minus what the blank page of the same build requested", whiskers: false },
].filter((c) => (c.scenario === "bundle" ? R.bundle : R.summary?.[c.scenario]));

function formChart(def) {
  const groups = CELLS.map((cell) => ({
    key: cell,
    label: cellLabel(cell),
    items: VARIANTS.map((x) => {
      if (def.scenario === "bundle") {
        const kb = bundleKB(x.id, cell);
        return { series: x.id, value: kb, status: kb === null ? "no data" : undefined };
      }
      const s = st(def.scenario, cell, x.id, def.metric);
      return s
        ? { series: x.id, value: s.median, p25: s.p25, p75: s.p75, n: s.n, cv: s.cv, flag: noisy(s) ? ` ${DAGGER}` : "" }
        : { series: x.id, value: null, status: whyMissing(def.scenario, cell, x.id) };
    }),
  }));
  // A variant left out of the scenario on purpose is left out of the chart (colours stay with their variant).
  const series = SERIES.filter((x) => !notMeasured(def.scenario, x.key));
  const left = SERIES.filter((x) => notMeasured(def.scenario, x.key)).map((x) => x.label);
  return chart(def.id, def.title, (standalone) =>
    groupedBars({
      title: def.title,
      subtitle: [
        def.sub,
        `${def.whiskers === false ? "deterministic, one value per form" : `median, whiskers p25–p75; ${DAGGER} = CV > ${NOISY_CV * 100} % (noisy)`}${left.length ? `; ${left.join(", ")} not measured here (by design)` : ""}`,
      ],
      unit: def.unit,
      decimals: def.decimals,
      series,
      groups,
      whiskers: def.whiskers !== false,
      splitKeys: LARGE,
      standalone,
    })
  );
}

md(`## Per-form results

Bars are medians; whiskers span the 25th to 75th percentile of the measured runs; hover a bar for n and the coefficient of variation. When the large forms would squash the others, they get their own panel with its own scale. Every number is also in the full table below.`);
let lastSection = null;
for (const def of FORM_CHARTS) {
  if (def.section !== lastSection) {
    md(`### ${def.section}`);
    lastSection = def.section;
  }
  figure(formChart(def));
}

// --- 6. full table ------------------------------------------------------------------------------

const SCENARIO_ORDER = ["cold:none", "cold:cpu4", "cold:cpu4-net", "warm", "typing:cpu1", "typing:cpu4", "submit", "fill", "memory"].filter((s) => R.summary?.[s]);
const fullTables = SCENARIO_ORDER.map((scenario) => {
  const metrics = [];
  for (const cell of CELLS) {
    for (const x of VARIANTS) for (const k of Object.keys(R.summary[scenario]?.[cell]?.[x.id]?.metrics ?? {})) if (!metrics.includes(k)) metrics.push(k);
  }
  // derived "above blank" metrics next to the metric they are derived from
  for (const [derived, base] of [["readyAboveBlankMs", "readyMs"], ["heapAboveBlankKB", "heapUsedKB"]]) {
    if (!metrics.includes(derived) || !metrics.includes(base)) continue;
    metrics.splice(metrics.indexOf(derived), 1);
    metrics.splice(metrics.indexOf(base) + 1, 0, derived);
  }
  const rows = [];
  for (const cell of CELLS) {
    for (const metric of metrics) {
      const cells = VARIANTS.map((x) => fmtStat(st(scenario, cell, x.id, metric), metric.includes("Pooled") ? null : scenario, cell));
      if (cells.every((c) => c === "–")) continue;
      rows.push(`| ${cellLabel(cell)} | \`${metric}\` | ${cells.join(" | ")} | ${verdictText(scenario, cell, metric)} |`);
    }
  }
  return `<details>
<summary>${SCENARIO_LABEL[scenario] ?? scenario} (${metrics.length} metrics × ${CELLS.length} forms)</summary>

| Form | Metric | ${VARIANTS.map((x) => x.short).join(" | ")} | Meaningful differences |
|---|---|${VARIANTS.map(() => "---:").join("|")}|---|
${rows.join("\n")}

</details>`;
});
md(`## Full results table

Median [p25–p75] per variant; ${DAGGER} marks a coefficient of variation above ${NOISY_CV * 100} % (noisy); (n=…) appears when a cell has fewer measured runs than configured. The last column lists every pair whose difference is meaningful by the rule above, as "lower < higher ratio"; pairs not listed are comparable. Pooled metrics (all keystrokes or mounts of all runs, which are not independent samples), counts and informational metrics get no verdict. Units: \`…Ms\` milliseconds, \`…KB\` kibibytes, the rest are counts. Definitions are in the benchmark README.

${fullTables.join("\n\n")}`);

// --- 7. functional results ----------------------------------------------------------------------

const q = (s) => `"${s}"`;
function checkSummary(cell, variant) {
  const runs = (R.samples ?? []).filter((s) => s.kind === "checks" && s.cell === cell && s.variant === variant && !s.warmup);
  if (!runs.length) return "not run";
  const bad = runs.filter((s) => s.status !== "ok");
  if (bad.length) return `${bad[0].status}: ${bad[0].reason ?? ""}`;
  const list = runs.flatMap((s) => s.extra?.checks ?? []);
  if (!list.length) return "–";
  const failed = list.filter((c) => !c.pass);
  const detail = (c) => {
    const d = c.details ?? {};
    const bits = [];
    if (d.alerts) bits.push(`errors shown: ${d.alerts.length ? d.alerts.map(q).join(", ") : "none"}`);
    if (d.submitted !== undefined) bits.push(`onSubmit called: ${d.submitted ? "yes" : "no"}`);
    if (d.missing?.length && d.unexpected?.length === d.missing.length) bits.push("same number of errors as expected, different text");
    if (d.options !== undefined) bits.push(`options: ${d.options}`);
    return `${q(c.name)} (${bits.join("; ")})`;
  };
  return failed.length ? `FAIL ${list.length - failed.length}/${list.length}: ${failed.map(detail).join("; ")}` : `pass ${list.length}/${list.length}`;
}
function errorTextSummary(f, variant, cell) {
  const okRuns = R.status?.[`submit|${cell}|${variant}`]?.ok;
  const count = (list) => {
    const m2 = new Map();
    for (const t of list ?? []) m2.set(t, (m2.get(t) ?? 0) + 1);
    const items = [...m2].map(([t, n]) => (n > 1 ? `${q(t)} ×${n}` : q(t)));
    return items.length > 4 ? `${items.slice(0, 3).join(", ")} and ${items.length - 3} more` : items.join(", ");
  };
  return `differs in ${f.count}${okRuns ? `/${okRuns}` : ""} runs: missing ${count(f.missing) || "none"}; shown instead ${count(f.unexpected) || "none"}`;
}
const funcRows = [];
const notes = [];
for (const cell of CELLS) {
  for (const x of VARIANTS) {
    const f = R.functional?.[`${cell}|${x.id}`];
    if (!f) {
      funcRows.push(`| ${cellLabel(cell)} | ${x.short} | not run | – | – | – |`);
      continue;
    }
    const fill = f.fillValues.pass + f.fillValues.fail ? `${f.fillValues.fail ? "FAIL " : "pass "}${f.fillValues.pass}/${f.fillValues.pass + f.fillValues.fail}` : notMeasured("fill", x.id) ? "not measured (by design)" : "not run";
    const errorTexts = f.findings.filter((y) => y.kind === "error-texts");
    const other = f.findings.filter((y) => y.kind !== "error-texts" && y.kind !== "check");
    funcRows.push(
      `| ${cellLabel(cell)} | ${x.short} | ${fill} | ${checkSummary(cell, x.id)} | ${errorTexts.length ? errorTexts.map((y) => errorTextSummary(y, x.id, cell)).join("; ") : "match"} | ${
        other.length ? other.map((y) => `${y.kind} in ${y.scenario} ×${y.count}${y.reason ? `: ${y.reason}` : ""}${y.diffs ? `: ${JSON.stringify(y.diffs)}` : ""}`).join("; ") : "none"
      } |`
    );
    // collapse notes that differ only in a millisecond value into one with the range
    const grouped = new Map();
    for (const n of f.notes ?? []) {
      const key = n.replace(/\d+(\.\d+)? ms/g, "# ms");
      const nums = [...n.matchAll(/(\d+(?:\.\d+)?) ms/g)].map((y) => Number(y[1]));
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(...nums);
    }
    for (const [key, nums] of grouped) {
      const lo = Math.min(...nums);
      const hi = Math.max(...nums);
      notes.push(`${cellLabel(cell)} · ${x.short}: ${nums.length ? key.replace("# ms", lo === hi ? `${lo} ms` : `${lo}–${hi} ms`) : key}`);
    }
  }
}
const funcFails = funcRows.filter((r) => /FAIL|differs|timeout|failed|fatal|error/.test(r.split("|").slice(3).join("|"))).length;
md(`## Functional results

Every variant must submit the spec's values after a valid fill (after normalisation, listed below), show exactly the spec's error texts on an empty submit, and pass the spec's behaviour checks (\`conditional\` and \`dependent\` only). ${funcFails ? `${funcFails} form × variant row${funcFails > 1 ? "s have" : " has"} a finding.` : "No findings."}

| Form | Variant | Fill: values submitted | Spec checks | Empty submit: error texts | Other findings |
|---|---|---|---|---|---|
${funcRows.join("\n")}
${notes.length ? `
<details>
<summary>Normalisation notes (${notes.length})</summary>

${notes.map((n) => `- ${n.replace(/\|/g, "\\|")}`).join("\n")}

</details>` : ""}`);

// --- 8. lines of code ---------------------------------------------------------------------------

const LIBS = [
  { id: "forminate", label: "react-forminate (one file for both builds)", cls: "s1" },
  { id: "rhf", label: "React Hook Form + zod", cls: "s3" },
  { id: "formik", label: "Formik + Yup", cls: "s4" },
];
const FORM_IDS = [...new Set(CELLS.map((c) => c.split("@")[0]))];
const loc = {};
for (const f of FORM_IDS) {
  loc[f] = {};
  for (const lib of LIBS) {
    const p = path.join(ROOT, "src", "forms", f, `${lib.id}.tsx`);
    loc[f][lib.id] = fs.existsSync(p) ? countLoc(fs.readFileSync(p, "utf8")) : null;
  }
}
const locTotal = Object.fromEntries(LIBS.map((l) => [l.id, FORM_IDS.reduce((s, f) => s + (loc[f][l.id] ?? 0), 0)]));
const locChart = chart("loc", "Lines of code per form implementation", (standalone) =>
  groupedBars({
    title: "Lines of code per form implementation",
    subtitle: ["non-blank, non-comment lines of src/forms/<form>/<library>.tsx (imports and types included)", "one file per form and library; the large form is a single generator for any size"],
    unit: "lines",
    decimals: 0,
    series: LIBS.map((l) => ({ key: l.id, label: l.label, cls: l.cls })),
    groups: FORM_IDS.map((f) => ({ key: f, label: f, items: LIBS.map((l) => ({ series: l.id, value: loc[f][l.id] })) })),
    whiskers: false,
    standalone,
  })
);
md(`## Lines of code

Non-blank, non-comment lines of each implementation file (the same counter as the benchmark UI). Both react-forminate variants run the same form files; they differ only in the library build underneath (this branch or the published ${NPM_VERSION}). Shared files (\`form.css\`, \`dependent/data.ts\`) are not counted for anyone. Fewer lines is not automatically better: react-forminate's forms are mostly a configuration object, the others are JSX plus a schema.

| Form | ${LIBS.map((l) => l.label).join(" | ")} |
|---|${LIBS.map(() => "---:").join("|")}|
${FORM_IDS.map((f) => `| ${f} | ${LIBS.map((l) => loc[f][l.id] ?? "–").join(" | ")} |`).join("\n")}
| **total** | ${LIBS.map((l) => `**${locTotal[l.id]}**`).join(" | ")} |`);
figure(locChart);

// --- 9. bundle ----------------------------------------------------------------------------------

if (R.bundle) {
  const kb = (bytes) => fmt(bytes / 1024);
  const blankRows = Object.values(R.bundle.perCell)
    .filter((x) => x.cell === "blank")
    .map((x) => `| blank page (${x.variant === "blank" ? "this branch's build" : "npm build"}) | ${kb(x.all.gzip)} KB in ${x.all.files} file${x.all.files === 1 ? "" : "s"} |`);
  const differed = Object.values(R.bundle.perCell).filter((x) => x.requestSetsDiffered).map((x) => `${short(x.variant)} · ${x.cell}`);
  const lib = R.bundle.libraryCode ?? {};
  md(`## Bundle size

gzip -9 of the same-origin JS and CSS files each cold load (no throttling) requested, read from the build output, minus the files the blank page of the same build requested (React, the harness). "Before ready" counts the files requested before the form was ready; "all" adds what arrived within 500 ms after the first paint (react-forminate ${NPM_VERSION} preloads its other field types when idle; this branch imports the field types a form needs before its first render and preloads nothing else). Sizes are in KB (1024 bytes) and do not depend on the run.

| Form | ${VARIANTS.map((x) => `${x.short}: before ready (all)`).join(" | ")} |
|---|${VARIANTS.map(() => "---:").join("|")}|
${CELLS.map((cell) => `| ${cellLabel(cell)} | ${VARIANTS.map((x) => { const c = R.bundle.perCell[`${x.id}|${cell}`]; return c ? `${kb(c.beforeReady.gzip)} (${kb(c.all.gzip)})` : "–"; }).join(" | ")} |`).join("\n")}

**Library-only code**: files a variant requested on any form that no other variant and no blank page requested, minus the form implementations themselves. For RHF this includes zod and the resolver, for Formik Yup.

| Variant | gzip KB | Files | Built from |
|---|---:|---:|---|
${VARIANTS.map((x) => { const c = lib[x.id]; if (!c) return `| ${x.label} | – | – | – |`; const from = [...new Set(c.paths.flatMap((p) => p.from))].slice(0, 6).map((s) => `\`${s}\``).join(", "); return `| ${x.label} | ${kb(c.gzip)} | ${c.files} | ${from || "–"}${c.paths.length > 6 ? ", …" : ""} |`; }).join("\n")}

| Baseline | Size |
|---|---|
${blankRows.join("\n")}${differed.length ? `\n\nThe set of requested files varied between runs for: ${differed.join(", ")} (the union is counted).` : ""}`);
}

// --- 10. root cause -----------------------------------------------------------------------------

function resolveTokens(text) {
  return stripComments(text).replace(/\{\{([^}]+)\}\}/g, (all, key) => {
    const bits = key.split("|");
    if (bits.length === 4 || bits.length === 5) {
      // {{scenario|cell|variant|metric}} = median; a fifth part picks another statistic (p25, p75, min, max, n)
      const val = bits.length === 4 ? value(...bits) : st(...bits.slice(0, 4))?.[bits[4]];
      if (Number.isFinite(val)) return num(val);
    }
    warnings.push(`root-cause.md: unresolved token ${all}`);
    return "n/a";
  });
}
const rootCause = readIf(path.join(REPORT_DIR, "root-cause.md"));
if (rootCause) md(resolveTokens(rootCause));
else {
  warnings.push("report/root-cause.md is missing");
  md("## Root-cause analysis (react-forminate)\n\n*(missing: report/root-cause.md)*");
}

// --- 11. narrative: pros and cons, recommendations ----------------------------------------------

md(`## Pros and cons\n\n${narrativeSection("Pros and cons") ?? notWritten}`);
md(`## Recommendations\n\n${narrativeSection("Recommendations") ?? notWritten}`);

// --- 12. methodology and limitations ------------------------------------------------------------

// Raw stylesheet sizes, read from the builds this report was made next to.
const cssKB = (dir, prefix) => {
  const assets = path.join(ROOT, dir, "assets");
  const f = fs.existsSync(assets) ? fs.readdirSync(assets).find((x) => x.startsWith(prefix) && x.endsWith(".css")) : null;
  return f ? `${fmt(fs.statSync(path.join(assets, f)).size / 1024)} KB raw` : null;
};
const CSS_SIZES = [["dist", "this branch"], ["dist-npm", NPM_VERSION]]
  .map(([dir, what]) => (cssKB(dir, "react-forminate-") ? `${cssKB(dir, "react-forminate-")} in ${what}` : null))
  .filter(Boolean)
  .join(", ") || "size not read: no build found";
const FORM_CSS = cssKB("dist", "form-") ?? "small";

const noisyList = [];
for (const def of FORM_CHARTS.filter((d) => d.scenario !== "bundle")) {
  for (const cell of CELLS) {
    for (const x of VARIANTS) {
      const s = st(def.scenario, cell, x.id, def.metric);
      if (noisy(s)) noisyList.push({ def, cell, x, s });
    }
  }
}
noisyList.sort((a, b) => b.s.cv - a.s.cv);
const charted = FORM_CHARTS.filter((d) => d.scenario !== "bundle").length * CELLS.length * VARIANTS.length;
const statusRows = nonOk.map(([k, s]) => {
  const [scenario, cell, variant] = k.split("|");
  const counts = ["ok", "timeout", "fatal", "failed", "error", "skipped"].filter((c) => s[c]).map((c) => `${c} ${s[c]}`).join(", ");
  return `| ${scenario} | ${cellLabel(cell)} | ${short(variant)} | ${counts} | ${(s.reasons ?? []).join("; ").replace(/\|/g, "\\|") || "–"} |`;
});
const totalSamples = (R.samples ?? []).length;
function sessionText() {
  return SESSIONS.map((x, i) => {
    const stopped = x.interrupted && i < SESSIONS.length - 1 ? "; stopped on purpose after its last complete scenario, the rest was measured in the next session" : "";
    const load = x.loadAvgAtStart ? `; load average ${x.loadAvgAtStart[0]} → ${x.loadAvgAtEnd?.[0] ?? ENV.loadAvgAtEnd?.[0] ?? "?"}` : "";
    return `session ${i + 1}: ${x.durationMin} min, \`node scripts/bench.mjs${x.args?.length ? ` ${x.args.join(" ")}` : ""}\`${load}${stopped}`;
  }).join("; ");
}
md(`## Methodology and limitations

**Procedure.** ${totalSamples} page loads in ${measuringMin} minutes of measuring${MULTI ? ` over ${SESSIONS.length} sessions (${sessionText()})` : ""}. Every measurement opens a fresh browser context (cold cache, no shared state) on a production build served by \`vite preview\` on 127.0.0.1: \`dist/\` for this branch, \`dist-npm/\` for the npm build, the same React in both. Variants are interleaved round by round in a seeded random order, so drift in machine state (temperature, background load) spreads over all variants instead of landing on one. React render time comes from \`<Profiler>\` with \`react-dom/profiling\` for every variant; main-thread time from CDP \`Performance.getMetrics\`; readiness from a \`MutationObserver\` that waits until every control of the spec is visible and the submit button exists. The README in the benchmark folder defines every metric.

**Statistics.** Per variant, form and metric: median, p25, p75 (R type 7), p95, min, max, mean, sd and CV over the measured runs. Meaningful = medians differ by more than 10 % and the IQRs do not overlap; fewer than 5 runs on either side gives no verdict. The report applies the rule to all ${pairs.length} pairs of variants (the runner's console summary covers four). With 5–10 runs, quartiles are coarse: a "meaningful" verdict is strong evidence of a real difference on this machine; "comparable" means no difference was demonstrated, not that there is none.

**Noisy results.** ${noisyList.length} of ${charted} charted medians have a coefficient of variation above ${NOISY_CV * 100} % (marked ${DAGGER}).${
  noisyList.length
    ? ` Treat them as rough. The CV uses the mean and standard deviation, so a single outlier run inflates it: a high CV next to a tight IQR means a stable median with an occasional outlier, while a wide IQR means the whole distribution is spread. Most of these are metrics of a few milliseconds (warm re-mounts, keystrokes at CPU 1×, empty submit), where scheduling jitter of 1–3 ms is a large fraction.

<details>
<summary>Charted results with CV above ${NOISY_CV * 100} % (${noisyList.length})</summary>

| Scenario | Form | Variant | Metric | Median [p25–p75] | CV | n |
|---|---|---|---|---:|---:|---:|
${noisyList.map(({ def, cell, x, s }) => `| ${def.scenario} | ${cellLabel(cell)} | ${x.short} | \`${def.metric}\` | ${fmtStat(s).replace(` ${DAGGER}`, "")} | ${Math.round(s.cv * 100)} % | ${s.n} |`).join("\n")}

</details>`
    : ""
}

**Samples that were not ok.** ${
  statusRows.length
    ? `${statusRows.length} cell${statusRows.length > 1 ? "s" : ""}:

| Scenario | Form | Variant | Samples | Reasons |
|---|---|---|---|---|
${statusRows.join("\n")}`
    : "None: every measurement in every cell completed."
}

**Limitations.**

- **One machine, headless Chrome.** Absolute numbers do not transfer to other hardware; ratios travel better, not perfectly. CPU throttling is Chrome's emulation of a slower main thread, not a slow phone.
- **CPU frequency was not pinned** (governor \`${m.cpuGovernor ?? "?"}\`; changing it needs root). Turbo and thermal state move absolute numbers; interleaving spreads that over all variants, and the IQRs show it.
- **No vsync wait in headless Chrome.** A frame is produced right after the input task, so keystroke latency here is processing latency. On a real display every library pays an extra 0–16.7 ms (60 Hz) per keystroke, and differences of a few milliseconds can disappear into, or be rounded up to, one frame.
- **Network emulation** is DevTools request-level throttling over HTTP/1.1 from \`vite preview\`; no TCP/TLS handshakes or slow start. A CDN with HTTP/2 and Brotli would shorten request waterfalls for every variant, most for react-forminate ${NPM_VERSION}, which requests one chunk per field type after the form renders (this branch bundles the common field types and requests the others together, before the first render).
- **React's Suspense reveal throttle** (300 ms after a fallback is shown, restarted when one is hidden) dominates react-forminate ${NPM_VERSION}'s cold load on a fast machine and makes its cold numbers move in ~300 ms steps; see the root-cause analysis. It is real for users of that version. This branch renders its field types without Suspense (only a type added with \`registerField\` keeps a boundary, and none of these forms uses one).
- **Default validation timing differs by design** and was not tuned: RHF validates on submit and then on change, Formik on every change and blur, react-forminate on blur with a 500 ms debounce. Typing, empty submit and fill exercise different code paths per library; that is the default experience, which is what was measured.
- **The forms were written for this benchmark**, one implementation per library, following each library's documentation; another author could write faster or slower ones. The source is shown in the benchmark UI.
- **Profiler render time excludes** DOM mutation, layout, paint and work outside React (Formik's Yup promises, react-forminate's debounced validation); the CDP task times cover that.
- **A DevTools client is attached**, which makes \`console.*\` calls more expensive than for a real user; react-forminate ${NPM_VERSION}'s \`useField\` logs on every dependency notification (this branch no longer does), and it is not suppressed. Calls inside measured windows are counted (\`consoleLogs\`, \`fillConsoleLogs\` in the full table).
- **The profiling build of react-dom** is used for every variant (needed for \`<Profiler>\` timings in production); it is slower than the normal production build, and its overhead grows with the number of component renders, so it inflates the gaps for variants that render more (Formik and both react-forminate builds; see the commit counts) somewhat more than for React Hook Form (almost no renders). It cannot reverse the direction of the results, but treat the size of the render-heavy gaps as an upper bound.
- **Styling is not equalised.** Each variant loads its own stylesheet, as a real app would: react-forminate its default \`react-forminate.css\` (${CSS_SIZES}), React Hook Form and Formik a shared ${FORM_CSS} \`form.css\`. The extra CSS probably costs react-forminate some style and layout work in every timing (not measured separately).
- **Memory** is the V8 heap after forced GC and includes loaded code; differences of tens of KB are noise.
- **Five runs is a small sample.** Where a cell has 5 or fewer measured runs (${Object.entries(R.config.runsByScenario ?? {}).filter(([k, x]) => k !== "checks" && Object.values(x.cells ?? {}).some((n) => n <= 5)).map(([k]) => `\`${k}\``).join(", ") || "none here"}), p25 and p75 are the 2nd and 4th values, so one outlier moves a quartile and the IQR test is coarser: it misses smaller real differences, and a "meaningful" verdict rests on very few points. The rule is unchanged (medians more than 10 % apart and IQRs not overlapping); read "comparable" in these cells as "not shown to differ".`);

// --- 13. reproduce ------------------------------------------------------------------------------

md(`## How to reproduce

From the \`benchmark/\` folder, at git \`${sha.slice(0, 7)}\`:

\`\`\`sh
npm ci --prefix ..        # the library itself; its dist/ is the "this branch" variant
npm ci
npm run build             # library dist, typecheck, dist/ and dist-npm/
${SESSIONS.map((x, i) => `node scripts/bench.mjs${x.args?.length ? ` ${x.args.join(" ")}` : ""}   # ${MULTI ? `session ${i + 1}, ` : ""}${Math.round(x.durationMin)} min here`).join("\n")}
npm run report            # this report, from results/latest.json
\`\`\`

Each session writes \`results/<timestamp>.json\` and \`results/latest.json\`.${MULTI ? " With \`--resume <file> --keep <scenarios>\`, a session reuses the listed scenarios' samples from an earlier file of the same builds (it refuses if the builds differ) and writes one results file covering all sessions; that is how this report's \`results/latest.json\` was produced." : ""}${B ? ` Only \`latest.json\` and \`${path.relative(ROOT, BEFORE_FILE)}\`, the run "What changed" compares with, are committed; \`--before <file>\` picks another one and \`--before none\` leaves the section out.` : ""} Passing a session's \`--seed\` repeats its variant order; \`--quick\` is a 2-run smoke test that never claims a winner; \`--help\` lists the other options (forms, variants, scenarios, profiles, run counts). Close other programs and keep the machine on AC power while it runs. \`report/narrative.md\` holds the hand-written sections; \`report/root-cause.md\` the analysis (its numbers are filled in from the results).`);

// --- write ---------------------------------------------------------------------------------------

fs.mkdirSync(CHART_DIR, { recursive: true });
for (const f of fs.readdirSync(CHART_DIR)) if (f.endsWith(".svg")) fs.unlinkSync(path.join(CHART_DIR, f));
for (const c of charts) fs.writeFileSync(path.join(CHART_DIR, `${c.id}.svg`), `${c.file}\n`);

const mdOut = parts
  .map((p) => (p.type === "md" ? p.text : p.list.map((c) => `![${c.alt}](charts/${c.id}.svg)`).join("\n")))
  .join("\n\n");
fs.writeFileSync(path.join(REPORT_DIR, "benchmark-report.md"), `${mdOut}\n`);

const PAGE_CSS = `
:root { color-scheme: light dark; --bg: #ffffff; --fg: #191919; --muted: #666666; --line: #e7e7e7; --code: #f3f3f3; --link: #1f6fd1; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #191919; --fg: #efefef; --muted: #9c9c9c; --line: #303030; --code: #242424; --link: #6aa8f0; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 1120px; margin: 0 auto; padding: 32px 20px 72px; }
h1 { font-size: 28px; line-height: 1.25; margin: 0 0 8px; }
h2 { margin: 48px 0 12px; padding-top: 16px; border-top: 1px solid var(--line); font-size: 22px; }
h3 { margin: 28px 0 8px; font-size: 17px; }
p, li { max-width: 80ch; }
a { color: var(--link); }
code { font: 13px/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; background: var(--code); padding: 1px 4px; border-radius: 4px; }
pre { background: var(--code); padding: 12px 14px; overflow-x: auto; border-radius: 6px; }
pre code { padding: 0; background: none; }
:not(pre) > code { overflow-wrap: anywhere; }
.table-wrap { overflow-x: auto; margin: 12px 0 16px; }
table { border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
th, td { border-bottom: 1px solid var(--line); padding: 5px 10px; text-align: start; vertical-align: top; }
th { font-weight: 600; white-space: nowrap; }
figure.chart { margin: 16px 0; }
figure.chart svg { display: block; max-width: 100%; height: auto; }
.chart-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr)); gap: 0 20px; }
details { margin: 10px 0; border: 1px solid var(--line); border-radius: 6px; padding: 6px 12px; }
summary { cursor: pointer; font-weight: 600; }
blockquote { margin: 12px 0; padding: 6px 14px; border-inline-start: 3px solid var(--link); }
nav.toc { font-size: 14px; }
nav.toc ol { columns: 2; max-width: 640px; padding-inline-start: 20px; }
@media (max-width: 600px) {
  nav.toc ol { columns: 1; }
  /* charts keep their own size and scroll sideways rather than shrinking their text below legibility */
  figure.chart { overflow-x: auto; }
  figure.chart svg { max-width: none; }
}
`;
const headingId = (t) => t.toLowerCase().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
const h2s = parts.filter((p) => p.type === "md").flatMap((p) => [...p.text.matchAll(/^## (.+)$/gm)].map((x) => x[1]));
const toc = `<nav class="toc" aria-label="Contents"><ol>${h2s.map((h) => `<li><a href="#${headingId(h)}">${mdToHtml(h).replace(/^<p>|<\/p>$/g, "")}</a></li>`).join("")}</ol></nav>`;
let body = "";
let tocDone = false;
for (const p of parts) {
  if (p.type === "md") {
    // contents after the header block (title, run line and environment table)
    if (!tocDone && /^## /m.test(p.text)) {
      body += toc;
      tocDone = true;
    }
    body += mdToHtml(p.text);
  } else {
    const figs = p.list.map((c) => `<figure class="chart">${c.inline}</figure>`).join("");
    body += p.grid ? `<div class="chart-grid">${figs}</div>` : figs;
  }
  body += "\n";
}
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${TITLE}</title>
<style>${PAGE_CSS}${THEME_CSS}</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(REPORT_DIR, "benchmark-report.html"), html);

const rel = (p) => (p.startsWith(ROOT) ? path.relative(ROOT, p) : p);
console.log(`report: ${rel(path.join(REPORT_DIR, "benchmark-report.md"))}, ${rel(path.join(REPORT_DIR, "benchmark-report.html"))} (${Math.round(html.length / 1024)} KB), ${charts.length} charts in ${rel(CHART_DIR)}/`);
console.log(`input: ${rel(IN)} (${SESSIONS.length} session${SESSIONS.length > 1 ? "s" : ""} from ${SESSIONS[0].startedAt}, ${(R.samples ?? []).length} samples)`);
for (const w of warnings) console.warn(`warning: ${w}`);
