#!/usr/bin/env node
// npm run budget: fails if react-forminate's bundle cost goes over budget or stops being the smallest of the three
// libraries. The numbers are the runner's own bundle cost (gzip -9 above the blank page, see README "Bundle cost"),
// so they match the report: one cold load per form (no throttling) of forminate, rhf and formik, into a temporary
// results folder. results/latest.json is not touched. Like the runner it builds nothing: `npm run build` first.
//   node scripts/budget.mjs [--in <results.json>] [--max-form-kb 22.7] [--max-lib-kb 22.5]
// --in checks an existing results file (it must contain the cold:none scenario) instead of measuring.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIB = "forminate";
const OTHERS = ["rhf", "formik"];

const { values: opt } = parseArgs({
  options: {
    in: { type: "string" },
    "max-form-kb": { type: "string", default: "22.7" },
    "max-lib-kb": { type: "string", default: "22.5" },
  },
});
const MAX_FORM_KB = Number(opt["max-form-kb"]);
const MAX_LIB_KB = Number(opt["max-lib-kb"]);

function measure() {
  const out = mkdtempSync(path.join(os.tmpdir(), "forminate-budget-"));
  try {
    const args = [
      "scripts/bench.mjs",
      "--scenarios",
      "cold",
      "--profiles",
      "none",
      "--runs",
      "1",
      "--warmup",
      "0",
    ];
    args.push("--variants", [LIB, ...OTHERS].join(","), "--out", out);
    const run = spawnSync(process.execPath, args, {
      cwd: ROOT,
      stdio: "inherit",
    });
    if (run.status !== 0)
      throw new Error(`bench.mjs exited with ${run.status}`);
    return JSON.parse(readFileSync(path.join(out, "latest.json"), "utf8"));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const results = opt.in
  ? JSON.parse(readFileSync(path.resolve(opt.in), "utf8"))
  : measure();
const bundle = results.bundle;
if (!bundle)
  throw new Error("no bundle data: the results need the cold:none scenario");

const kb = (bytes) => bytes / 1024;
const failures = [];
const forms = Object.values(bundle.perCell)
  .filter((x) => x.variant === LIB)
  .map((x) => x.cell);

console.log(
  `\nbundle budget (gzip KB above the blank page, files requested before ready)`
);
console.log(
  `  ${"form".padEnd(12)} ${[LIB, ...OTHERS].map((v) => v.padStart(9)).join(" ")}`
);
for (const cell of forms) {
  const size = (v) => bundle.perCell[`${v}|${cell}`]?.beforeReady.gzip;
  const mine = kb(size(LIB));
  console.log(
    `  ${cell.padEnd(12)} ${[LIB, ...OTHERS].map((v) => (size(v) == null ? "-" : kb(size(v)).toFixed(1)).padStart(9)).join(" ")}`
  );
  if (mine > MAX_FORM_KB)
    failures.push(
      `${cell}: ${mine.toFixed(1)} KB before ready, budget ${MAX_FORM_KB} KB`
    );
  for (const other of OTHERS) {
    if (size(other) != null && size(LIB) >= size(other))
      failures.push(
        `${cell}: ${mine.toFixed(1)} KB is not smaller than ${other} (${kb(size(other)).toFixed(1)} KB)`
      );
  }
}

const lib = bundle.libraryCode?.[LIB];
if (!lib) throw new Error(`no library-only code for ${LIB} in the results`);
const libKb = kb(lib.gzip);
console.log(
  `  library-only code: ${[LIB, ...OTHERS].map((v) => `${v} ${bundle.libraryCode[v] ? kb(bundle.libraryCode[v].gzip).toFixed(1) : "-"} KB`).join(", ")}`
);
if (libKb > MAX_LIB_KB)
  failures.push(
    `library-only code: ${libKb.toFixed(1)} KB, budget ${MAX_LIB_KB} KB`
  );
for (const other of OTHERS) {
  const theirs = bundle.libraryCode[other];
  if (theirs && lib.gzip >= theirs.gzip)
    failures.push(
      `library-only code: ${libKb.toFixed(1)} KB is not smaller than ${other} (${kb(theirs.gzip).toFixed(1)} KB)`
    );
}

if (failures.length) {
  console.error(
    `\nover budget:\n${failures.map((f) => `  - ${f}`).join("\n")}`
  );
  process.exit(1);
}
console.log(
  `\nwithin budget (≤ ${MAX_FORM_KB} KB per form, ≤ ${MAX_LIB_KB} KB library-only, smallest of the three)`
);
