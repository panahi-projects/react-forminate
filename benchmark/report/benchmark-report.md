# react-forminate vs React Hook Form vs Formik: performance benchmark

Run 2026-12-14 10:18–11:50 UTC in 2 sessions (91 min of measuring) · git `5635331` on `feature/benchmark` (1 uncommitted path at run time) · headless Chrome 158.0.8127.88

| Item | Value |
|---|---|
| Machine | 12th Gen Intel(R) Core(TM) i7-12650H, 16 logical cores, 14.7 GB RAM, Ubuntu 26.04.1 LTS (Linux 7.0.0-44-generic (linux/x64)) |
| Power | CPU governor `powersave` (not pinned), on AC power: yes; load average 0.41 / 0.66 / 0.74 at start, 0.97 / 1.07 / 1.05 at end |
| Browser | Chrome 158.0.8127.88 (headless) driven by playwright-core 1.66.0; Node v26.14.0 |
| react-forminate | this branch: 1.1.0-beta.15 + working tree at the git sha above (../dist); npm: 1.1.0-beta.15 |
| Others | react-hook-form 7.93.0 + @hookform/resolvers 7.0.16 + zod 4.6.7; formik 2.4.9 + yup 1.7.1; react / react-dom 19.3.1 (profiling build); vite 6.4.6 |
| Git | `5635331f086aab7fb6a8a33c806e255c1ace07c9` |
| Builds | library dist d780ee0333eebcee, benchmark dist 62dd81928d2d9fec, npm-variant dist 4c413673906606f3 (sha256 prefixes) |

## What was measured

The same forms (`login`, `signup`, `contact`, `shipping`, `profile`, `conditional`, `dependent`, plus a generated `large` form at 50 and 200 fields) were written once per library following each library's documentation, and each was measured in four variants: **react-forminate (this branch)**, **react-forminate 1.1.0-beta.15 (npm)**, **React Hook Form + zod**, **Formik + Yup**. Every measurement loads a production build (`vite preview`) in a fresh headless-Chrome context and records, inside the page, when the form is ready for the user, how long keystrokes take to reach the next frame, how long an empty submit takes to show its errors, how long filling and submitting valid values takes and how much React work it causes, the JS heap after garbage collection, and the bytes downloaded. Cold loads run without throttling, at CPU 4× and at CPU 4× with a slow network. Each cell is measured 10 times in `cold:none`, `cold:cpu4`, `warm`, `typing:cpu1`; 5 times in `cold:cpu4-net`, `typing:cpu4`, `submit`, `fill`, `memory` after 1 warm-up round, with the four variants interleaved in a seeded random order (seed 1014997639 and 1014558922). **react-forminate 1.1.0-beta.15 (npm)** was not measured in `fill` and `memory`: it matches the branch build there except for message texts, which the functional checks cover. The measurements were taken in 2 sessions on the same builds: session 1 (10:18–11:16 UTC) measured `cold:none`, `cold:cpu4`, `cold:cpu4-net`, `warm`, `typing:cpu1`; session 2 (11:16–11:50 UTC) measured `typing:cpu4`, `submit`, `fill`, `memory`, `checks`. All variants of a scenario were measured in the same session, interleaved, so every comparison is within one session. Medians are reported with their interquartile range; a difference is called meaningful only if the medians differ by more than 10 % **and** the interquartile ranges do not overlap.

## Verdict

**react-forminate is not faster than React Hook Form or Formik. It is the slowest of the three on most runtime measures.** It wins on two things: it needs the **least code**, and it downloads the **least JavaScript**.

**Least code.** 541 lines across the 8 forms, against 642 for Formik and 683 for RHF: 16–21% less. It is shorter on 7 of the 8 forms; on the dependent-select form it is 3 lines longer.

**Smallest download.** About 19–22 KB gzip to show a form, against about 26 KB for Formik + Yup and about 39 KB for RHF + zod. These are increments above the shared React baseline of about 81 KB, so the difference in total page weight is smaller than it reads.

On this machine, the differences that matter are these.

**Loading the form**

| Measurement | react-forminate | RHF | Formik |
|---|---|---|---|
| Time to a usable form | **≈ 360 ms** (650 ms on `conditional`) | ≈ 50–57 ms | ≈ 50–57 ms |
| Same, at 4× slower CPU | **≈ 465–755 ms** | ≈ 150–235 ms | ≈ 150–235 ms |
| Same, at 4× CPU on a slow network (150 ms, 1.6 Mbps) | 200–310 ms behind RHF, 260–410 ms behind Formik | about 70–100 ms behind Formik | fastest |

- The form appears about 0.3 s later even on a fast machine, and a user can see that.
- About 300 ms of the delay is not CPU work. React 19 holds back each Suspense reveal for 300 ms. react-forminate lazy-loads one chunk per field type and hides the form until all of them have arrived, so it pays that wait once or twice.
- On a slow network, react-forminate's smaller download does not make up for its lazy-loading round-trips.

**Typing**

| Measurement | react-forminate | RHF | Formik |
|---|---|---|---|
| Per keystroke, 3–10 field forms, 4× CPU | 6.5–10 ms | ≈ 3–4 ms | 7–10 ms |
| Per keystroke, 200 fields, 4× CPU | 35 ms | 11 ms | 59 ms |
| React commits for 20 keystrokes | 20 | 0 | 40 |

- On ordinary forms, every library is well inside a 16 ms frame and none of these differences can be felt.
- On the 200-field form, react-forminate is **faster than Formik** but three times slower than RHF.
- RHF's inputs are uncontrolled, so typing never re-renders React.

**Filling a whole form**

| Measurement | react-forminate | RHF | Formik |
|---|---|---|---|
| React render time, 50 fields | 620 ms | 2.4 ms | 165 ms |
| React render time, 200 fields | 6.8 s | 5 ms | 1.6 s |
| Main-thread time, 200 fields | 15.7 s | 5.3 s | 9.6 s |

- Every change re-renders every field (see the root-cause analysis). This is the cost that grows with form size.

**Other measurements**

- **Re-mounting, empty-submit validation and memory:** every library takes under about 10 ms on normal forms, which is not perceptible. react-forminate is usually the slowest and uses the most memory: about 0.85–1.2 MB above a blank page, against 0.74–0.91 MB for RHF and 0.46–0.65 MB for Formik. The gap grows on the 200-field form, which re-mounts in 33 ms against 12 ms (RHF) and 8 ms (Formik).
- **This branch against the published 1.1.0-beta.15:** this branch is measurably slower in two places, by the report's own rule (more than 10% apart and IQRs not overlapping).
  - **Warm re-mount:** slower on 6 of 9 forms, by about 14–22% on small forms (about 1–1.5 ms) and by 29% and 45% on the 50- and 200-field forms.
  - **Empty-submit validation:** slower on 4 forms, by about 34–50% (a few ms).

  Cold load and typing are the same within noise. The cause has not been isolated by an experiment. The `LoadSignal` load-gate fix (root-cause §3) is a likely suspect for the mounts, and the `requiredMessage` fix may play a part in the submit difference, since the npm build renders different error text. Investigate before releasing.

**Honest bottom line.** For small and medium forms, react-forminate's runtime cost is invisible except for the extra ≈0.3–0.6 s before the form appears. For large forms it does the most work of the three while filling. The blog post's "Performance ✅" claim is not supported by these numbers. "Less code" and "smaller bundle" are.

All numbers are medians from one machine, headless Chrome, and forms written by us. Read the limitations section before quoting them.

## Totals

For each metric group, each variant's median on each form (and condition) is divided by the best variant's median on that form, and the ratios are averaged geometrically: **1.0 means best on every form; 2.0 means twice the best, typically**. The best variant overall can be above 1.0 if it is not the best on every form. These are ratios of medians; their spread is in the per-form charts and the full table. There is deliberately no single overall score: any weighting of cold load against typing against memory would be arbitrary.

![Cold load: geometric mean of median ÷ best median](charts/total-cold.svg)
![Warm mount: geometric mean of median ÷ best median](charts/total-warm.svg)
![Typing: geometric mean of median ÷ best median](charts/total-typing.svg)
![Empty submit: geometric mean of median ÷ best median](charts/total-submit.svg)
![Fill and submit: geometric mean of median ÷ best median](charts/total-fill.svg)
![Memory: geometric mean of median ÷ best median](charts/total-memory.svg)
![Bundle: geometric mean of median ÷ best median](charts/total-bundle.svg)

**Geometric mean of median ÷ best median** (lower is better):

| Variant | Cold load | Warm mount | Typing | Empty submit | Fill and submit | Memory | Bundle |
|---|---:|---:|---:|---:|---:|---:|---:|
| react-forminate (this branch) | 3.24× | 1.98× | 2.24× | 1.40× | 1.86× | 1.83× | 1.09× |
| react-forminate 1.1.0-beta.15 (npm) | 3.19× | 1.68× | 2.14× | 1.16× | not measured | not measured | 1.00× |
| React Hook Form + zod | 1.07× | 1.22× | 1.00× | 1.15× | 1.00× | 1.53× | 2.17× |
| Formik + Yup | 1.00× | 1.01× | 2.62× | 1.54× | 1.36× | 1.00× | 1.43× |

**Wins / comparable / losses** against each of the other 3 variants, over every form and condition in the group, using the runner's rule (meaningful = medians differ by more than 10 % and the IQRs do not overlap). Bundle sizes are deterministic, so for them only the 10 % threshold applies.

| Variant | Cold load | Warm mount | Typing | Empty submit | Fill and submit | Memory | Bundle |
|---|---:|---:|---:|---:|---:|---:|---:|
| react-forminate (this branch) | 0 / 27 / 54 | 0 / 4 / 23 | 9 / 27 / 18 | 2 / 16 / 9 | 0 / 6 / 30 | 0 / 1 / 17 | 18 / 9 / 0 |
| react-forminate 1.1.0-beta.15 (npm) | 0 / 27 / 54 | 6 / 5 / 16 | 11 / 25 / 18 | 11 / 13 / 3 | – | – | 18 / 9 / 0 |
| React Hook Form + zod | 54 / 23 / 4 | 16 / 9 / 2 | 53 / 1 / 0 | 9 / 16 / 2 | 32 / 4 / 0 | 8 / 1 / 9 | 0 / 0 / 27 |
| Formik + Yup | 58 / 23 / 0 | 19 / 8 / 0 | 0 / 17 / 37 | 3 / 13 / 11 | 13 / 8 / 15 | 18 / 0 / 0 | 9 / 0 / 18 |

Metrics per group: **Cold load**: `readyMs` (cold:none), `readyMs` (cold:cpu4), `readyMs` (cold:cpu4-net); **Warm mount**: `mountReadyMs` (warm); **Typing**: `keyLatencyMedianMs` (typing:cpu1), `keyLatencyMedianMs` (typing:cpu4); **Empty submit**: `clickToErrorsMs` (submit); **Fill and submit**: `fillTaskMs` (fill), `clickToSubmitMs` (fill); **Memory**: `heapAboveBlankKB` (memory); **Bundle**: gzip KB requested before ready, minus the blank page.

## Per-form results

Bars are medians; whiskers span the 25th to 75th percentile of the measured runs; hover a bar for n and the coefficient of variation. When the large forms would squash the others, they get their own panel with its own scale. Every number is also in the full table below.

### Cold load

![Cold load, no throttling: ready for the user](charts/cold-none-ready.svg)

![Cold load, CPU 4x: ready for the user](charts/cold-cpu4-ready.svg)

![Cold load, CPU 4x + 150 ms / 1.6 Mbps: ready for the user](charts/cold-cpu4-net-ready.svg)

### Warm re-mount

![Warm re-mount: mount → ready](charts/warm-mount.svg)

### Typing

![Typing, CPU 1×: keystroke → next frame](charts/typing-cpu1-latency.svg)

![Typing, CPU 4×: keystroke → next frame](charts/typing-cpu4-latency.svg)

![Typing, CPU 1×: React commits for 20 keystrokes](charts/typing-commits.svg)

### Empty submit

![Empty submit: click → all errors visible](charts/submit-errors.svg)

### Fill and submit

![Fill and submit: React render time](charts/fill-render.svg)

![Fill and submit: submit click → onSubmit](charts/fill-submit.svg)

### Memory

![Memory: JS heap above the blank page](charts/memory-heap.svg)

### Bundle

![Bundle: gzip KB requested before ready](charts/bundle-before-ready.svg)

## Full results table

Median [p25–p75] per variant; † marks a coefficient of variation above 20 % (noisy); (n=…) appears when a cell has fewer measured runs than configured. The last column lists every pair whose difference is meaningful by the rule above, as "lower < higher ratio"; pairs not listed are comparable. Pooled metrics (all keystrokes or mounts of all runs, which are not independent samples), counts and informational metrics get no verdict. Units: `…Ms` milliseconds, `…KB` kibibytes, the rest are counts. Definitions are in the benchmark README.

<details>
<summary>Cold load, no throttling (10 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `readyMs` | 359 [358–361] | 356 [355–359] | 52.0 [51.5–53.8] | 48.0 [47.6–49.1] | RHF < forminate 6.90×; Formik < forminate 7.47×; RHF < forminate-npm 6.85×; Formik < forminate-npm 7.41× |
| login | `readyAboveBlankMs` | 324 [324–326] | 321 [320–324] | 17.6 [17.1–19.4] | 13.6 [13.2–14.7] | RHF < forminate 18.5×; Formik < forminate 23.8×; RHF < forminate-npm 18.3×; Formik < forminate-npm 23.6×; Formik < RHF 1.29× |
| login | `paintMs` | 365 [361–367] | 359 [358–360] | 54.6 [53.4–55.9] | 50.8 [49.3–51.8] | RHF < forminate 6.67×; Formik < forminate 7.18×; RHF < forminate-npm 6.57×; Formik < forminate-npm 7.08× |
| login | `moduleLoadedMs` | 36.8 [35.0–37.9] | 35.5 [34.7–36.6] | 40.1 [39.8–41.3] | 38.6 [38.2–39.6] | forminate-npm < RHF 1.13× |
| login | `mountToReadyMs` | 323 [321–324] | 322 [319–323] | 11.8 [11.4–11.9] | 9.3 [9.1–9.5] | RHF < forminate 27.5×; Formik < forminate 34.9×; RHF < forminate-npm 27.4×; Formik < forminate-npm 34.8×; Formik < RHF 1.27× |
| login | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| login | `renderMsToReady` | 7.2 [6.9–7.4] | 7.2 [6.6–7.5] | 3.9 [3.7–3.9] | 3.4 [3.3–3.5] | RHF < forminate 1.86×; Formik < forminate 2.13×; RHF < forminate-npm 1.87×; Formik < forminate-npm 2.15×; Formik < RHF 1.15× |
| login | `fcpMs` | 372 [365–375] | 364 [364–367] | 60 [57–60] | 54 [52–56] | RHF < forminate 6.20×; Formik < forminate 6.89×; RHF < forminate-npm 6.07×; Formik < forminate-npm 6.74×; Formik < RHF 1.11× |
| login | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| login | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `readyMs` | 358 [356–360] | 359 [357–360] | 54.6 [52.1–56.2] | 49.5 [49.0–50.3] | RHF < forminate 6.56×; Formik < forminate 7.23×; RHF < forminate-npm 6.57×; Formik < forminate-npm 7.24×; Formik < RHF 1.10× |
| signup | `readyAboveBlankMs` | 324 [321–325] | 324 [322–325] | 20.1 [17.6–21.7] | 15.1 [14.6–15.9] | RHF < forminate 16.1×; Formik < forminate 21.4×; RHF < forminate-npm 16.1×; Formik < forminate-npm 21.5×; Formik < RHF 1.33× |
| signup | `paintMs` | 362 [358–364] | 360 [359–362] | 55.3 [53.0–57.4] | 51.8 [50.6–52.9] | RHF < forminate 6.54×; Formik < forminate 6.99×; RHF < forminate-npm 6.52×; Formik < forminate-npm 6.96× |
| signup | `moduleLoadedMs` | 35.2 [34.4–36.7] | 35.6 [34.2–36.5] | 41.9 [40.2–43.7] | 40.0 [39.0–40.3] | forminate < RHF 1.19×; forminate < Formik 1.14×; forminate-npm < RHF 1.18×; forminate-npm < Formik 1.12× |
| signup | `mountToReadyMs` | 323 [320–324] | 323 [321–325] | 12.1 [11.9–12.4] | 9.8 [9.5–10.1] | RHF < forminate 26.8×; Formik < forminate 33.2×; RHF < forminate-npm 26.8×; Formik < forminate-npm 33.1×; Formik < RHF 1.24× |
| signup | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| signup | `renderMsToReady` | 7.3 [7.0–7.6] | 7.4 [6.7–7.8] | 4 [4–4] | 3.5 [3.5–3.6] | RHF < forminate 1.82×; Formik < forminate 2.09×; RHF < forminate-npm 1.85×; Formik < forminate-npm 2.11×; Formik < RHF 1.14× |
| signup | `fcpMs` | 372 [368–376] | 366 [364–368] | 60 [60–63] | 56 [56–56] | RHF < forminate 6.20×; Formik < forminate 6.64×; RHF < forminate-npm 6.10×; Formik < forminate-npm 6.54× |
| signup | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| contact | `readyMs` | 359 [357–360] | 359 [358–361] | 53.0 [51.4–54.3] | 47.9 [47.1–49.9] | RHF < forminate 6.77×; Formik < forminate 7.49×; RHF < forminate-npm 6.77×; Formik < forminate-npm 7.49×; Formik < RHF 1.11× |
| contact | `readyAboveBlankMs` | 324 [322–326] | 324 [323–326] | 18.6 [16.9–19.9] | 13.4 [12.7–15.4] | RHF < forminate 17.5×; Formik < forminate 24.1×; RHF < forminate-npm 17.5×; Formik < forminate-npm 24.1×; Formik < RHF 1.38× |
| contact | `paintMs` | 362 [361–365] | 360 [360–363] | 54.9 [53.1–56.4] | 49.6 [48.8–51.6] | RHF < forminate 6.60×; Formik < forminate 7.29×; RHF < forminate-npm 6.57×; Formik < forminate-npm 7.26×; Formik < RHF 1.10× |
| contact | `moduleLoadedMs` | 35.5 [35.3–36.6] | 35.8 [34.6–36.6] | 40.3 [39.5–42.1] | 38.0 [37.2–39.1] | forminate < RHF 1.14×; forminate-npm < RHF 1.12× |
| contact | `mountToReadyMs` | 323 [321–324] | 323 [321–324] | 12.2 [11.8–12.4] | 10.2 [9.8–10.5] | RHF < forminate 26.5×; Formik < forminate 31.8×; RHF < forminate-npm 26.6×; Formik < forminate-npm 31.9×; Formik < RHF 1.20× |
| contact | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| contact | `renderMsToReady` | 7.1 [6.8–7.4] | 6.8 [6.6–7.4] | 4.0 [4.0–4.2] | 3.8 [3.7–3.8] | RHF < forminate 1.75×; Formik < forminate 1.89×; RHF < forminate-npm 1.68×; Formik < forminate-npm 1.81× |
| contact | `fcpMs` | 368 [368–372] | 368 [364–368] | 60 [57–60] | 54 [52–56] | RHF < forminate 6.13×; Formik < forminate 6.82×; RHF < forminate-npm 6.13×; Formik < forminate-npm 6.82×; Formik < RHF 1.11× |
| contact | `jsCssRequests` | 8 [8–8] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| contact | `jsCssRequestsBeforeReady` | 8 [8–8] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| shipping | `readyMs` | 362 [359–363] | 360 [358–364] | 55.2 [53.8–56.9] | 51.4 [50.4–54.2] | RHF < forminate 6.55×; Formik < forminate 7.03×; RHF < forminate-npm 6.51×; Formik < forminate-npm 7.00× |
| shipping | `readyAboveBlankMs` | 327 [324–329] | 325 [323–329] | 20.8 [19.4–22.4] | 16.9 [15.9–19.8] | RHF < forminate 15.8×; Formik < forminate 19.3×; RHF < forminate-npm 15.6×; Formik < forminate-npm 19.2× |
| shipping | `paintMs` | 365 [361–372] | 364 [361–367] | 57.3 [56.2–58.4] | 55.5 [53.0–57.7] | RHF < forminate 6.38×; Formik < forminate 6.58×; RHF < forminate-npm 6.35×; Formik < forminate-npm 6.55× |
| shipping | `moduleLoadedMs` | 35.7 [34.2–36.2] | 35.5 [34.6–36.0] | 41.0 [39.9–43.1] | 41.3 [39.5–43.8] | forminate < RHF 1.15×; forminate < Formik 1.16×; forminate-npm < RHF 1.16×; forminate-npm < Formik 1.17× |
| shipping | `mountToReadyMs` | 325 [325–327] | 324 [322–329] | 13.7 [13.6–14.0] | 10.3 [9.9–10.6] | RHF < forminate 23.7×; Formik < forminate 31.4×; RHF < forminate-npm 23.7×; Formik < forminate-npm 31.3×; Formik < RHF 1.32× |
| shipping | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| shipping | `renderMsToReady` | 8.4 [8.3–8.4] | 8.4 [8.2–8.6] | 4.3 [4.3–4.5] | 4.0 [3.9–4.1] | RHF < forminate 1.95×; Formik < forminate 2.10×; RHF < forminate-npm 1.97×; Formik < forminate-npm 2.11× |
| shipping | `fcpMs` | 370 [368–389] | 370 [368–375] | 64 [61–64] | 62 [57–64] | RHF < forminate 5.78×; Formik < forminate 5.97×; RHF < forminate-npm 5.78×; Formik < forminate-npm 5.97× |
| shipping | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| shipping | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| profile | `readyMs` | 363 [359–365] | 362 [360–365] | 57.4 [55.3–58.7] | 53.0 [52.1–54.1] | RHF < forminate 6.33×; Formik < forminate 6.85×; RHF < forminate-npm 6.32×; Formik < forminate-npm 6.84× |
| profile | `readyAboveBlankMs` | 328 [325–331] | 327 [325–330] | 22.9 [20.8–24.3] | 18.5 [17.7–19.6] | RHF < forminate 14.3×; Formik < forminate 17.7×; RHF < forminate-npm 14.3×; Formik < forminate-npm 17.7×; Formik < RHF 1.24× |
| profile | `paintMs` | 365 [362–369] | 364 [361–367] | 58.5 [56.5–59.9] | 55.3 [54.3–56.5] | RHF < forminate 6.24×; Formik < forminate 6.61×; RHF < forminate-npm 6.22×; Formik < forminate-npm 6.58× |
| profile | `moduleLoadedMs` | 35.4 [34.5–35.9] | 33.8 [33.2–34.7] | 40.8 [38.5–41.5] | 39.5 [38.5–40.5] | forminate < RHF 1.15×; forminate < Formik 1.12×; forminate-npm < RHF 1.21×; forminate-npm < Formik 1.17× |
| profile | `mountToReadyMs` | 327 [324–329] | 329 [326–331] | 16.9 [16.6–17.2] | 13.6 [13.3–13.7] | RHF < forminate 19.3×; Formik < forminate 24.1×; RHF < forminate-npm 19.4×; Formik < forminate-npm 24.3×; Formik < RHF 1.25× |
| profile | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| profile | `renderMsToReady` | 9.1 [8.5–9.4] | 9.4 [8.8–9.7] | 6.3 [6.1–6.6] | 6.0 [5.8–6.2] | RHF < forminate 1.44×; Formik < forminate 1.52×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.58× |
| profile | `fcpMs` | 376 [369–376] | 372 [368–376] | 64 [64–64] | 60 [60–60] | RHF < forminate 5.88×; Formik < forminate 6.27×; RHF < forminate-npm 5.81×; Formik < forminate-npm 6.20× |
| profile | `jsCssRequests` | 11 [11–11] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| profile | `jsCssRequestsBeforeReady` | 11 [11–11] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| conditional | `readyMs` | 652 [651–653] | 653 [652–654] | 52.6 [52.1–53.3] | 49.9 [49.0–51.6] | RHF < forminate 12.4×; Formik < forminate 13.1×; RHF < forminate-npm 12.4×; Formik < forminate-npm 13.1× |
| conditional | `readyAboveBlankMs` | 617 [617–618] | 618 [617–619] | 18.1 [17.7–18.9] | 15.4 [14.5–17.1] | RHF < forminate 34.0×; Formik < forminate 40.1×; RHF < forminate-npm 34.1×; Formik < forminate-npm 40.1×; Formik < RHF 1.18× |
| conditional | `paintMs` | 657 [656–659] | 657 [655–660] | 53.7 [53.0–55.9] | 51.7 [50.7–53.5] | RHF < forminate 12.2×; Formik < forminate 12.7×; RHF < forminate-npm 12.2×; Formik < forminate-npm 12.7× |
| conditional | `moduleLoadedMs` | 36.1 [35.1–36.6] | 35.9 [34.6–36.4] | 39.8 [39.1–40.3] | 40.4 [39.4–41.8] | forminate < Formik 1.12×; forminate-npm < RHF 1.11×; forminate-npm < Formik 1.13× |
| conditional | `mountToReadyMs` | 616 [615–616] | 618 [617–618] | 12.7 [12.4–13.2] | 9.5 [9.1–9.8] | RHF < forminate 48.5×; Formik < forminate 64.8×; RHF < forminate-npm 48.6×; Formik < forminate-npm 65.0×; Formik < RHF 1.34× |
| conditional | `commitsToReady` | 5 [5–5] | 6 [6–6] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 1.20×; RHF < forminate 2.50×; Formik < forminate 5.00×; RHF < forminate-npm 3.00×; Formik < forminate-npm 6.00×; Formik < RHF 2.00× |
| conditional | `renderMsToReady` | 7.8 [7.4–8.1] | 7.9 [7.8–7.9] | 4.0 [4.0–4.1] | 3.4 [3.2–3.5] | RHF < forminate 1.93×; Formik < forminate 2.29×; RHF < forminate-npm 1.95×; Formik < forminate-npm 2.32×; Formik < RHF 1.19× |
| conditional | `fcpMs` | 62 [60–68] | 64 [61–67] | 60 [57–63] | 56 [56–59] | Formik < forminate 1.11×; Formik < forminate-npm 1.14× |
| conditional | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| conditional | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| dependent | `readyMs` | 361 [353–361] | 357 [356–358] | 52.5 [52.1–53.4] | 49.5 [48.5–51.5] | RHF < forminate 6.86×; Formik < forminate 7.28×; RHF < forminate-npm 6.80×; Formik < forminate-npm 7.21× |
| dependent | `readyAboveBlankMs` | 326 [319–327] | 322 [321–323] | 18.1 [17.6–18.9] | 15.1 [14.1–17.0] | RHF < forminate 18.0×; Formik < forminate 21.6×; RHF < forminate-npm 17.8×; Formik < forminate-npm 21.3×; Formik < RHF 1.20× |
| dependent | `paintMs` | 363 [356–365] | 359 [358–360] | 54.9 [53.4–56.3] | 52.7 [51.0–54.3] | RHF < forminate 6.61×; Formik < forminate 6.88×; RHF < forminate-npm 6.53×; Formik < forminate-npm 6.80× |
| dependent | `moduleLoadedMs` | 36.2 [35.1–38.0] | 34.3 [33.8–34.7] | 40.6 [39.8–41.2] | 39.7 [38.9–41.5] | forminate < RHF 1.12×; forminate-npm < RHF 1.19×; forminate-npm < Formik 1.16× |
| dependent | `mountToReadyMs` | 324 [317–325] | 322 [322–323] | 12.1 [11.9–12.3] | 9.6 [9.2–10.0] | RHF < forminate 26.8×; Formik < forminate 33.7×; RHF < forminate-npm 26.6×; Formik < forminate-npm 33.6×; Formik < RHF 1.26× |
| dependent | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| dependent | `renderMsToReady` | 6.8 [6.5–7.3] | 6.4 [6.3–6.8] | 4.0 [3.9–4.1] | 3.3 [3.2–3.4] | RHF < forminate 1.70×; Formik < forminate 2.06×; RHF < forminate-npm 1.60×; Formik < forminate-npm 1.94×; Formik < RHF 1.21× |
| dependent | `fcpMs` | 368 [361–368] | 364 [364–370] | 60 [56–60] | 56 [53–59] | RHF < forminate 6.13×; Formik < forminate 6.57×; RHF < forminate-npm 6.07×; Formik < forminate-npm 6.50× |
| dependent | `jsCssRequests` | 8 [8–8] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| dependent | `jsCssRequestsBeforeReady` | 8 [8–8] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| large (50) | `readyMs` | 372 [371–375] | 370 [366–371] | 57.8 [57.1–58.2] | 53.0 [51.7–56.5] | RHF < forminate 6.44×; Formik < forminate 7.01×; RHF < forminate-npm 6.41×; Formik < forminate-npm 6.97× |
| large (50) | `readyAboveBlankMs` | 338 [336–341] | 335 [331–336] | 23.3 [22.7–23.7] | 18.6 [17.3–22.1] | RHF < forminate 14.5×; Formik < forminate 18.2×; RHF < forminate-npm 14.4×; Formik < forminate-npm 18.0×; Formik < RHF 1.25× |
| large (50) | `paintMs` | 376 [373–384] | 372 [369–374] | 59.0 [58.5–59.5] | 57.5 [56.4–60.9] | RHF < forminate 6.38×; Formik < forminate 6.54×; RHF < forminate-npm 6.32×; Formik < forminate-npm 6.48× |
| large (50) | `moduleLoadedMs` | 35.9 [34.6–37.0] | 35.5 [33.5–36.9] | 38.4 [37.1–38.8] | 39.0 [38.4–41.6] | all comparable |
| large (50) | `mountToReadyMs` | 336 [334–338] | 333 [332–334] | 19.4 [19.3–19.6] | 13.7 [13.4–14.1] | RHF < forminate 17.3×; Formik < forminate 24.6×; RHF < forminate-npm 17.2×; Formik < forminate-npm 24.4×; Formik < RHF 1.42× |
| large (50) | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (50) | `renderMsToReady` | 16.1 [15.8–17.0] | 15.5 [15.1–16.1] | 8.4 [8.3–8.6] | 6.9 [6.5–7.1] | RHF < forminate 1.92×; Formik < forminate 2.34×; RHF < forminate-npm 1.84×; Formik < forminate-npm 2.25×; Formik < RHF 1.22× |
| large (50) | `fcpMs` | 390 [388–396] | 384 [377–388] | 68 [64–68] | 60 [60–64] | RHF < forminate 5.74×; Formik < forminate 6.50×; RHF < forminate-npm 5.65×; Formik < forminate-npm 6.40× |
| large (50) | `jsCssRequests` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (50) | `jsCssRequestsBeforeReady` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `readyMs` | 401 [397–404] | 386 [385–387] | 75.0 [71.0–77.0] | 64.7 [63.8–66.6] | RHF < forminate 5.34×; Formik < forminate 6.20×; RHF < forminate-npm 5.14×; Formik < forminate-npm 5.96×; Formik < RHF 1.16× |
| large (200) | `readyAboveBlankMs` | 366 [362–370] | 351 [350–352] | 40.5 [36.6–42.5] | 30.2 [29.3–32.2] | RHF < forminate 9.04×; Formik < forminate 12.1×; RHF < forminate-npm 8.65×; Formik < forminate-npm 11.6×; Formik < RHF 1.34× |
| large (200) | `paintMs` | 407 [406–414] | 392 [391–393] | 77.2 [73.3–79.3] | 76.3 [74.9–77.4] | RHF < forminate 5.28×; Formik < forminate 5.34×; RHF < forminate-npm 5.07×; Formik < forminate-npm 5.13× |
| large (200) | `moduleLoadedMs` | 37.5 [36.2–39.3] | 36.6 [35.8–38.5] | 40.8 [38.0–42.8] | 41.3 [39.7–42.5] | forminate < Formik 1.10×; forminate-npm < Formik 1.13× |
| large (200) | `mountToReadyMs` | 363 [358–368] | 349 [348–350] | 33.9 [32.7–35.2] | 23.9 [23.0–24.0] | RHF < forminate 10.7×; Formik < forminate 15.2×; RHF < forminate-npm 10.3×; Formik < forminate-npm 14.6×; Formik < RHF 1.42× |
| large (200) | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (200) | `renderMsToReady` | 38.0 [34.9–40.0] | 35.7 [33.4–37.5] | 18.7 [17.9–19.8] | 14.6 [14.4–14.7] | RHF < forminate 2.03×; Formik < forminate 2.61×; RHF < forminate-npm 1.91×; Formik < forminate-npm 2.45×; Formik < RHF 1.28× |
| large (200) | `fcpMs` | 422 [412–428] | 406 [397–411] | 84 [81–84] | 72 [72–76] | RHF < forminate 5.02×; Formik < forminate 5.86×; RHF < forminate-npm 4.83×; Formik < forminate-npm 5.64×; Formik < RHF 1.17× |
| large (200) | `jsCssRequests` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `jsCssRequestsBeforeReady` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |

</details>

<details>
<summary>Cold load, CPU 4× (10 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `readyMs` | 754 [751–766] | 753 [749–756] | 157 [154–159] | 153 [151–161] | RHF < forminate 4.81×; Formik < forminate 4.93×; RHF < forminate-npm 4.80×; Formik < forminate-npm 4.92× |
| login | `readyAboveBlankMs` | 643 [640–654] | 640 [637–643] | 45.0 [42.2–47.1] | 41.3 [38.7–49.0] † | RHF < forminate 14.3×; Formik < forminate 15.6×; RHF < forminate-npm 14.2×; Formik < forminate-npm 15.5× |
| login | `paintMs` | 760 [758–770] | 757 [753–764] | 160 [157–162] | 162 [158–166] | RHF < forminate 4.75×; Formik < forminate 4.69×; RHF < forminate-npm 4.74×; Formik < forminate-npm 4.67× |
| login | `moduleLoadedMs` | 109 [106–117] | 107 [106–110] | 113 [111–117] | 120 [117–124] | forminate-npm < Formik 1.12× |
| login | `mountToReadyMs` | 646 [645–646] | 644 [643–647] | 43.3 [42.2–43.6] | 34.3 [33.1–37.0] | RHF < forminate 14.9×; Formik < forminate 18.8×; RHF < forminate-npm 14.9×; Formik < forminate-npm 18.8×; Formik < RHF 1.26× |
| login | `commitsToReady` | 5 [5–5] | 5 [5–5] | 2 [2–2] | 1 [1–1] | RHF < forminate 2.50×; Formik < forminate 5.00×; RHF < forminate-npm 2.50×; Formik < forminate-npm 5.00×; Formik < RHF 2.00× |
| login | `renderMsToReady` | 25.9 [24.9–26.3] | 24.9 [24.7–26.8] | 14.3 [14.2–14.8] | 13.3 [12.4–14.0] | RHF < forminate 1.81×; Formik < forminate 1.96×; RHF < forminate-npm 1.74×; Formik < forminate-npm 1.88× |
| login | `fcpMs` | 768 [764–776] (n=5) | 760 [758–770] (n=7) | 164 [164–164] | 164 [160–164] (n=9) | RHF < forminate 4.68×; Formik < forminate 4.68×; RHF < forminate-npm 4.63×; Formik < forminate-npm 4.63× |
| login | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| login | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `readyMs` | 465 [464–475] | 464 [463–468] | 158 [156–162] | 151 [150–153] | RHF < forminate 2.95×; Formik < forminate 3.09×; RHF < forminate-npm 2.94×; Formik < forminate-npm 3.08× |
| signup | `readyAboveBlankMs` | 354 [352–363] | 352 [350–356] | 46.1 [44.5–50.5] | 39.0 [38.5–41.7] | RHF < forminate 7.66×; Formik < forminate 9.06×; RHF < forminate-npm 7.62×; Formik < forminate-npm 9.01×; Formik < RHF 1.18× |
| signup | `paintMs` | 476 [469–482] | 468 [467–473] | 161 [159–165] | 157 [156–160] | RHF < forminate 2.96×; Formik < forminate 3.03×; RHF < forminate-npm 2.91×; Formik < forminate-npm 2.98× |
| signup | `moduleLoadedMs` | 109 [107–110] | 107 [106–110] | 113 [112–114] | 117 [114–118] | all comparable |
| signup | `mountToReadyMs` | 359 [356–361] | 357 [356–358] | 44.5 [43.4–46.4] | 35.2 [34.4–36.3] | RHF < forminate 8.05×; Formik < forminate 10.2×; RHF < forminate-npm 8.01×; Formik < forminate-npm 10.1×; Formik < RHF 1.27× |
| signup | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| signup | `renderMsToReady` | 33.1 [31.5–35.9] | 32.6 [32.1–32.8] | 15.3 [15.0–15.8] | 13.2 [12.8–13.8] | RHF < forminate 2.16×; Formik < forminate 2.51×; RHF < forminate-npm 2.13×; Formik < forminate-npm 2.47×; Formik < RHF 1.16× |
| signup | `fcpMs` | 480 [476–484] (n=9) | 476 [472–483] | 164 [164–168] | 160 [160–160] (n=9) | RHF < forminate 2.93×; Formik < forminate 3.00×; RHF < forminate-npm 2.90×; Formik < forminate-npm 2.98× |
| signup | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| contact | `readyMs` | 469 [465–475] | 465 [463–472] | 158 [157–161] | 154 [152–156] | RHF < forminate 2.96×; Formik < forminate 3.04×; RHF < forminate-npm 2.94×; Formik < forminate-npm 3.02× |
| contact | `readyAboveBlankMs` | 358 [353–363] | 353 [351–360] | 46.5 [45.6–48.8] † | 42.4 [40.4–44.5] | RHF < forminate 7.69×; Formik < forminate 8.43×; RHF < forminate-npm 7.59×; Formik < forminate-npm 8.33× |
| contact | `paintMs` | 478 [472–483] | 470 [468–478] | 162 [161–165] | 162 [159–163] | RHF < forminate 2.95×; Formik < forminate 2.95×; RHF < forminate-npm 2.90×; Formik < forminate-npm 2.90× |
| contact | `moduleLoadedMs` | 109 [106–113] | 105 [104–107] | 113 [112–116] | 118 [116–119] | forminate-npm < Formik 1.12× |
| contact | `mountToReadyMs` | 360 [358–362] | 359 [359–362] | 45.1 [44.3–46.5] | 36.4 [36.0–36.6] | RHF < forminate 7.97×; Formik < forminate 9.90×; RHF < forminate-npm 7.96×; Formik < forminate-npm 9.89×; Formik < RHF 1.24× |
| contact | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| contact | `renderMsToReady` | 32.3 [31.4–33.3] | 33.0 [32.2–34.0] | 15.7 [15.4–15.9] | 13.7 [13.2–14.1] | RHF < forminate 2.06×; Formik < forminate 2.37×; RHF < forminate-npm 2.10×; Formik < forminate-npm 2.41×; Formik < RHF 1.15× |
| contact | `fcpMs` | 486 [481–492] | 476 [472–483] | 168 [164–172] (n=9) | 166 [164–168] | RHF < forminate 2.89×; Formik < forminate 2.93×; RHF < forminate-npm 2.83×; Formik < forminate-npm 2.87× |
| contact | `jsCssRequests` | 8 [8–8] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| contact | `jsCssRequestsBeforeReady` | 8 [8–8] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| shipping | `readyMs` | 482 [477–489] | 471 [469–471] | 166 [164–166] | 156 [155–161] | RHF < forminate 2.91×; Formik < forminate 3.09×; RHF < forminate-npm 2.84×; Formik < forminate-npm 3.02× |
| shipping | `readyAboveBlankMs` | 370 [365–377] | 359 [357–359] | 53.8 [52.2–54.3] | 44.0 [42.8–49.0] | RHF < forminate 6.89×; Formik < forminate 8.42×; RHF < forminate-npm 6.67×; Formik < forminate-npm 8.16×; Formik < RHF 1.22× |
| shipping | `paintMs` | 490 [487–496] | 477 [476–480] | 170 [168–171] | 164 [162–169] | RHF < forminate 2.88×; Formik < forminate 2.99×; RHF < forminate-npm 2.81×; Formik < forminate-npm 2.91× |
| shipping | `moduleLoadedMs` | 109 [107–115] | 105 [103–107] | 114 [113–116] | 119 [116–122] | forminate-npm < Formik 1.13× |
| shipping | `mountToReadyMs` | 372 [369–374] | 366 [364–367] | 50.2 [49.6–51.3] | 38.4 [37.3–38.4] | RHF < forminate 7.40×; Formik < forminate 9.69×; RHF < forminate-npm 7.29×; Formik < forminate-npm 9.54×; Formik < RHF 1.31× |
| shipping | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| shipping | `renderMsToReady` | 43.4 [42.0–44.0] | 40.5 [39.2–42.7] | 16.4 [15.9–17.1] | 15.0 [14.6–15.5] | RHF < forminate 2.65×; Formik < forminate 2.89×; RHF < forminate-npm 2.48×; Formik < forminate-npm 2.70× |
| shipping | `fcpMs` | 502 [496–507] | 480 [480–483] | 174 [172–176] | 166 [164–172] | RHF < forminate 2.88×; Formik < forminate 3.02×; RHF < forminate-npm 2.76×; Formik < forminate-npm 2.89× |
| shipping | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| shipping | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| profile | `readyMs` | 481 [479–483] | 477 [475–482] | 176 [174–181] | 169 [167–171] | RHF < forminate 2.72×; Formik < forminate 2.85×; RHF < forminate-npm 2.71×; Formik < forminate-npm 2.83× |
| profile | `readyAboveBlankMs` | 369 [367–371] | 365 [363–369] | 64.7 [62.0–69.4] | 57.0 [55.5–59.0] | RHF < forminate 5.71×; Formik < forminate 6.47×; RHF < forminate-npm 5.64×; Formik < forminate-npm 6.40×; Formik < RHF 1.13× |
| profile | `paintMs` | 487 [486–489] | 485 [483–488] | 182 [179–187] | 178 [177–181] | RHF < forminate 2.67×; Formik < forminate 2.73×; RHF < forminate-npm 2.66×; Formik < forminate-npm 2.72× |
| profile | `moduleLoadedMs` | 107 [105–108] | 105 [104–108] | 115 [112–119] | 119 [117–120] | forminate < Formik 1.11×; forminate-npm < Formik 1.13× |
| profile | `mountToReadyMs` | 374 [372–375] | 372 [370–372] | 61.3 [60.7–63.1] | 50.4 [49.8–51.4] | RHF < forminate 6.10×; Formik < forminate 7.42×; RHF < forminate-npm 6.06×; Formik < forminate-npm 7.38×; Formik < RHF 1.22× |
| profile | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| profile | `renderMsToReady` | 49.4 [48.3–49.8] | 50.0 [49.2–53.3] | 24.3 [23.4–25.7] | 22.9 [22.4–23.2] | RHF < forminate 2.03×; Formik < forminate 2.16×; RHF < forminate-npm 2.06×; Formik < forminate-npm 2.18× |
| profile | `fcpMs` | 498 [492–500] | 488 [485–495] | 188 [185–194] | 180 [176–183] | RHF < forminate 2.65×; Formik < forminate 2.77×; RHF < forminate-npm 2.60×; Formik < forminate-npm 2.71× |
| profile | `jsCssRequests` | 11 [11–11] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| profile | `jsCssRequestsBeforeReady` | 11 [11–11] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| conditional | `readyMs` | 750 [747–756] | 747 [470–749] † | 160 [157–169] | 153 [151–159] | RHF < forminate 4.70×; Formik < forminate 4.90×; RHF < forminate-npm 4.68×; Formik < forminate-npm 4.89× |
| conditional | `readyAboveBlankMs` | 638 [636–644] † | 635 [358–636] † | 47.8 [45.4–57.2] | 41.1 [38.8–47.4] | RHF < forminate 13.4×; Formik < forminate 15.5×; RHF < forminate-npm 13.3×; Formik < forminate-npm 15.4× |
| conditional | `paintMs` | 756 [753–765] | 753 [475–755] † | 163 [160–172] | 159 [157–166] | RHF < forminate 4.64×; Formik < forminate 4.76×; RHF < forminate-npm 4.62×; Formik < forminate-npm 4.74× |
| conditional | `moduleLoadedMs` | 109 [107–114] | 106 [105–108] | 114 [112–117] | 118 [117–123] | forminate-npm < Formik 1.12× |
| conditional | `mountToReadyMs` | 642 [641–644] † | 643 [357–644] † | 46.2 [44.5–48.6] | 34.0 [33.8–36.3] | RHF < forminate 13.9×; Formik < forminate 18.9×; RHF < forminate-npm 13.9×; Formik < forminate-npm 18.9×; Formik < RHF 1.36× |
| conditional | `commitsToReady` | 5 [5–5] | 6 [4–6] | 2 [2–2] | 1 [1–1] | RHF < forminate 2.50×; Formik < forminate 5.00×; RHF < forminate-npm 3.00×; Formik < forminate-npm 6.00×; Formik < RHF 2.00× |
| conditional | `renderMsToReady` | 26.8 [25.8–28.3] | 25.7 [24.9–31.7] | 15.3 [14.8–16.2] | 12.2 [11.8–12.9] | RHF < forminate 1.75×; Formik < forminate 2.21×; RHF < forminate-npm 1.67×; Formik < forminate-npm 2.12×; Formik < RHF 1.26× |
| conditional | `fcpMs` | 188 [177–196] | 184 [176–195] | 170 [165–179] | 160 [160–167] | Formik < forminate 1.18×; Formik < forminate-npm 1.15× |
| conditional | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| conditional | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| dependent | `readyMs` | 756 [752–765] | 752 [748–756] | 162 [158–166] | 155 [152–162] | RHF < forminate 4.67×; Formik < forminate 4.88×; RHF < forminate-npm 4.64×; Formik < forminate-npm 4.86× |
| dependent | `readyAboveBlankMs` | 644 [640–654] | 639 [636–643] | 50.3 [46.5–53.8] | 43.0 [40.5–49.8] | RHF < forminate 12.8×; Formik < forminate 15.0×; RHF < forminate-npm 12.7×; Formik < forminate-npm 14.9× |
| dependent | `paintMs` | 763 [760–769] | 759 [757–762] | 166 [162–169] | 162 [160–169] | RHF < forminate 4.61×; Formik < forminate 4.72×; RHF < forminate-npm 4.58×; Formik < forminate-npm 4.69× |
| dependent | `moduleLoadedMs` | 110 [107–116] | 108 [105–111] | 117 [113–119] | 119 [118–126] | all comparable |
| dependent | `mountToReadyMs` | 646 [645–649] | 644 [644–645] | 44.5 [44.0–47.2] | 35.8 [34.5–36.1] | RHF < forminate 14.5×; Formik < forminate 18.0×; RHF < forminate-npm 14.5×; Formik < forminate-npm 18.0×; Formik < RHF 1.24× |
| dependent | `commitsToReady` | 5 [5–5] | 5 [5–5] | 2 [2–2] | 1 [1–1] | RHF < forminate 2.50×; Formik < forminate 5.00×; RHF < forminate-npm 2.50×; Formik < forminate-npm 5.00×; Formik < RHF 2.00× |
| dependent | `renderMsToReady` | 25.6 [24.9–28.2] | 25.4 [24.0–26.2] | 15.3 [14.8–15.9] | 12.5 [12.2–12.8] | RHF < forminate 1.67×; Formik < forminate 2.04×; RHF < forminate-npm 1.66×; Formik < forminate-npm 2.03×; Formik < RHF 1.22× |
| dependent | `fcpMs` | 772 [768–788] (n=5) | 762 [757–764] (n=6) | 168 [165–175] | 164 [162–168] (n=7) | RHF < forminate 4.59×; Formik < forminate 4.71×; RHF < forminate-npm 4.54×; Formik < forminate-npm 4.65× |
| dependent | `jsCssRequests` | 8 [8–8] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| dependent | `jsCssRequestsBeforeReady` | 8 [8–8] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| large (50) | `readyMs` | 528 [515–536] | 501 [495–514] | 188 [181–192] | 172 [167–180] | RHF < forminate 2.81×; Formik < forminate 3.07×; RHF < forminate-npm 2.67×; Formik < forminate-npm 2.90× |
| large (50) | `readyAboveBlankMs` | 417 [403–424] | 388 [383–402] | 76.0 [69.2–79.8] | 60.5 [55.3–67.8] | RHF < forminate 5.48×; Formik < forminate 6.88×; RHF < forminate-npm 5.11×; Formik < forminate-npm 6.42×; Formik < RHF 1.26× |
| large (50) | `paintMs` | 538 [526–544] | 515 [507–528] | 194 [188–198] | 188 [183–197] | RHF < forminate 2.77×; Formik < forminate 2.86×; RHF < forminate-npm 2.65×; Formik < forminate-npm 2.73× |
| large (50) | `moduleLoadedMs` | 114 [108–124] | 109 [106–119] | 114 [110–116] | 122 [117–124] | all comparable |
| large (50) | `mountToReadyMs` | 411 [404–414] | 393 [390–396] | 72.2 [70.5–75.2] | 50.3 [49.4–52.6] | RHF < forminate 5.69×; Formik < forminate 8.18×; RHF < forminate-npm 5.44×; Formik < forminate-npm 7.81×; Formik < RHF 1.44× |
| large (50) | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (50) | `renderMsToReady` | 67.3 [64.6–71.2] | 65.8 [62.3–68.2] | 32.6 [32.0–34.0] | 26.2 [25.4–27.5] | RHF < forminate 2.06×; Formik < forminate 2.57×; RHF < forminate-npm 2.02×; Formik < forminate-npm 2.51×; Formik < RHF 1.25× |
| large (50) | `fcpMs` | 554 [541–560] | 528 [524–544] (n=9) | 198 [193–204] | 180 [180–188] | RHF < forminate 2.80×; Formik < forminate 3.08×; RHF < forminate-npm 2.67×; Formik < forminate-npm 2.93× |
| large (50) | `jsCssRequests` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (50) | `jsCssRequestsBeforeReady` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `readyMs` | 633 [626–636] | 579 [576–591] | 235 [230–242] | 201 [196–210] | RHF < forminate 2.70×; Formik < forminate 3.14×; RHF < forminate-npm 2.47×; Formik < forminate-npm 2.88×; Formik < RHF 1.17× |
| large (200) | `readyAboveBlankMs` | 521 [515–524] | 467 [463–479] | 123 [118–130] | 89.7 [84.2–98.6] | forminate-npm < forminate 1.12×; RHF < forminate 4.24×; Formik < forminate 5.82×; RHF < forminate-npm 3.79×; Formik < forminate-npm 5.21×; Formik < RHF 1.37× |
| large (200) | `paintMs` | 657 [651–661] | 618 [613–631] | 244 [239–253] | 247 [241–255] | RHF < forminate 2.69×; Formik < forminate 2.66×; RHF < forminate-npm 2.53×; Formik < forminate-npm 2.51× |
| large (200) | `moduleLoadedMs` | 116 [111–122] | 110 [107–113] | 112 [110–114] | 117 [115–121] | all comparable |
| large (200) | `mountToReadyMs` | 514 [513–518] | 470 [467–472] | 121 [120–129] | 84.5 [82.3–89.9] | RHF < forminate 4.24×; Formik < forminate 6.08×; RHF < forminate-npm 3.87×; Formik < forminate-npm 5.55×; Formik < RHF 1.44× |
| large (200) | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (200) | `renderMsToReady` | 141 [139–145] | 138 [136–144] | 66.4 [65.6–70.0] | 51.8 [49.9–54.1] | RHF < forminate 2.12×; Formik < forminate 2.72×; RHF < forminate-npm 2.07×; Formik < forminate-npm 2.66×; Formik < RHF 1.28× |
| large (200) | `fcpMs` | 654 [649–659] (n=2) | 622 [612–632] | 250 [242–256] | 214 [208–223] | RHF < forminate-npm 2.49×; Formik < forminate-npm 2.91×; Formik < RHF 1.17× (some pairs n<5) |
| large (200) | `jsCssRequests` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `jsCssRequestsBeforeReady` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |

</details>

<details>
<summary>Cold load, CPU 4× + 150 ms / 1.6 Mbps (10 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `readyMs` | 1,378 [1,376–1,383] | 1,359 [1,354–1,363] | 1,174 [1,173–1,176] | 1,103 [1,102–1,103] | RHF < forminate 1.17×; Formik < forminate 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| login | `readyAboveBlankMs` | 595 [593–600] | 580 [575–585] | 391 [390–393] | 320 [319–320] | RHF < forminate 1.52×; Formik < forminate 1.86×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.82×; Formik < RHF 1.22× |
| login | `paintMs` | 1,381 [1,379–1,390] | 1,361 [1,356–1,367] | 1,178 [1,178–1,182] | 1,109 [1,108–1,110] | RHF < forminate 1.17×; Formik < forminate 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| login | `moduleLoadedMs` | 1,025 [1,024–1,025] | 1,008 [1,001–1,009] | 1,131 [1,126–1,131] | 1,070 [1,064–1,070] | forminate < RHF 1.10×; forminate-npm < RHF 1.12× |
| login | `mountToReadyMs` | 353 [352–357] | 352 [351–354] | 42.6 [42.2–43.7] | 33.7 [32.7–35.1] | RHF < forminate 8.29×; Formik < forminate 10.5×; RHF < forminate-npm 8.26×; Formik < forminate-npm 10.4×; Formik < RHF 1.26× |
| login | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| login | `renderMsToReady` | 25.6 [24.9–25.9] | 25.7 [25.7–26.3] | 14.6 [14.6–15.0] | 12.9 [12.4–13.6] | RHF < forminate 1.75×; Formik < forminate 1.98×; RHF < forminate-npm 1.76×; Formik < forminate-npm 1.99×; Formik < RHF 1.13× |
| login | `fcpMs` | 1,394 [1,393–1,395] (n=2) | 1,368 [1,364–1,372] | 1,184 [1,180–1,184] | 1,108 [1,108–1,112] | RHF < forminate-npm 1.16×; Formik < forminate-npm 1.24× (some pairs n<5) |
| login | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| login | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `readyMs` | 1,378 [1,375–1,387] | 1,368 [1,368–1,371] | 1,178 [1,177–1,180] | 1,109 [1,105–1,111] | RHF < forminate 1.17×; Formik < forminate 1.24×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| signup | `readyAboveBlankMs` | 595 [592–604] | 589 [589–592] | 395 [394–397] | 326 [322–328] | RHF < forminate 1.50×; Formik < forminate 1.82×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.81×; Formik < RHF 1.21× |
| signup | `paintMs` | 1,380 [1,377–1,390] | 1,372 [1,371–1,375] | 1,183 [1,182–1,183] | 1,117 [1,115–1,117] | RHF < forminate 1.17×; Formik < forminate 1.24×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| signup | `moduleLoadedMs` | 1,018 [1,017–1,025] | 1,009 [1,009–1,009] | 1,133 [1,132–1,133] | 1,071 [1,070–1,072] | forminate < RHF 1.11×; forminate-npm < RHF 1.12× |
| signup | `mountToReadyMs` | 358 [357–361] | 359 [359–360] | 45.4 [45.0–46.1] | 37.8 [35.1–38.5] | RHF < forminate 7.88×; Formik < forminate 9.47×; RHF < forminate-npm 7.92×; Formik < forminate-npm 9.51×; Formik < RHF 1.20× |
| signup | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| signup | `renderMsToReady` | 29.5 [28.9–30.7] | 29.9 [28.8–31.8] | 15.5 [15.0–15.7] | 14.3 [13.2–14.9] | RHF < forminate 1.90×; Formik < forminate 2.06×; RHF < forminate-npm 1.93×; Formik < forminate-npm 2.09× |
| signup | `fcpMs` | 1,388 [1,384–1,396] | 1,386 [1,379–1,392] (n=4) | 1,192 [1,188–1,192] (n=3) | 1,120 [1,120–1,120] | Formik < forminate 1.24× (some pairs n<5) |
| signup | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| contact | `readyMs` | 1,383 [1,383–1,386] | 1,366 [1,363–1,367] | 1,171 [1,170–1,180] | 1,112 [1,107–1,116] | RHF < forminate 1.18×; Formik < forminate 1.24×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.23× |
| contact | `readyAboveBlankMs` | 600 [600–603] | 587 [584–588] | 388 [387–397] | 329 [324–333] | RHF < forminate 1.55×; Formik < forminate 1.82×; RHF < forminate-npm 1.51×; Formik < forminate-npm 1.79×; Formik < RHF 1.18× |
| contact | `paintMs` | 1,392 [1,388–1,397] | 1,370 [1,367–1,371] | 1,176 [1,175–1,185] | 1,119 [1,114–1,122] | RHF < forminate 1.18×; Formik < forminate 1.24×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.22× |
| contact | `moduleLoadedMs` | 1,023 [1,018–1,024] | 1,002 [1,002–1,008] | 1,125 [1,124–1,132] | 1,073 [1,070–1,079] | forminate-npm < RHF 1.12× |
| contact | `mountToReadyMs` | 361 [359–363] | 360 [358–365] | 46.2 [46.0–48.6] | 37.1 [36.3–39.0] | RHF < forminate 7.82×; Formik < forminate 9.73×; RHF < forminate-npm 7.80×; Formik < forminate-npm 9.71×; Formik < RHF 1.25× |
| contact | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| contact | `renderMsToReady` | 27.7 [27.0–28.4] | 29.0 [27.0–29.4] | 15.7 [15.6–17.1] | 14.2 [13.8–15.6] | RHF < forminate 1.76×; Formik < forminate 1.95×; RHF < forminate-npm 1.85×; Formik < forminate-npm 2.04× |
| contact | `fcpMs` | 1,396 [1,392–1,404] | 1,380 [1,378–1,381] (n=4) | 1,184 [1,176–1,188] | 1,120 [1,120–1,124] | RHF < forminate 1.18×; Formik < forminate 1.25× (some pairs n<5) |
| contact | `jsCssRequests` | 8 [8–8] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| contact | `jsCssRequestsBeforeReady` | 8 [8–8] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| shipping | `readyMs` | 1,391 [1,390–1,393] | 1,375 [1,373–1,382] | 1,176 [1,175–1,180] | 1,106 [1,101–1,108] | RHF < forminate 1.18×; Formik < forminate 1.26×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| shipping | `readyAboveBlankMs` | 608 [607–610] | 596 [595–603] | 393 [392–397] | 323 [318–325] | RHF < forminate 1.55×; Formik < forminate 1.88×; RHF < forminate-npm 1.52×; Formik < forminate-npm 1.84×; Formik < RHF 1.21× |
| shipping | `paintMs` | 1,396 [1,395–1,396] | 1,381 [1,377–1,386] | 1,182 [1,180–1,187] | 1,114 [1,110–1,115] | RHF < forminate 1.18×; Formik < forminate 1.25×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| shipping | `moduleLoadedMs` | 1,025 [1,020–1,025] | 1,009 [1,008–1,016] | 1,125 [1,124–1,126] | 1,070 [1,064–1,070] | forminate-npm < RHF 1.11× |
| shipping | `mountToReadyMs` | 366 [366–368] | 365 [364–365] | 50.5 [49.6–51.2] | 37.3 [37.1–37.4] | RHF < forminate 7.25×; Formik < forminate 9.82×; RHF < forminate-npm 7.22×; Formik < forminate-npm 9.78×; Formik < RHF 1.35× |
| shipping | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| shipping | `renderMsToReady` | 32.9 [32.1–33.5] | 34.6 [34.1–35.0] | 16.4 [15.9–16.6] | 14.6 [14.6–14.8] | RHF < forminate 2.01×; Formik < forminate 2.25×; RHF < forminate-npm 2.11×; Formik < forminate-npm 2.37×; Formik < RHF 1.12× |
| shipping | `fcpMs` | 1,400 [1,400–1,400] | 1,384 [1,384–1,392] | 1,188 [1,187–1,189] (n=4) | 1,120 [1,112–1,120] | Formik < forminate 1.25×; Formik < forminate-npm 1.24× (some pairs n<5) |
| shipping | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| shipping | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| profile | `readyMs` | 1,399 [1,398–1,402] | 1,387 [1,383–1,659] | 1,188 [1,185–1,191] | 1,114 [1,113–1,124] | RHF < forminate 1.18×; Formik < forminate 1.26×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.25× |
| profile | `readyAboveBlankMs` | 616 [615–619] | 609 [604–881] † | 405 [402–408] | 331 [330–341] | RHF < forminate 1.52×; Formik < forminate 1.86×; RHF < forminate-npm 1.50×; Formik < forminate-npm 1.84×; Formik < RHF 1.22× |
| profile | `paintMs` | 1,406 [1,405–1,416] | 1,394 [1,388–1,666] | 1,195 [1,192–1,199] | 1,123 [1,121–1,135] | RHF < forminate 1.18×; Formik < forminate 1.25×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| profile | `moduleLoadedMs` | 1,018 [1,017–1,018] | 1,009 [1,008–1,010] | 1,124 [1,124–1,124] | 1,064 [1,063–1,071] | forminate < RHF 1.10×; forminate-npm < RHF 1.11× |
| profile | `mountToReadyMs` | 381 [380–385] † | 378 [375–649] † | 61.7 [60.8–64.4] | 50.6 [48.9–52.5] | RHF < forminate 6.18×; Formik < forminate 7.53×; RHF < forminate-npm 6.12×; Formik < forminate-npm 7.47×; Formik < RHF 1.22× |
| profile | `commitsToReady` | 3 [3–3] † | 3 [3–5] † | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| profile | `renderMsToReady` | 32.8 [31.9–35.0] | 34.4 [34.0–34.9] | 23.8 [23.8–25.7] | 23.5 [23.2–23.9] | RHF < forminate 1.38×; Formik < forminate 1.40×; RHF < forminate-npm 1.45×; Formik < forminate-npm 1.46× |
| profile | `fcpMs` | 1,410 [1,406–1,414] (n=4) | 1,404 [1,396–1,477] (n=4) | 1,200 [1,196–1,200] | 1,124 [1,124–1,136] | all comparable (some pairs n<5) |
| profile | `jsCssRequests` | 11 [11–11] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| profile | `jsCssRequestsBeforeReady` | 11 [11–11] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| conditional | `readyMs` | 1,368 [1,367–1,376] | 1,350 [1,350–1,351] | 1,170 [1,169–1,181] | 1,105 [1,100–1,106] | RHF < forminate 1.17×; Formik < forminate 1.24×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.22× |
| conditional | `readyAboveBlankMs` | 585 [584–593] | 572 [571–573] | 387 [386–398] | 322 [317–323] | RHF < forminate 1.51×; Formik < forminate 1.81×; RHF < forminate-npm 1.48×; Formik < forminate-npm 1.77×; Formik < RHF 1.20× |
| conditional | `paintMs` | 1,375 [1,374–1,384] | 1,354 [1,354–1,355] | 1,175 [1,172–1,185] | 1,112 [1,106–1,113] | RHF < forminate 1.17×; Formik < forminate 1.24×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.22× |
| conditional | `moduleLoadedMs` | 1,018 [1,017–1,020] | 1,002 [1,002–1,002] | 1,125 [1,124–1,133] | 1,065 [1,065–1,071] | forminate < RHF 1.10×; forminate-npm < RHF 1.12× |
| conditional | `mountToReadyMs` | 351 [349–352] | 349 [348–350] | 44.7 [43.8–45.4] | 36.1 [35.3–36.5] | RHF < forminate 7.85×; Formik < forminate 9.71×; RHF < forminate-npm 7.81×; Formik < forminate-npm 9.67×; Formik < RHF 1.24× |
| conditional | `commitsToReady` | 3 [3–3] | 4 [4–4] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 1.33×; RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 2.00×; Formik < forminate-npm 4.00×; Formik < RHF 2.00× |
| conditional | `renderMsToReady` | 29.6 [29.1–31.0] | 26.5 [25.9–26.6] | 15.3 [14.8–15.5] | 12.7 [12.6–13.2] | forminate-npm < forminate 1.12×; RHF < forminate 1.94×; Formik < forminate 2.33×; RHF < forminate-npm 1.73×; Formik < forminate-npm 2.09×; Formik < RHF 1.21× |
| conditional | `fcpMs` | 1,108 [1,104–1,108] | 1,068 [1,068–1,092] | 1,184 [1,180–1,188] | 1,112 [1,108–1,112] | forminate-npm < RHF 1.11× |
| conditional | `jsCssRequests` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| conditional | `jsCssRequestsBeforeReady` | 7 [7–7] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| dependent | `readyMs` | 1,391 [1,384–1,393] | 1,364 [1,363–1,369] | 1,182 [1,175–1,184] | 1,105 [1,104–1,108] | RHF < forminate 1.18×; Formik < forminate 1.26×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.24× |
| dependent | `readyAboveBlankMs` | 608 [601–610] | 585 [584–590] | 399 [392–401] | 322 [321–325] | RHF < forminate 1.52×; Formik < forminate 1.89×; RHF < forminate-npm 1.47×; Formik < forminate-npm 1.82×; Formik < RHF 1.24× |
| dependent | `paintMs` | 1,397 [1,388–1,401] | 1,368 [1,367–1,373] | 1,186 [1,181–1,189] | 1,111 [1,111–1,116] | RHF < forminate 1.18×; Formik < forminate 1.26×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.23× |
| dependent | `moduleLoadedMs` | 1,025 [1,025–1,033] | 1,009 [1,009–1,009] | 1,136 [1,131–1,138] | 1,070 [1,070–1,071] | forminate < RHF 1.11×; forminate-npm < RHF 1.13× |
| dependent | `mountToReadyMs` | 360 [359–360] | 356 [354–358] | 44.6 [43.6–46.6] | 34.0 [33.9–34.6] | RHF < forminate 8.06×; Formik < forminate 10.6×; RHF < forminate-npm 7.98×; Formik < forminate-npm 10.5×; Formik < RHF 1.31× |
| dependent | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| dependent | `renderMsToReady` | 26.0 [24.8–27.6] | 25.5 [24.2–26.0] | 15.5 [15.3–15.6] | 12.2 [11.9–12.2] | RHF < forminate 1.68×; Formik < forminate 2.13×; RHF < forminate-npm 1.65×; Formik < forminate-npm 2.09×; Formik < RHF 1.27× |
| dependent | `fcpMs` | 1,400 [1,392–1,404] | 1,376 [1,372–1,376] | 1,192 [1,188–1,196] | 1,112 [1,112–1,116] | RHF < forminate 1.17×; Formik < forminate 1.26×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.24× |
| dependent | `jsCssRequests` | 8 [8–8] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| dependent | `jsCssRequestsBeforeReady` | 8 [8–8] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| large (50) | `readyMs` | 1,425 [1,422–1,428] | 1,402 [1,392–1,404] | 1,197 [1,196–1,197] | 1,118 [1,114–1,123] | RHF < forminate 1.19×; Formik < forminate 1.27×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.25× |
| large (50) | `readyAboveBlankMs` | 642 [639–645] | 623 [614–626] | 414 [413–414] | 335 [331–340] | RHF < forminate 1.55×; Formik < forminate 1.91×; RHF < forminate-npm 1.51×; Formik < forminate-npm 1.86×; Formik < RHF 1.23× |
| large (50) | `paintMs` | 1,429 [1,429–1,435] | 1,412 [1,402–1,415] | 1,204 [1,203–1,206] | 1,135 [1,133–1,140] | RHF < forminate 1.19×; Formik < forminate 1.26×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| large (50) | `moduleLoadedMs` | 1,023 [1,017–1,024] | 1,008 [1,002–1,010] | 1,125 [1,125–1,126] | 1,067 [1,061–1,069] | forminate-npm < RHF 1.12× |
| large (50) | `mountToReadyMs` | 405 [404–405] | 391 [390–392] | 70.1 [69.9–71.4] | 50.7 [48.2–52.7] | RHF < forminate 5.78×; Formik < forminate 7.98×; RHF < forminate-npm 5.58×; Formik < forminate-npm 7.72×; Formik < RHF 1.38× |
| large (50) | `commitsToReady` | 3 [3–3] | 3 [3–3] | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (50) | `renderMsToReady` | 69.5 [62.9–71.8] | 64.2 [63.8–66.5] | 31.6 [30.6–31.9] | 26.7 [24.9–27.0] | RHF < forminate 2.20×; Formik < forminate 2.60×; RHF < forminate-npm 2.03×; Formik < forminate-npm 2.40×; Formik < RHF 1.18× |
| large (50) | `fcpMs` | 1,448 [1,444–1,448] | 1,420 [1,408–1,424] | 1,212 [1,208–1,212] | 1,128 [1,124–1,132] | RHF < forminate 1.20×; Formik < forminate 1.28×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.26× |
| large (50) | `jsCssRequests` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (50) | `jsCssRequestsBeforeReady` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `readyMs` | 1,563 [1,555–1,604] | 1,484 [1,483–1,494] | 1,249 [1,245–1,251] | 1,150 [1,148–1,159] | RHF < forminate 1.25×; Formik < forminate 1.36×; RHF < forminate-npm 1.19×; Formik < forminate-npm 1.29× |
| large (200) | `readyAboveBlankMs` | 780 [772–821] | 706 [704–715] | 466 [462–468] | 367 [365–376] | forminate-npm < forminate 1.10×; RHF < forminate 1.67×; Formik < forminate 2.13×; RHF < forminate-npm 1.51×; Formik < forminate-npm 1.93×; Formik < RHF 1.27× |
| large (200) | `paintMs` | 1,580 [1,573–1,623] | 1,507 [1,505–1,530] | 1,260 [1,257–1,261] | 1,195 [1,194–1,203] | RHF < forminate 1.25×; Formik < forminate 1.32×; RHF < forminate-npm 1.20×; Formik < forminate-npm 1.26× |
| large (200) | `moduleLoadedMs` | 1,026 [1,025–1,026] | 1,008 [1,001–1,009] | 1,125 [1,125–1,126] | 1,067 [1,066–1,069] | forminate-npm < RHF 1.12× |
| large (200) | `mountToReadyMs` | 540 [529–578] | 482 [474–493] † | 123 [120–125] | 86.7 [81.8–89.8] | forminate-npm < forminate 1.12×; RHF < forminate 4.39×; Formik < forminate 6.22×; RHF < forminate-npm 3.92×; Formik < forminate-npm 5.56×; Formik < RHF 1.42× |
| large (200) | `commitsToReady` | 3 [3–3] † | 3 [3–3] † | 2 [2–2] | 1 [1–1] | RHF < forminate 1.50×; Formik < forminate 3.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (200) | `renderMsToReady` | 131 [127–146] | 125 [125–132] | 65.3 [63.0–67.0] | 53.6 [51.8–53.8] | RHF < forminate 2.01×; Formik < forminate 2.45×; RHF < forminate-npm 1.92×; Formik < forminate-npm 2.33×; Formik < RHF 1.22× |
| large (200) | `fcpMs` | 1,588 [1,582–1,640] (n=4) | 1,526 [1,520–1,528] (n=4) | 1,264 [1,260–1,264] | 1,164 [1,160–1,172] | all comparable (some pairs n<5) |
| large (200) | `jsCssRequests` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `jsCssRequestsBeforeReady` | 6 [6–6] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |

</details>

<details>
<summary>Warm re-mount (6 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `firstMountReadyMs` | 5.2 [3.6–7.5] † | 6.3 [2.4–7.7] † | 5.7 [5.3–5.9] † | 4.3 [3.9–4.6] † | Formik < RHF 1.34× |
| login | `firstMountPaintMs` | 10.6 [8.2–13.2] † | 6.8 [2.9–8.8] † | 6.5 [5.8–7.0] † | 5.8 [4.9–6.3] † | RHF < forminate 1.64×; Formik < forminate 1.81× |
| login | `mountReadyMs` | 7.0 [6.7–7.3] † | 6.1 [5.3–6.2] † | 4.8 [4.5–5.0] | 3.5 [3.0–3.8] † | forminate-npm < forminate 1.15×; RHF < forminate 1.46×; Formik < forminate 2.03×; RHF < forminate-npm 1.27×; Formik < forminate-npm 1.77×; Formik < RHF 1.39× |
| login | `mountPaintMs` | 14.8 [14.6–14.9] | 6.5 [5.8–7.3] † | 5.8 [5.7–5.8] | 5.4 [4.8–5.5] † | forminate-npm < forminate 2.25×; RHF < forminate 2.56×; Formik < forminate 2.73×; RHF < forminate-npm 1.14×; Formik < forminate-npm 1.21× |
| login | `unmountMs` | 1.3 [0.82–1.4] † | 1.1 [0.80–1.2] † | 1.1 [0.90–1.1] | 0.95 [0.57–1.2] † | all comparable |
| login | `mountReadyPooledMs` | 7.0 [6.1–8.0] † | 6.1 [5.1–6.5] † | 4.9 [4.3–5.3] † | 3.5 [1.5–3.9] † | – |
| signup | `firstMountReadyMs` | 7.7 [7.2–8.1] † | 6.7 [3.8–8.8] † | 6.1 [3.4–6.3] † | 4.9 [4.5–5.2] † | RHF < forminate 1.25×; Formik < forminate 1.56× |
| signup | `firstMountPaintMs` | 13.8 [11.8–20.9] † | 7.2 [4.5–9.6] † | 6.7 [4.2–7.2] † | 6.5 [5.8–7.0] † | forminate-npm < forminate 1.92×; RHF < forminate 2.08×; Formik < forminate 2.13× |
| signup | `mountReadyMs` | 7.3 [6.7–9.1] † | 6.5 [6.3–6.7] | 5.2 [1.9–5.3] † | 3.9 [1.9–4.0] † | forminate-npm < forminate 1.14×; RHF < forminate 1.41×; Formik < forminate 1.91×; RHF < forminate-npm 1.24×; Formik < forminate-npm 1.68× |
| signup | `mountPaintMs` | 14.8 [14.6–15.2] | 7.0 [6.9–7.3] | 5.8 [2.6–6.5] † | 5.9 [3.5–6.0] † | forminate-npm < forminate 2.09×; RHF < forminate 2.54×; Formik < forminate 2.50×; RHF < forminate-npm 1.22×; Formik < forminate-npm 1.20× |
| signup | `unmountMs` | 1.3 [0.78–1.4] † | 1.3 [1.2–1.4] | 1.1 [0.68–1.1] † | 1.1 [0.78–1.1] † | RHF < forminate-npm 1.14×; Formik < forminate-npm 1.19× |
| signup | `mountReadyPooledMs` | 7.3 [6.3–9.3] † | 6.5 [6.1–7.5] | 5.0 [1.9–5.4] † | 3.7 [1.8–4.1] † | – |
| contact | `firstMountReadyMs` | 8.2 [7.8–10.4] † | 7.2 [4.7–7.9] † | 6.0 [3.0–6.9] † | 4.8 [2.1–5.1] † | RHF < forminate 1.35×; Formik < forminate 1.70× |
| contact | `firstMountPaintMs` | 18.9 [12.7–22.6] † | 7.9 [5.5–9.3] † | 6.8 [3.5–7.5] † | 6.2 [3.7–6.5] † | forminate-npm < forminate 2.39×; RHF < forminate 2.79×; Formik < forminate 3.06× |
| contact | `mountReadyMs` | 7.3 [6.8–7.7] † | 6.7 [6.3–6.8] † | 5.3 [2.6–5.7] † | 4.3 [3.9–4.6] † | RHF < forminate 1.36×; Formik < forminate 1.68×; RHF < forminate-npm 1.24×; Formik < forminate-npm 1.53× |
| contact | `mountPaintMs` | 14.8 [14.7–15.0] | 7.3 [6.9–7.5] † | 6.3 [3.5–6.5] † | 6.0 [5.9–6.2] | forminate-npm < forminate 2.01×; RHF < forminate 2.37×; Formik < forminate 2.45×; RHF < forminate-npm 1.18×; Formik < forminate-npm 1.22× |
| contact | `unmountMs` | 1.3 [1.2–1.3] † | 1.2 [1.0–1.3] † | 0.95 [0.60–1.1] † | 1.2 [1.1–1.3] † | RHF < forminate 1.37× |
| contact | `mountReadyPooledMs` | 7.3 [6.5–9.5] † | 6.6 [4.8–7.5] † | 5.5 [2.2–5.9] † | 4.2 [2.3–4.7] † | – |
| shipping | `firstMountReadyMs` | 11.4 [9.2–12.1] | 8.4 [7.4–10.7] † | 6.5 [6.1–7.2] † | 5.5 [4.1–5.8] † | RHF < forminate 1.75×; Formik < forminate 2.06×; RHF < forminate-npm 1.29×; Formik < forminate-npm 1.52×; Formik < RHF 1.18× |
| shipping | `firstMountPaintMs` | 19.4 [16.2–23.1] † | 9.3 [8.2–12.3] † | 7.5 [7.1–8.9] † | 6.8 [6.0–7.1] † | forminate-npm < forminate 2.07×; RHF < forminate 2.58×; Formik < forminate 2.85×; Formik < forminate-npm 1.38× |
| shipping | `mountReadyMs` | 8.9 [8.8–11.5] † | 7.3 [4.7–7.7] † | 4.3 [3.0–6.0] † | 4.8 [4.5–5.0] † | forminate-npm < forminate 1.22×; RHF < forminate 2.11×; Formik < forminate 1.84× |
| shipping | `mountPaintMs` | 15.2 [15.0–15.4] | 8.4 [5.7–8.9] † | 5.3 [4.1–6.8] † | 6.8 [6.2–7.0] | forminate-npm < forminate 1.80×; RHF < forminate 2.83×; Formik < forminate 2.24× |
| shipping | `unmountMs` | 0.85 [0.65–0.97] † | 1.2 [0.82–1.4] † | 1.1 [0.70–1.2] † | 1.2 [1.1–1.2] † | forminate < Formik 1.41× |
| shipping | `mountReadyPooledMs` | 8.9 [8.3–12.7] † | 7.5 [5.5–9.7] † | 5.3 [2.4–6.2] † | 4.8 [3.2–5.5] † | – |
| profile | `firstMountReadyMs` | 9.5 [6.5–10.1] † | 8.2 [7.0–8.5] † | 6.9 [4.9–7.4] † | 6.6 [5.9–7.0] † | all comparable |
| profile | `firstMountPaintMs` | 18.3 [15.1–22.6] † | 9.1 [7.9–9.3] † | 7.8 [5.7–8.1] † | 9.0 [7.5–10.1] † | forminate-npm < forminate 2.02×; RHF < forminate 2.36×; Formik < forminate 2.03× |
| profile | `mountReadyMs` | 8.3 [7.7–9.1] | 7.3 [6.8–7.6] † | 6.3 [4.5–6.4] † | 5.7 [5.4–5.9] † | forminate-npm < forminate 1.15×; RHF < forminate 1.32×; Formik < forminate 1.46×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.27× |
| profile | `mountPaintMs` | 14.8 [14.5–15.0] | 8.2 [7.7–8.5] | 7.0 [5.4–7.1] † | 7.3 [7.0–7.8] | forminate-npm < forminate 1.80×; RHF < forminate 2.11×; Formik < forminate 2.02×; RHF < forminate-npm 1.17× |
| profile | `unmountMs` | 1.3 [0.80–1.4] † | 1.2 [1.0–1.4] † | 1.1 [0.80–1.3] † | 1.2 [1.2–1.3] | all comparable |
| profile | `mountReadyPooledMs` | 8.4 [7.4–10.3] † | 7.3 [6.3–8.3] † | 6.2 [3.6–6.7] † | 5.6 [4.6–6.2] † | – |
| conditional | `firstMountReadyMs` | 8.0 [7.6–9.7] † | 7.1 [6.5–7.9] † | 6.7 [6.3–7.5] | 4.5 [3.3–5.2] † | RHF < forminate 1.19×; Formik < forminate 1.75×; Formik < forminate-npm 1.56×; Formik < RHF 1.47× |
| conditional | `firstMountPaintMs` | 18.8 [14.7–21.5] † | 7.8 [7.1–8.7] † | 7.2 [6.8–8.8] | 5.8 [5.2–7.0] † | forminate-npm < forminate 2.41×; RHF < forminate 2.61×; Formik < forminate 3.21×; Formik < forminate-npm 1.33× |
| conditional | `mountReadyMs` | 7.0 [6.5–7.2] † | 6.3 [5.9–6.6] † | 5.3 [3.0–5.5] † | 4.0 [3.5–4.1] † | RHF < forminate 1.33×; Formik < forminate 1.75×; RHF < forminate-npm 1.20×; Formik < forminate-npm 1.57× |
| conditional | `mountPaintMs` | 14.5 [14.3–15.1] | 7.0 [6.6–7.3] † | 6.0 [3.7–6.2] † | 5.7 [5.5–6.0] † | forminate-npm < forminate 2.09×; RHF < forminate 2.42×; Formik < forminate 2.54×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.22× |
| conditional | `unmountMs` | 1.4 [1.0–1.6] † | 1.1 [0.85–1.2] † | 1.1 [0.65–1.3] † | 1.0 [0.55–1.2] † | all comparable |
| conditional | `mountReadyPooledMs` | 7.0 [5.1–7.6] † | 6.3 [3.5–7.0] † | 5.2 [2.4–5.8] † | 3.8 [2.1–4.4] † | – |
| dependent | `firstMountReadyMs` | 7.5 [6.2–8.0] † | 6.8 [5.0–8.3] † | 5.8 [3.3–6.4] † | 5.5 [5.0–6.0] † | Formik < forminate 1.36× |
| dependent | `firstMountPaintMs` | 15.9 [12.9–23.2] † | 7.3 [6.5–8.9] † | 6.3 [4.2–7.0] † | 6.5 [6.3–6.8] † | forminate-npm < forminate 2.16×; RHF < forminate 2.52×; Formik < forminate 2.43× |
| dependent | `mountReadyMs` | 6.8 [4.8–7.4] † | 6.5 [6.3–6.8] | 5.3 [2.5–5.5] † | 4.4 [2.8–4.5] † | Formik < forminate 1.56×; RHF < forminate-npm 1.22×; Formik < forminate-npm 1.47× |
| dependent | `mountPaintMs` | 15.1 [14.8–15.5] | 7.3 [6.9–7.6] | 5.8 [3.2–6.2] † | 6.0 [4.2–6.1] † | forminate-npm < forminate 2.08×; RHF < forminate 2.60×; Formik < forminate 2.54×; RHF < forminate-npm 1.25×; Formik < forminate-npm 1.22× |
| dependent | `unmountMs` | 1.1 [0.72–1.4] † | 1.3 [1.1–1.4] | 1.1 [0.85–1.2] † | 1.2 [0.70–1.3] † | all comparable |
| dependent | `mountReadyPooledMs` | 7.2 [4.8–7.7] † | 6.5 [5.9–7.3] † | 5.3 [3.0–5.8] † | 4.3 [2.3–4.9] † | – |
| large (50) | `firstMountReadyMs` | 15.0 [14.4–19.8] † | 14.7 [11.8–17.4] † | 8.4 [7.1–11.2] † | 7.6 [7.2–7.8] † | RHF < forminate 1.77×; Formik < forminate 1.97×; RHF < forminate-npm 1.73×; Formik < forminate-npm 1.93× |
| large (50) | `firstMountPaintMs` | 21.6 [20.6–25.2] † | 16.5 [13.4–19.6] † | 9.5 [8.2–12.7] † | 10.6 [10.4–11.1] | forminate-npm < forminate 1.31×; RHF < forminate 2.27×; Formik < forminate 2.04×; RHF < forminate-npm 1.74×; Formik < forminate-npm 1.56× |
| large (50) | `mountReadyMs` | 15.4 [14.2–16.6] | 11.9 [11.4–13.3] | 7.5 [7.0–8.3] | 7.0 [6.7–7.3] | forminate-npm < forminate 1.29×; RHF < forminate 2.05×; Formik < forminate 2.22×; RHF < forminate-npm 1.58×; Formik < forminate-npm 1.72× |
| large (50) | `mountPaintMs` | 16.3 [15.7–20.3] † | 13.8 [12.9–15.1] | 8.9 [8.2–9.8] | 10.6 [9.9–10.7] | forminate-npm < forminate 1.18×; RHF < forminate 1.82×; Formik < forminate 1.53×; RHF < forminate-npm 1.54×; Formik < forminate-npm 1.30×; RHF < Formik 1.18× |
| large (50) | `unmountMs` | 1.4 [1.0–1.7] † | 1.9 [1.2–1.9] † | 1.4 [0.97–1.6] † | 1.4 [1.3–1.6] † | all comparable |
| large (50) | `mountReadyPooledMs` | 15.3 [14.0–18.1] † | 12.2 [10.9–14.4] † | 7.7 [6.1–9.9] † | 6.9 [6.3–8.1] † | – |
| large (200) | `firstMountReadyMs` | 39.4 [37.9–41.2] | 28.8 [27.8–30.9] | 18.6 [16.7–21.1] | 11.6 [11.3–13.8] | forminate-npm < forminate 1.37×; RHF < forminate 2.11×; Formik < forminate 3.40×; RHF < forminate-npm 1.54×; Formik < forminate-npm 2.48×; Formik < RHF 1.61× |
| large (200) | `firstMountPaintMs` | 41.8 [39.8–45.3] | 33.2 [32.0–35.3] | 20.4 [18.7–23.0] | 22.3 [21.1–22.9] | forminate-npm < forminate 1.26×; RHF < forminate 2.04×; Formik < forminate 1.87×; RHF < forminate-npm 1.62×; Formik < forminate-npm 1.49× |
| large (200) | `mountReadyMs` | 33.1 [32.5–34.0] | 22.9 [22.5–23.6] | 11.8 [11.6–12.1] | 8.4 [8.2–8.5] | forminate-npm < forminate 1.45×; RHF < forminate 2.81×; Formik < forminate 3.95×; RHF < forminate-npm 1.94×; Formik < forminate-npm 2.72×; Formik < RHF 1.41× |
| large (200) | `mountPaintMs` | 35.0 [34.0–35.5] | 27.5 [26.9–27.9] | 13.3 [13.2–13.7] | 17.6 [17.5–18.5] | forminate-npm < forminate 1.27×; RHF < forminate 2.63×; Formik < forminate 2.00×; RHF < forminate-npm 2.07×; Formik < forminate-npm 1.57×; RHF < Formik 1.32× |
| large (200) | `unmountMs` | 1.7 [1.6–1.8] | 1.7 [1.6–1.7] | 1.4 [1.1–1.4] | 1.1 [1.0–1.3] | RHF < forminate 1.26×; Formik < forminate 1.54×; RHF < forminate-npm 1.26×; Formik < forminate-npm 1.54× |
| large (200) | `mountReadyPooledMs` | 33.5 [31.3–35.7] | 23.3 [21.8–25.0] | 11.8 [11.3–12.8] | 8.3 [8.0–9.0] | – |

</details>

<details>
<summary>Typing, CPU 1× (14 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `keyLatencyMedianMs` | 5.5 [5.5–5.5] | 5.5 [5.5–5.5] † | 3.0 [3.0–3.0] † | 5.9 [3.0–6.4] † | RHF < forminate 1.86×; RHF < forminate-npm 1.86× |
| login | `keyLatencyP95Ms` | 6.8 [6.5–7.2] | 6.7 [6.5–6.8] | 3.5 [3.4–4.0] | 8.2 [7.5–8.7] | RHF < forminate 1.91×; forminate < Formik 1.21×; RHF < forminate-npm 1.89×; forminate-npm < Formik 1.23×; RHF < Formik 2.31× |
| login | `keyInputTaskMedianMs` | 5.5 [5.5–5.5] | 5.5 [5.3–5.5] † | 3.0 [2.9–3.0] † | 5.9 [3.0–6.4] † | RHF < forminate 1.86×; RHF < forminate-npm 1.85×; RHF < Formik 2.00× |
| login | `commits` | 19 [19–19] | 19 [19–19] | 0 [0–0] | 38 [38–38] | RHF < forminate 0 vs 19; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 19; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 38 |
| login | `renderMs` | 18.4 [15.8–19.1] | 18.6 [17.3–19.4] | 0 [0–0] | 9.6 [7.5–10.7] † | RHF < forminate 0 vs 18.4; Formik < forminate 1.93×; RHF < forminate-npm 0 vs 18.6; Formik < forminate-npm 1.94×; RHF < Formik 0 vs 9.6 |
| login | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–16] † | all comparable |
| login | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–2] † | all comparable |
| login | `taskMs` | 132 [114–137] | 131 [126–137] | 82.5 [79.7–87.5] | 126 [95.3–143] † | RHF < forminate 1.60×; RHF < forminate-npm 1.59×; RHF < Formik 1.53× |
| login | `scriptMs` | 59.4 [52.2–63.3] | 58.7 [54.1–61.4] | 14.0 [12.8–14.6] | 65.1 [46.9–74.7] † | RHF < forminate 4.24×; RHF < forminate-npm 4.19×; RHF < Formik 4.64× |
| login | `layoutMs` | 3.6 [3.0–3.7] | 3.4 [3.2–3.5] | 3.2 [3.2–3.4] | 2.9 [2.2–3.3] † | all comparable |
| login | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| login | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keyLatencyPooledMs` | 5.5 [4.9–5.8] † | 5.5 [5.0–5.9] † | 2.9 [2.6–3.1] † | 6.1 [2.8–6.8] † | – |
| signup | `keyLatencyMedianMs` | 5.9 [3.6–6.1] † | 5.9 [5.8–6.0] † | 2.9 [1.9–3.0] † | 6.9 [6.6–7.0] † | RHF < forminate 2.02×; forminate < Formik 1.17×; RHF < forminate-npm 2.01×; forminate-npm < Formik 1.17×; RHF < Formik 2.36× |
| signup | `keyLatencyP95Ms` | 7.0 [6.9–7.3] | 6.8 [6.7–7.2] | 3.7 [3.6–3.9] | 9.0 [8.9–9.5] | RHF < forminate 1.88×; forminate < Formik 1.28×; RHF < forminate-npm 1.82×; forminate-npm < Formik 1.33×; RHF < Formik 2.41× |
| signup | `keyInputTaskMedianMs` | 5.9 [3.5–6.0] † | 5.8 [5.7–5.9] † | 2.9 [1.9–3.0] † | 6.9 [6.6–7.0] † | RHF < forminate 2.01×; forminate < Formik 1.17×; RHF < forminate-npm 1.99×; forminate-npm < Formik 1.18×; RHF < Formik 2.35× |
| signup | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| signup | `renderMs` | 20.9 [15.4–21.7] † | 21.3 [19.1–22.0] | 0 [0–0] | 12.7 [10.8–13.4] | RHF < forminate 0 vs 20.9; Formik < forminate 1.65×; RHF < forminate-npm 0 vs 21.3; Formik < forminate-npm 1.68×; RHF < Formik 0 vs 12.7 |
| signup | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 16 [4–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| signup | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 2.0 [0.50–2.0] † | forminate < Formik 0 vs 2; forminate-npm < Formik 0 vs 2; RHF < Formik 0 vs 2 |
| signup | `taskMs` | 133 [99.5–139] † | 135 [122–137] | 82.1 [66.5–88.7] | 158 [135–162] | RHF < forminate 1.62×; RHF < forminate-npm 1.65×; RHF < Formik 1.93× |
| signup | `scriptMs` | 65.4 [44.4–66.8] † | 63.2 [57.2–65.8] | 12.7 [10.4–14.0] | 87.8 [71.0–90.5] | RHF < forminate 5.16×; forminate < Formik 1.34×; RHF < forminate-npm 4.99×; forminate-npm < Formik 1.39×; RHF < Formik 6.93× |
| signup | `layoutMs` | 3.5 [2.6–3.6] † | 3.6 [3.3–3.7] | 3.2 [2.5–3.4] | 3.3 [2.9–3.5] | all comparable |
| signup | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| signup | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keyLatencyPooledMs` | 5.7 [3.3–6.3] † | 5.8 [5.3–6.3] † | 2.9 [1.5–3.2] † | 6.9 [6.3–7.5] † | – |
| contact | `keyLatencyMedianMs` | 6.5 [3.7–6.7] † | 6.3 [3.6–6.5] † | 3.1 [3.0–3.1] | 6.8 [6.8–7.0] | RHF < forminate 2.11×; RHF < forminate-npm 2.04×; RHF < Formik 2.23× |
| contact | `keyLatencyP95Ms` | 7.8 [6.8–7.9] † | 7.2 [6.9–7.6] | 3.8 [3.6–4.1] | 8.9 [8.7–9.1] | RHF < forminate 2.03×; forminate < Formik 1.15×; RHF < forminate-npm 1.87×; forminate-npm < Formik 1.24×; RHF < Formik 2.33× |
| contact | `keyInputTaskMedianMs` | 6.4 [3.7–6.5] † | 6.2 [3.5–6.5] † | 3.0 [2.9–3.1] | 6.8 [6.7–6.9] | RHF < forminate 2.11×; RHF < forminate-npm 2.04×; RHF < Formik 2.24× |
| contact | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| contact | `renderMs` | 27.8 [17.9–28.4] † | 27.3 [19.8–28.6] † | 0 [0–0] | 12.4 [11.9–12.9] | RHF < forminate 0 vs 27.8; Formik < forminate 2.23×; RHF < forminate-npm 0 vs 27.3; Formik < forminate-npm 2.19×; RHF < Formik 0 vs 12.4 |
| contact | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 16 [4–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| contact | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 2.0 [0.50–2.0] † | forminate < Formik 0 vs 2; forminate-npm < Formik 0 vs 2; RHF < Formik 0 vs 2 |
| contact | `taskMs` | 139 [99.8–143] † | 139 [103–144] † | 85.9 [78.8–93.7] | 147 [140–153] | RHF < forminate 1.62×; RHF < forminate-npm 1.62×; RHF < Formik 1.71× |
| contact | `scriptMs` | 73.6 [47.6–75.8] † | 70.9 [51.1–73.5] † | 14.0 [13.4–15.0] | 82.5 [77.5–85.8] | RHF < forminate 5.24×; forminate < Formik 1.12×; RHF < forminate-npm 5.05×; forminate-npm < Formik 1.16×; RHF < Formik 5.87× |
| contact | `layoutMs` | 3.6 [2.5–3.8] † | 3.5 [2.7–3.7] † | 3.6 [3.3–3.8] | 3.4 [3.4–3.7] | all comparable |
| contact | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| contact | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keyLatencyPooledMs` | 6.2 [3.3–6.8] † | 6.0 [3.2–6.7] † | 3.1 [2.8–3.3] † | 6.8 [6.3–7.5] † | – |
| shipping | `keyLatencyMedianMs` | 7.1 [6.8–7.3] | 6.5 [5.6–6.8] † | 3.2 [3.2–3.4] | 8.0 [7.0–8.1] † | RHF < forminate 2.19×; RHF < forminate-npm 2.03×; forminate-npm < Formik 1.22×; RHF < Formik 2.48× |
| shipping | `keyLatencyP95Ms` | 8.6 [8.1–8.7] | 8.2 [7.3–8.6] | 3.9 [3.8–4.2] | 10.5 [9.7–10.6] | RHF < forminate 2.19×; forminate < Formik 1.22×; RHF < forminate-npm 2.07×; forminate-npm < Formik 1.29×; RHF < Formik 2.67× |
| shipping | `keyInputTaskMedianMs` | 7.0 [6.8–7.3] | 6.5 [5.6–6.8] † | 3.2 [3.2–3.3] | 8.0 [7.0–8.0] † | RHF < forminate 2.17×; RHF < forminate-npm 2.00×; forminate-npm < Formik 1.24×; RHF < Formik 2.47× |
| shipping | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| shipping | `renderMs` | 29.7 [26.8–30.2] | 24.2 [21.0–29.5] | 0 [0–0] | 15.5 [13.1–16.6] † | RHF < forminate 0 vs 29.7; Formik < forminate 1.92×; RHF < forminate-npm 0 vs 24.2; Formik < forminate-npm 1.56×; RHF < Formik 0 vs 15.5 |
| shipping | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 16 [16–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| shipping | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4.0 [2.3–4.0] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| shipping | `taskMs` | 152 [142–160] | 133 [114–156] | 95.9 [85.8–96.9] | 171 [138–179] | RHF < forminate 1.59×; RHF < forminate-npm 1.39×; RHF < Formik 1.78× |
| shipping | `scriptMs` | 83.0 [74.7–85.4] | 64.5 [55.4–79.7] | 14.5 [12.8–14.9] | 102 [85.1–104] † | RHF < forminate 5.73×; RHF < forminate-npm 4.46×; forminate-npm < Formik 1.58×; RHF < Formik 7.03× |
| shipping | `layoutMs` | 4.0 [3.5–4.0] | 3.4 [2.9–3.9] | 3.9 [3.5–4.0] | 3.8 [3.0–4.0] † | all comparable |
| shipping | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| shipping | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keyLatencyPooledMs` | 7.1 [6.5–7.8] † | 6.5 [4.2–7.0] † | 3.3 [3.1–3.5] † | 7.8 [6.4–8.5] † | – |
| profile | `keyLatencyMedianMs` | 7.8 [5.6–8.0] † | 5.0 [4.2–7.8] † | 3.2 [2.0–3.3] † | 7.5 [4.8–7.7] † | RHF < forminate 2.46×; RHF < forminate-npm 1.56×; RHF < Formik 2.36× |
| profile | `keyLatencyP95Ms` | 9.4 [8.8–9.8] | 8.5 [7.4–9.4] | 3.8 [3.4–3.9] | 9.7 [9.5–9.9] | RHF < forminate 2.47×; RHF < forminate-npm 2.23×; forminate-npm < Formik 1.15×; RHF < Formik 2.56× |
| profile | `keyInputTaskMedianMs` | 7.8 [5.6–8.0] † | 4.9 [4.1–7.8] † | 3.1 [2.0–3.2] † | 7.5 [4.7–7.7] † | RHF < forminate 2.48×; RHF < forminate-npm 1.56×; RHF < Formik 2.37× |
| profile | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| profile | `renderMs` | 40.5 [32.4–45.7] † | 29.0 [26.6–43.9] † | 0 [0–0] | 16.9 [11.9–18.4] † | RHF < forminate 0 vs 40.5; Formik < forminate 2.40×; RHF < forminate-npm 0 vs 29; Formik < forminate-npm 1.72×; RHF < Formik 0 vs 16.9 |
| profile | `eventTimingMaxMs` | 0 [0–0] † | 0 [0–0] | 0 [0–0] | 16 [16–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| profile | `eventTimingOver16` | 0 [0–0] † | 0 [0–0] | 0 [0–0] | 4 [2–4] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| profile | `taskMs` | 153 [120–164] † | 112 [104–163] † | 85.9 [60.2–92.5] † | 159 [110–173] † | RHF < forminate 1.77×; RHF < forminate-npm 1.30×; RHF < Formik 1.85× |
| profile | `scriptMs` | 92.1 [70.7–102] † | 62.1 [57.9–95.7] † | 13.5 [9.1–14.0] † | 91.9 [63.2–100] † | RHF < forminate 6.83×; RHF < forminate-npm 4.61×; RHF < Formik 6.82× |
| profile | `layoutMs` | 3.3 [2.6–3.7] † | 2.5 [2.4–3.7] † | 3.5 [2.4–3.7] † | 3.4 [2.4–3.8] † | all comparable |
| profile | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| profile | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keyLatencyPooledMs` | 7.2 [4.6–8.4] † | 6.0 [3.8–7.8] † | 3.0 [1.9–3.3] † | 7.2 [3.7–8.1] † | – |
| conditional | `keyLatencyMedianMs` | 3.5 [3.0–4.1] † | 3.6 [3.2–4.4] † | 2.0 [1.9–2.3] | 5.0 [4.5–6.2] † | RHF < forminate 1.72×; forminate < Formik 1.40×; RHF < forminate-npm 1.78×; forminate-npm < Formik 1.36×; RHF < Formik 2.42× |
| conditional | `keyLatencyP95Ms` | 6.5 [5.9–7.0] | 6.1 [5.6–6.8] | 2.9 [2.6–3.3] | 8.1 [8.0–8.7] | RHF < forminate 2.20×; forminate < Formik 1.25×; RHF < forminate-npm 2.06×; forminate-npm < Formik 1.33×; RHF < Formik 2.75× |
| conditional | `keyInputTaskMedianMs` | 3.5 [2.9–4.1] † | 3.6 [3.2–4.4] † | 2.0 [1.9–2.3] | 4.9 [4.4–6.2] † | RHF < forminate 1.74×; forminate < Formik 1.39×; RHF < forminate-npm 1.78×; forminate-npm < Formik 1.36×; RHF < Formik 2.42× |
| conditional | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| conditional | `renderMs` | 14.5 [12.2–16.3] † | 14.8 [12.1–17.2] † | 0 [0–0] | 12.0 [10.7–13.4] | RHF < forminate 0 vs 14.5; RHF < forminate-npm 0 vs 14.8; RHF < Formik 0 vs 12 |
| conditional | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–12] † | all comparable |
| conditional | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–1.5] † | all comparable |
| conditional | `taskMs` | 92.3 [80.0–96.9] † | 90.2 [83.8–99.9] † | 60.7 [57.2–65.8] | 114 [106–128] | RHF < forminate 1.52×; forminate < Formik 1.23×; RHF < forminate-npm 1.49×; forminate-npm < Formik 1.26×; RHF < Formik 1.87× |
| conditional | `scriptMs` | 43.4 [36.1–49.5] † | 43.5 [36.6–50.2] † | 9.2 [8.3–10.3] | 62.9 [58.2–74.0] † | RHF < forminate 4.73×; forminate < Formik 1.45×; RHF < forminate-npm 4.74×; forminate-npm < Formik 1.45×; RHF < Formik 6.86× |
| conditional | `layoutMs` | 2.3 [2.0–2.6] † | 2.4 [2.0–2.5] † | 2.3 [2.2–2.8] | 2.4 [2.2–3.0] | all comparable |
| conditional | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| conditional | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keyLatencyPooledMs` | 4.0 [2.6–5.7] † | 3.8 [2.9–5.5] † | 2.1 [1.7–2.7] † | 5.3 [4.0–7.0] † | – |
| dependent | `keyLatencyMedianMs` | 6.3 [6.3–6.3] † | 6.0 [5.9–6.2] † | 3.0 [3.0–3.1] † | 6.7 [5.0–6.9] † | RHF < forminate 2.07×; RHF < forminate-npm 1.99×; RHF < Formik 2.22× |
| dependent | `keyLatencyP95Ms` | 7.4 [7.3–7.7] | 7.3 [7.0–7.7] | 3.7 [3.6–3.9] | 8.5 [7.2–8.7] | RHF < forminate 2.00×; RHF < forminate-npm 1.96×; RHF < Formik 2.29× |
| dependent | `keyInputTaskMedianMs` | 6.2 [6.2–6.3] † | 6.0 [5.8–6.2] † | 3.0 [3.0–3.0] † | 6.7 [5.0–6.8] † | RHF < forminate 2.08×; RHF < forminate-npm 1.99×; RHF < Formik 2.23× |
| dependent | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| dependent | `renderMs` | 27.1 [25.2–27.8] | 24.9 [21.4–28.4] † | 0 [0–0] | 12.4 [9.6–13.3] † | RHF < forminate 0 vs 27.1; Formik < forminate 2.18×; RHF < forminate-npm 0 vs 24.9; Formik < forminate-npm 2.00×; RHF < Formik 0 vs 12.4 |
| dependent | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | all comparable |
| dependent | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | all comparable |
| dependent | `taskMs` | 137 [127–144] | 129 [113–141] | 89.3 [85.1–92.3] | 148 [115–152] | RHF < forminate 1.54×; RHF < forminate-npm 1.45×; RHF < Formik 1.66× |
| dependent | `scriptMs` | 71.4 [67.0–73.8] | 64.0 [56.5–72.8] † | 13.3 [13.0–14.0] | 79.8 [58.0–82.3] † | RHF < forminate 5.38×; RHF < forminate-npm 4.82×; RHF < Formik 6.01× |
| dependent | `layoutMs` | 3.6 [3.3–3.8] | 3.6 [3.0–3.9] | 3.6 [3.5–3.7] | 3.4 [2.7–3.6] | all comparable |
| dependent | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| dependent | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keyLatencyPooledMs` | 6.3 [5.9–6.7] † | 6.1 [3.8–6.5] † | 3.0 [2.8–3.2] † | 6.6 [6.0–7.1] † | – |
| large (50) | `keyLatencyMedianMs` | 8.2 [5.3–10.2] † | 9.7 [8.8–10.2] † | 4.5 [4.4–4.5] | 12.5 [12.2–12.7] | RHF < forminate 1.83×; forminate < Formik 1.52×; RHF < forminate-npm 2.16×; forminate-npm < Formik 1.28×; RHF < Formik 2.77× |
| large (50) | `keyLatencyP95Ms` | 11.8 [10.8–12.3] | 12.3 [12.0–12.7] | 5.4 [5.1–5.6] | 15.0 [14.8–15.4] | RHF < forminate 2.17×; forminate < Formik 1.28×; RHF < forminate-npm 2.25×; forminate-npm < Formik 1.23×; RHF < Formik 2.76× |
| large (50) | `keyInputTaskMedianMs` | 8.2 [5.3–10.1] † | 9.7 [8.8–10.2] † | 4.5 [4.3–4.5] | 12.4 [12.1–12.6] | RHF < forminate 1.83×; forminate < Formik 1.52×; RHF < forminate-npm 2.17×; forminate-npm < Formik 1.28×; RHF < Formik 2.78× |
| large (50) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (50) | `renderMs` | 42.4 [34.0–51.0] † | 51.4 [43.0–53.3] | 0 [0–0] | 25.9 [23.3–26.4] | RHF < forminate 0 vs 42.4; Formik < forminate 1.63×; RHF < forminate-npm 0 vs 51.4; Formik < forminate-npm 1.98×; RHF < Formik 0 vs 25.9 |
| large (50) | `eventTimingMaxMs` | 16 [4–16] † | 16 [16–16] † | 0 [0–0] | 16 [16–16] † | RHF < forminate 0 vs 16; RHF < forminate-npm 0 vs 16; RHF < Formik 0 vs 16 |
| large (50) | `eventTimingOver16` | 3.0 [0.50–4.8] † | 4.5 [3.3–5.0] † | 0 [0–0] | 42.0 [31.8–44.0] † | RHF < forminate 0 vs 3; forminate < Formik 14.0×; RHF < forminate-npm 0 vs 4.5; forminate-npm < Formik 9.33×; RHF < Formik 0 vs 42 |
| large (50) | `taskMs` | 174 [147–212] † | 200 [173–212] | 114 [109–118] | 255 [245–263] | RHF < forminate 1.52×; forminate < Formik 1.47×; RHF < forminate-npm 1.75×; forminate-npm < Formik 1.27×; RHF < Formik 2.23× |
| large (50) | `scriptMs` | 102 [82.9–130] † | 123 [99.8–126] † | 15.2 [14.5–15.4] | 185 [174–188] | RHF < forminate 6.73×; forminate < Formik 1.81×; RHF < forminate-npm 8.09×; forminate-npm < Formik 1.50×; RHF < Formik 12.2× |
| large (50) | `layoutMs` | 3.5 [3.2–4.2] | 4.2 [3.7–4.7] | 4.9 [4.7–5.0] | 4.9 [4.5–5.0] | forminate < RHF 1.40×; forminate < Formik 1.40×; forminate-npm < RHF 1.15× |
| large (50) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (50) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keyLatencyPooledMs` | 9.3 [4.7–10.7] † | 9.4 [7.1–10.8] † | 4.5 [4.1–4.8] † | 12.3 [10.3–13.0] † | – |
| large (200) | `keyLatencyMedianMs` | 16.0 [11.9–16.9] † | 15.3 [14.2–15.6] | 8.0 [7.6–8.0] | 21.3 [21.1–21.3] | RHF < forminate 2.01×; forminate < Formik 1.33×; RHF < forminate-npm 1.93×; forminate-npm < Formik 1.39×; RHF < Formik 2.67× |
| large (200) | `keyLatencyP95Ms` | 20.3 [17.8–22.6] | 19.0 [17.5–19.6] | 8.6 [8.6–9.0] | 29.3 [25.8–30.7] | RHF < forminate 2.35×; forminate < Formik 1.45×; RHF < forminate-npm 2.20×; forminate-npm < Formik 1.54×; RHF < Formik 3.39× |
| large (200) | `keyInputTaskMedianMs` | 15.9 [11.9–16.9] † | 15.3 [14.1–15.6] | 7.9 [7.6–7.9] | 21.2 [21.1–21.3] | RHF < forminate 2.02×; forminate < Formik 1.33×; RHF < forminate-npm 1.94×; forminate-npm < Formik 1.38×; RHF < Formik 2.68× |
| large (200) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (200) | `renderMs` | 120 [88.2–130] † | 119 [107–125] | 0 [0–0] | 39.5 [38.7–41.6] | RHF < forminate 0 vs 120; Formik < forminate 3.05×; RHF < forminate-npm 0 vs 119; Formik < forminate-npm 3.02×; RHF < Formik 0 vs 39.5 |
| large (200) | `eventTimingMaxMs` | 20 [16–24] † | 16 [16–22] † | 0 [0–0] | 32 [32–32] | RHF < forminate 0 vs 20; forminate < Formik 1.60×; RHF < forminate-npm 0 vs 16; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 32 |
| large (200) | `eventTimingOver16` | 59.5 [30.3–71.0] † | 55.5 [44.0–61.5] † | 0 [0–0] | 80 [80–80] | RHF < forminate 0 vs 59.5; forminate < Formik 1.34×; RHF < forminate-npm 0 vs 55.5; forminate-npm < Formik 1.44×; RHF < Formik 0 vs 80 |
| large (200) | `taskMs` | 325 [262–339] | 317 [298–331] | 174 [166–182] | 449 [440–455] | RHF < forminate 1.87×; forminate < Formik 1.38×; RHF < forminate-npm 1.82×; forminate-npm < Formik 1.42×; RHF < Formik 2.58× |
| large (200) | `scriptMs` | 223 [159–238] † | 211 [189–213] | 16.0 [14.1–16.3] | 317 [311–323] | RHF < forminate 14.0×; forminate < Formik 1.42×; RHF < forminate-npm 13.2×; forminate-npm < Formik 1.50×; RHF < Formik 19.8× |
| large (200) | `layoutMs` | 6.1 [4.9–7.2] † | 6.7 [6.2–7.0] | 8.9 [7.8–9.1] | 8.8 [7.9–9.2] | forminate < RHF 1.46×; forminate < Formik 1.45×; forminate-npm < RHF 1.33×; forminate-npm < Formik 1.32× |
| large (200) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (200) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keyLatencyPooledMs` | 15.9 [11.6–17.6] † | 15.2 [12.4–16.6] † | 7.9 [7.3–8.2] † | 21.3 [20.2–22.5] † | – |

</details>

<details>
<summary>Typing, CPU 4× (14 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `keyLatencyMedianMs` | 6.5 [6.3–6.7] | 6.4 [6.4–6.5] | 3.1 [2.8–3.1] | 7.3 [7.2–7.3] | RHF < forminate 2.11×; forminate < Formik 1.11×; RHF < forminate-npm 2.06×; forminate-npm < Formik 1.13×; RHF < Formik 2.34× |
| login | `keyLatencyP95Ms` | 8.4 [8.3–9.5] | 8.1 [8.1–8.7] | 5.0 [4.3–5.0] | 10.8 [10.7–11.1] | RHF < forminate 1.68×; forminate < Formik 1.29×; RHF < forminate-npm 1.64×; forminate-npm < Formik 1.32×; RHF < Formik 2.17× |
| login | `keyInputTaskMedianMs` | 6.5 [6.3–6.6] | 6.3 [6.3–6.4] | 3.0 [2.8–3.0] | 7.3 [7.2–7.3] | RHF < forminate 2.17×; forminate < Formik 1.11×; RHF < forminate-npm 2.10×; forminate-npm < Formik 1.15×; RHF < Formik 2.42× |
| login | `commits` | 19 [19–19] | 19 [19–19] | 0 [0–0] | 38 [38–38] | RHF < forminate 0 vs 19; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 19; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 38 |
| login | `renderMs` | 24.3 [24.0–24.9] | 24.0 [22.2–25.0] | 0 [0–0] | 15.3 [14.6–15.3] | RHF < forminate 0 vs 24.3; Formik < forminate 1.59×; RHF < forminate-npm 0 vs 24; Formik < forminate-npm 1.57×; RHF < Formik 0 vs 15.3 |
| login | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| login | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4 [4–4] | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| login | `taskMs` | 146 [145–148] | 143 [142–145] | 82.0 [81.4–86.0] | 177 [174–180] | RHF < forminate 1.78×; forminate < Formik 1.22×; RHF < forminate-npm 1.75×; forminate-npm < Formik 1.24×; RHF < Formik 2.16× |
| login | `scriptMs` | 66.5 [64.1–68.2] | 63.3 [62.5–64.0] | 12.5 [12.5–13.4] | 89.4 [89.3–90.3] | RHF < forminate 5.33×; forminate < Formik 1.35×; RHF < forminate-npm 5.07×; forminate-npm < Formik 1.41×; RHF < Formik 7.17× |
| login | `layoutMs` | 3.1 [2.3–3.9] † | 4.7 [4.3–5.1] † | 3.8 [3.4–3.8] † | 3.9 [3.8–4.2] † | forminate < forminate-npm 1.51×; RHF < forminate-npm 1.24×; Formik < forminate-npm 1.20× |
| login | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| login | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keyLatencyPooledMs` | 6.5 [5.8–7.1] † | 6.4 [5.9–7.1] † | 3.0 [2.6–3.4] † | 7.2 [6.5–8.6] † | – |
| signup | `keyLatencyMedianMs` | 6.9 [6.8–6.9] | 6.5 [6.5–7.0] | 3.2 [3.0–3.4] | 8.2 [8.1–8.2] | RHF < forminate 2.16×; forminate < Formik 1.19×; RHF < forminate-npm 2.05×; forminate-npm < Formik 1.25×; RHF < Formik 2.56× |
| signup | `keyLatencyP95Ms` | 9.2 [8.4–9.6] | 9.8 [9.0–10.0] | 5.0 [3.8–5.3] | 12.1 [11.7–12.2] | RHF < forminate 1.86×; forminate < Formik 1.31×; RHF < forminate-npm 1.98×; forminate-npm < Formik 1.23×; RHF < Formik 2.43× |
| signup | `keyInputTaskMedianMs` | 6.8 [6.8–6.9] | 6.5 [6.5–6.8] | 3.1 [2.9–3.3] | 8.2 [8.0–8.2] | RHF < forminate 2.17×; forminate < Formik 1.19×; RHF < forminate-npm 2.06×; forminate-npm < Formik 1.25×; RHF < Formik 2.59× |
| signup | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| signup | `renderMs` | 28.0 [26.7–29.3] | 28.4 [27.7–29.2] | 0 [0–0] | 19.1 [18.6–19.8] | RHF < forminate 0 vs 28; Formik < forminate 1.47×; RHF < forminate-npm 0 vs 28.4; Formik < forminate-npm 1.49×; RHF < Formik 0 vs 19.1 |
| signup | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| signup | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4 [4–4] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| signup | `taskMs` | 164 [160–169] | 159 [156–166] | 97.5 [90.9–99.4] | 196 [190–202] | RHF < forminate 1.69×; forminate < Formik 1.19×; RHF < forminate-npm 1.63×; forminate-npm < Formik 1.23×; RHF < Formik 2.01× |
| signup | `scriptMs` | 74.4 [73.5–74.8] | 68.9 [67.9–72.9] | 13.5 [13.1–15.0] | 108 [107–110] | RHF < forminate 5.51×; forminate < Formik 1.45×; RHF < forminate-npm 5.10×; forminate-npm < Formik 1.56×; RHF < Formik 7.99× |
| signup | `layoutMs` | 4.8 [4.3–5.2] † | 4.4 [3.9–6.4] † | 4.1 [3.0–4.2] † | 4.3 [3.4–4.7] † | RHF < forminate 1.19× |
| signup | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| signup | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keyLatencyPooledMs` | 6.9 [6.4–7.8] | 6.8 [6.1–7.5] † | 3.1 [2.8–3.6] † | 8.2 [7.3–9.3] † | – |
| contact | `keyLatencyMedianMs` | 7.8 [7.8–8.0] | 7.5 [7.4–7.7] | 3.2 [3.1–3.2] | 7.8 [7.7–8.0] | RHF < forminate 2.44×; RHF < forminate-npm 2.34×; RHF < Formik 2.44× |
| contact | `keyLatencyP95Ms` | 9.6 [9.3–9.7] | 9.8 [9.4–10.7] | 4.5 [4.4–4.6] | 11.7 [11.7–11.8] | RHF < forminate 2.16×; forminate < Formik 1.21×; RHF < forminate-npm 2.19×; forminate-npm < Formik 1.20×; RHF < Formik 2.62× |
| contact | `keyInputTaskMedianMs` | 7.7 [7.7–7.8] | 7.5 [7.3–7.5] | 3.1 [3.0–3.1] | 7.8 [7.7–7.9] | RHF < forminate 2.48×; RHF < forminate-npm 2.40×; RHF < Formik 2.50× |
| contact | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| contact | `renderMs` | 36.7 [34.3–36.7] | 35.3 [34.5–38.8] | 0 [0–0] | 18.6 [17.3–20.9] | RHF < forminate 0 vs 36.7; Formik < forminate 1.97×; RHF < forminate-npm 0 vs 35.3; Formik < forminate-npm 1.90×; RHF < Formik 0 vs 18.6 |
| contact | `eventTimingMaxMs` | 16 [0–16] † | 0 [0–0] † | 0 [0–0] | 24 [24–24] | forminate < Formik 1.50×; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| contact | `eventTimingOver16` | 2 [0–2] † | 0 [0–0] † | 0 [0–0] | 4 [4–4] | forminate < Formik 2.00×; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| contact | `taskMs` | 177 [175–180] | 171 [163–177] | 93.3 [93.2–95.4] | 191 [190–196] | RHF < forminate 1.90×; RHF < forminate-npm 1.83×; forminate-npm < Formik 1.12×; RHF < Formik 2.04× |
| contact | `scriptMs` | 84.1 [83.8–87.5] | 83.2 [81.3–85.4] | 13.0 [12.5–13.6] | 103 [99.5–103] | RHF < forminate 6.49×; forminate < Formik 1.22×; RHF < forminate-npm 6.42×; forminate-npm < Formik 1.24×; RHF < Formik 7.93× |
| contact | `layoutMs` | 5.3 [4.2–6.9] † | 4.0 [3.6–4.8] † | 3.4 [3.4–5.1] † | 3.1 [2.8–4.2] † | all comparable |
| contact | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| contact | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keyLatencyPooledMs` | 7.8 [7.2–8.4] | 7.5 [6.9–8.3] | 3.2 [2.7–3.7] † | 7.8 [7.2–9.1] † | – |
| shipping | `keyLatencyMedianMs` | 8.3 [8.2–8.4] | 8.0 [7.8–8.0] | 3.4 [3.3–3.5] | 9.5 [9.3–9.6] | RHF < forminate 2.46×; forminate < Formik 1.15×; RHF < forminate-npm 2.37×; forminate-npm < Formik 1.20×; RHF < Formik 2.84× |
| shipping | `keyLatencyP95Ms` | 12.0 [11.5–12.4] | 11.0 [10.2–12.2] | 4.9 [4.6–5.1] | 14.0 [13.4–15.4] † | RHF < forminate 2.44×; forminate < Formik 1.16×; RHF < forminate-npm 2.23×; forminate-npm < Formik 1.28×; RHF < Formik 2.84× |
| shipping | `keyInputTaskMedianMs` | 8.2 [8.1–8.3] | 7.8 [7.8–7.8] | 3.4 [3.3–3.4] | 9.4 [9.2–9.5] | RHF < forminate 2.43×; forminate < Formik 1.15×; RHF < forminate-npm 2.33×; forminate-npm < Formik 1.21×; RHF < Formik 2.81× |
| shipping | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| shipping | `renderMs` | 37.4 [36.6–37.7] | 38.3 [37.8–39.2] | 0 [0–0] | 20.9 [20.1–23.1] | RHF < forminate 0 vs 37.4; Formik < forminate 1.79×; RHF < forminate-npm 0 vs 38.3; Formik < forminate-npm 1.83×; RHF < Formik 0 vs 20.9 |
| shipping | `eventTimingMaxMs` | 16 [16–16] † | 0 [0–16] † | 0 [0–0] | 24 [24–24] | RHF < forminate 0 vs 16; forminate < Formik 1.50×; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| shipping | `eventTimingOver16` | 2 [2–2] † | 0 [0–2] † | 0 [0–0] | 6 [4–9] † | RHF < forminate 0 vs 2; forminate < Formik 3.00×; forminate-npm < Formik 0 vs 6; RHF < Formik 0 vs 6 |
| shipping | `taskMs` | 190 [182–191] | 181 [180–188] | 95.4 [93.9–99.6] | 225 [217–233] | RHF < forminate 2.00×; forminate < Formik 1.18×; RHF < forminate-npm 1.90×; forminate-npm < Formik 1.24×; RHF < Formik 2.35× |
| shipping | `scriptMs` | 90.0 [89.4–94.3] | 84.8 [83.8–93.6] | 12.0 [8.9–12.3] | 129 [124–131] | RHF < forminate 7.53×; forminate < Formik 1.43×; RHF < forminate-npm 7.09×; forminate-npm < Formik 1.52×; RHF < Formik 10.8× |
| shipping | `layoutMs` | 4.4 [3.8–4.4] | 4.6 [3.7–4.8] † | 4.2 [3.1–4.2] † | 4.6 [3.5–4.7] † | all comparable |
| shipping | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| shipping | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keyLatencyPooledMs` | 8.2 [7.3–9.6] † | 8.0 [7.5–8.9] † | 3.4 [3.0–3.9] † | 9.5 [8.7–11.0] † | – |
| profile | `keyLatencyMedianMs` | 10.1 [10.0–10.1] | 9.5 [9.3–10.2] | 3.5 [3.4–4.3] | 9.8 [9.4–9.8] | RHF < forminate 2.91×; RHF < forminate-npm 2.75×; RHF < Formik 2.83× |
| profile | `keyLatencyP95Ms` | 13.8 [12.7–14.0] | 13.1 [13.0–14.3] | 5.9 [5.4–7.7] † | 13.8 [13.3–14.7] | RHF < forminate 2.35×; RHF < forminate-npm 2.23×; RHF < Formik 2.35× |
| profile | `keyInputTaskMedianMs` | 10.1 [9.9–10.1] | 9.4 [9.3–10.2] | 3.4 [3.4–4.2] | 9.7 [9.4–9.8] | RHF < forminate 2.96×; RHF < forminate-npm 2.78×; RHF < Formik 2.85× |
| profile | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| profile | `renderMs` | 60.9 [60.4–62.3] | 59.2 [57.9–60.5] | 0 [0–0] | 26.8 [26.3–29.3] | RHF < forminate 0 vs 60.9; Formik < forminate 2.27×; RHF < forminate-npm 0 vs 59.2; Formik < forminate-npm 2.21×; RHF < Formik 0 vs 26.8 |
| profile | `eventTimingMaxMs` | 16 [16–16] | 16 [16–16] | 0 [0–0] | 24 [24–32] | RHF < forminate 0 vs 16; forminate < Formik 1.50×; RHF < forminate-npm 0 vs 16; forminate-npm < Formik 1.50×; RHF < Formik 0 vs 24 |
| profile | `eventTimingOver16` | 7 [5–8] † | 8 [5–9] † | 0 [0–0] | 6 [6–9] † | RHF < forminate 0 vs 7; RHF < forminate-npm 0 vs 8; RHF < Formik 0 vs 6 |
| profile | `taskMs` | 212 [210–214] | 214 [212–217] | 94.4 [94.3–109] | 218 [217–221] | RHF < forminate 2.25×; RHF < forminate-npm 2.27×; RHF < Formik 2.31× |
| profile | `scriptMs` | 126 [124–126] | 117 [116–124] | 13.1 [12.7–16.5] | 129 [129–130] | RHF < forminate 9.56×; RHF < forminate-npm 8.94×; RHF < Formik 9.82× |
| profile | `layoutMs` | 5.0 [4.5–5.1] † | 6.6 [5.4–6.7] | 3.8 [3.6–6.5] † | 4.7 [4.5–5.2] † | forminate < forminate-npm 1.32×; Formik < forminate-npm 1.41× |
| profile | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| profile | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keyLatencyPooledMs` | 10.1 [9.2–11.6] | 10.1 [8.8–11.4] † | 3.7 [3.3–4.6] † | 9.6 [8.8–11.4] † | – |
| conditional | `keyLatencyMedianMs` | 8.6 [7.8–8.8] | 8.3 [8.3–8.8] | 4.0 [3.8–4.2] | 9.3 [9.2–9.4] | RHF < forminate 2.18×; RHF < forminate-npm 2.10×; forminate-npm < Formik 1.12×; RHF < Formik 2.35× |
| conditional | `keyLatencyP95Ms` | 10.4 [10.2–11.3] † | 10.5 [10.5–11.6] | 5.2 [5.2–5.3] | 14.8 [13.6–15.4] | RHF < forminate 2.00×; forminate < Formik 1.42×; RHF < forminate-npm 2.02×; forminate-npm < Formik 1.40×; RHF < Formik 2.83× |
| conditional | `keyInputTaskMedianMs` | 8.6 [7.7–8.7] | 8.3 [8.3–8.7] | 4.0 [3.8–4.2] | 9.2 [9.1–9.4] | RHF < forminate 2.18×; RHF < forminate-npm 2.09×; forminate-npm < Formik 1.11×; RHF < Formik 2.33× |
| conditional | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| conditional | `renderMs` | 31.5 [31.1–32.8] | 31.1 [31.0–32.6] | 0 [0–0] | 24.8 [24.5–24.8] | RHF < forminate 0 vs 31.5; Formik < forminate 1.27×; RHF < forminate-npm 0 vs 31.1; Formik < forminate-npm 1.25×; RHF < Formik 0 vs 24.8 |
| conditional | `eventTimingMaxMs` | 0 [0–0] † | 0 [0–16] † | 0 [0–0] | 32 [24–32] | forminate < Formik 0 vs 32; forminate-npm < Formik 0 vs 32; RHF < Formik 0 vs 32 |
| conditional | `eventTimingOver16` | 0 [0–0] † | 0 [0–2] † | 0 [0–0] | 7 [6–7] † | forminate < Formik 0 vs 7; forminate-npm < Formik 0 vs 7; RHF < Formik 0 vs 7 |
| conditional | `taskMs` | 168 [163–210] | 181 [180–187] | 120 [106–121] | 235 [224–237] | RHF < forminate 1.40×; forminate < Formik 1.40×; RHF < forminate-npm 1.50×; forminate-npm < Formik 1.30×; RHF < Formik 1.96× |
| conditional | `scriptMs` | 89.2 [85.1–95.8] | 88.5 [88.4–92.0] | 15.5 [13.7–16.2] | 126 [125–129] | RHF < forminate 5.75×; forminate < Formik 1.41×; RHF < forminate-npm 5.71×; forminate-npm < Formik 1.42×; RHF < Formik 8.11× |
| conditional | `layoutMs` | 5.3 [4.5–6.1] † | 5.7 [4.3–8.5] † | 5.6 [4.8–6.3] † | 5.1 [4.6–5.6] † | all comparable |
| conditional | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| conditional | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keyLatencyPooledMs` | 8.1 [7.6–9.3] † | 8.4 [8.0–9.1] | 3.9 [3.4–4.3] † | 9.3 [8.6–10.7] † | – |
| dependent | `keyLatencyMedianMs` | 8.0 [7.8–8.0] | 7.4 [7.1–7.5] | 3.0 [2.9–3.5] | 7.9 [7.9–8.4] | RHF < forminate 2.69×; RHF < forminate-npm 2.51×; RHF < Formik 2.68× |
| dependent | `keyLatencyP95Ms` | 9.9 [9.6–10.1] | 8.5 [8.4–9.6] | 4.3 [4.1–4.4] | 11.8 [11.5–12.3] | RHF < forminate 2.27×; forminate < Formik 1.20×; RHF < forminate-npm 1.96×; forminate-npm < Formik 1.39×; RHF < Formik 2.71× |
| dependent | `keyInputTaskMedianMs` | 7.8 [7.7–8.0] | 7.3 [7.1–7.4] | 2.9 [2.9–3.4] | 7.9 [7.8–8.4] | RHF < forminate 2.71×; RHF < forminate-npm 2.53×; RHF < Formik 2.72× |
| dependent | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| dependent | `renderMs` | 37.6 [36.0–37.8] | 35.0 [34.4–36.0] | 0 [0–0] | 19.4 [19.2–20.0] | RHF < forminate 0 vs 37.6; Formik < forminate 1.94×; RHF < forminate-npm 0 vs 35; Formik < forminate-npm 1.80×; RHF < Formik 0 vs 19.4 |
| dependent | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| dependent | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4 [4–4] | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| dependent | `taskMs` | 179 [167–179] | 163 [158–165] | 90.6 [88.5–94.8] | 192 [190–197] | RHF < forminate 1.98×; RHF < forminate-npm 1.80×; forminate-npm < Formik 1.17×; RHF < Formik 2.12× |
| dependent | `scriptMs` | 87.9 [86.4–88.4] | 79.9 [79.9–80.1] | 12.6 [12.3–13.4] | 103 [98.9–105] | RHF < forminate 6.97×; forminate < Formik 1.18×; RHF < forminate-npm 6.34×; forminate-npm < Formik 1.29×; RHF < Formik 8.21× |
| dependent | `layoutMs` | 5.1 [3.7–5.4] † | 3.7 [3.5–3.9] | 3.7 [3.4–4.4] † | 4.7 [4.4–5.5] | forminate-npm < Formik 1.26× |
| dependent | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| dependent | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keyLatencyPooledMs` | 7.8 [7.3–8.3] | 7.4 [6.8–7.9] | 3.1 [2.7–3.6] † | 8.1 [7.3–9.4] † | – |
| large (50) | `keyLatencyMedianMs` | 14.3 [13.1–15.6] | 13.9 [13.3–13.9] | 5.8 [5.5–6.0] | 19.6 [19.1–19.6] | RHF < forminate 2.47×; forminate < Formik 1.37×; RHF < forminate-npm 2.40×; forminate-npm < Formik 1.41×; RHF < Formik 3.38× |
| large (50) | `keyLatencyP95Ms` | 19.1 [18.9–19.8] | 17.5 [16.1–17.9] | 7.3 [6.9–8.4] | 27.0 [26.6–28.0] | RHF < forminate 2.61×; forminate < Formik 1.41×; RHF < forminate-npm 2.40×; forminate-npm < Formik 1.54×; RHF < Formik 3.70× |
| large (50) | `keyInputTaskMedianMs` | 14.2 [13.1–15.3] | 13.8 [13.2–13.9] | 5.8 [5.5–6.0] | 19.3 [19.1–19.6] | RHF < forminate 2.44×; forminate < Formik 1.36×; RHF < forminate-npm 2.38×; forminate-npm < Formik 1.40×; RHF < Formik 3.33× |
| large (50) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (50) | `renderMs` | 77.6 [71.8–78.9] | 72.0 [71.9–73.0] | 0 [0–0] | 52.5 [51.8–53.7] | RHF < forminate 0 vs 77.6; Formik < forminate 1.48×; RHF < forminate-npm 0 vs 72; Formik < forminate-npm 1.37×; RHF < Formik 0 vs 52.5 |
| large (50) | `eventTimingMaxMs` | 16 [16–24] † | 16 [16–16] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 16; forminate < Formik 2.50×; RHF < forminate-npm 0 vs 16; forminate-npm < Formik 2.50×; RHF < Formik 0 vs 40 |
| large (50) | `eventTimingOver16` | 45 [30–52] † | 30 [30–36] † | 0 [0–0] | 80 [80–80] | RHF < forminate 0 vs 45; forminate < Formik 1.78×; RHF < forminate-npm 0 vs 30; forminate-npm < Formik 2.67×; RHF < Formik 0 vs 80 |
| large (50) | `taskMs` | 298 [292–313] | 306 [283–312] | 146 [144–153] | 412 [403–427] | RHF < forminate 2.05×; forminate < Formik 1.38×; RHF < forminate-npm 2.11×; forminate-npm < Formik 1.34×; RHF < Formik 2.83× |
| large (50) | `scriptMs` | 163 [155–181] | 159 [156–159] | 14.6 [14.0–16.9] | 283 [279–293] | RHF < forminate 11.1×; forminate < Formik 1.74×; RHF < forminate-npm 10.8×; forminate-npm < Formik 1.79×; RHF < Formik 19.4× |
| large (50) | `layoutMs` | 7.1 [4.4–8.2] † | 6.9 [5.4–8.6] † | 5.6 [5.0–7.6] † | 5.6 [4.1–6.0] † | all comparable |
| large (50) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (50) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keyLatencyPooledMs` | 14.7 [12.8–16.3] | 13.8 [12.8–15.4] | 5.8 [5.2–6.3] | 19.5 [18.4–21.8] † | – |
| large (200) | `keyLatencyMedianMs` | 35.0 [34.4–35.0] | 33.4 [33.2–34.5] | 10.8 [10.2–10.9] | 59.0 [58.2–60.6] | RHF < forminate 3.24×; forminate < Formik 1.69×; RHF < forminate-npm 3.09×; forminate-npm < Formik 1.77×; RHF < Formik 5.46× |
| large (200) | `keyLatencyP95Ms` | 43.1 [41.5–43.5] | 39.9 [39.8–41.6] | 14.5 [12.1–15.6] † | 79.4 [77.5–80.4] | RHF < forminate 2.98×; forminate < Formik 1.84×; RHF < forminate-npm 2.76×; forminate-npm < Formik 1.99×; RHF < Formik 5.50× |
| large (200) | `keyInputTaskMedianMs` | 34.8 [34.1–35.0] | 33.2 [32.8–34.5] | 10.8 [10.1–10.8] | 58.9 [57.3–60.2] | RHF < forminate 3.23×; forminate < Formik 1.70×; RHF < forminate-npm 3.09×; forminate-npm < Formik 1.77×; RHF < Formik 5.48× |
| large (200) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (200) | `renderMs` | 223 [221–224] | 217 [216–223] | 0 [0–0] | 156 [155–162] | RHF < forminate 0 vs 223; Formik < forminate 1.43×; RHF < forminate-npm 0 vs 217; Formik < forminate-npm 1.39×; RHF < Formik 0 vs 156 |
| large (200) | `eventTimingMaxMs` | 40 [40–40] | 40 [32–40] | 0 [0–16] † | 96 [88–104] | RHF < forminate 0 vs 40; forminate < Formik 2.40×; RHF < forminate-npm 0 vs 40; forminate-npm < Formik 2.40×; RHF < Formik 0 vs 96 |
| large (200) | `eventTimingOver16` | 80 [80–80] | 80 [80–80] | 0 [0–2] † | 80 [80–80] | RHF < forminate 0 vs 80; RHF < forminate-npm 0 vs 80; RHF < Formik 0 vs 80 |
| large (200) | `taskMs` | 726 [700–733] | 702 [690–717] | 252 [245–254] | 1,228 [1,215–1,282] | RHF < forminate 2.88×; forminate < Formik 1.69×; RHF < forminate-npm 2.78×; forminate-npm < Formik 1.75×; RHF < Formik 4.87× |
| large (200) | `scriptMs` | 434 [414–435] | 409 [399–409] | 18.1 [15.1–20.8] † | 846 [830–862] | RHF < forminate 24.0×; forminate < Formik 1.95×; RHF < forminate-npm 22.6×; forminate-npm < Formik 2.07×; RHF < Formik 46.7× |
| large (200) | `layoutMs` | 9.5 [8.8–10.2] | 9.5 [8.6–9.7] | 12.9 [11.9–13.9] † | 13.1 [10.6–13.3] † | forminate < RHF 1.35×; forminate < Formik 1.38×; forminate-npm < RHF 1.36×; forminate-npm < Formik 1.38× |
| large (200) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (200) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keyLatencyPooledMs` | 35.0 [32.8–37.4] | 33.4 [31.2–36.2] | 10.8 [10.1–11.9] | 59.9 [56.6–63.8] | – |

</details>

<details>
<summary>Empty submit (8 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `clickToErrorsMs` | 7.4 [5.8–9.1] † | 7.2 [5.5–8.0] † | 6.2 [6.1–8.1] | 8.8 [8.6–9.0] | forminate-npm < Formik 1.22×; RHF < Formik 1.42× |
| login | `clickToErrorsPaintMs` | 10.5 [10.5–10.9] | 13.2 [11.4–15.9] † | 12.0 [10.2–12.5] | 10.3 [10.3–12.1] | forminate < forminate-npm 1.26× |
| login | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| login | `renderMs` | 0.90 [0.90–1.1] † | 1.3 [0.90–1.6] † | 0.20 [0.20–0.20] † | 0.80 [0.80–1.0] | RHF < forminate 4.50×; RHF < forminate-npm 6.50×; RHF < Formik 4.00× |
| login | `taskMs` | 44.5 [41.6–48.4] | 45.0 [42.6–48.9] | 31.4 [30.8–33.9] | 33.6 [31.6–36.4] | RHF < forminate 1.41×; Formik < forminate 1.32×; RHF < forminate-npm 1.43×; Formik < forminate-npm 1.34× |
| login | `scriptMs` | 5.8 [5.0–6.8] † | 6.3 [4.9–7.1] † | 6.0 [5.7–7.3] | 8.9 [8.2–9.2] | forminate < Formik 1.53×; forminate-npm < Formik 1.42×; RHF < Formik 1.49× |
| login | `layoutMs` | 5.4 [5.0–5.6] | 5.4 [5.4–5.6] | 0.81 [0.74–0.84] | 0.69 [0.68–0.79] | RHF < forminate 6.65×; Formik < forminate 7.81×; RHF < forminate-npm 6.71×; Formik < forminate-npm 7.87× |
| login | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `clickToErrorsMs` | 7.9 [7.8–9.1] † | 5.9 [5.8–6.5] † | 6.8 [6.5–8.7] | 8.6 [7.8–9.0] | forminate-npm < forminate 1.34×; forminate-npm < Formik 1.46× |
| signup | `clickToErrorsPaintMs` | 12.7 [11.0–13.0] † | 13.3 [10.6–14.2] | 10.7 [10.5–11.7] | 12.3 [12.3–12.7] | RHF < Formik 1.15× |
| signup | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| signup | `renderMs` | 1.7 [1.3–1.9] † | 1.1 [1.0–1.1] † | 0.20 [0.10–0.20] † | 1.2 [1.1–1.3] | forminate-npm < forminate 1.54×; RHF < forminate 8.50×; RHF < forminate-npm 5.50×; RHF < Formik 6.00× |
| signup | `taskMs` | 42.2 [41.1–50.3] | 40.9 [40.2–44.1] | 31.7 [31.4–34.7] | 30.9 [30.1–32.6] | RHF < forminate 1.33×; Formik < forminate 1.36×; RHF < forminate-npm 1.29×; Formik < forminate-npm 1.32× |
| signup | `scriptMs` | 7.2 [6.6–7.9] † | 5.3 [5.1–5.8] † | 6.4 [6.3–7.6] | 8.6 [8.1–9.1] | forminate-npm < forminate 1.34×; forminate < Formik 1.20×; forminate-npm < RHF 1.21×; forminate-npm < Formik 1.61×; RHF < Formik 1.33× |
| signup | `layoutMs` | 5.2 [5.1–5.4] | 5.3 [4.7–5.3] | 0.92 [0.90–1.0] | 0.76 [0.61–0.88] | RHF < forminate 5.66×; Formik < forminate 6.88×; RHF < forminate-npm 5.80×; Formik < forminate-npm 7.05×; Formik < RHF 1.22× |
| signup | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `clickToErrorsMs` | 6.4 [5.6–6.8] † | 7.1 [6.6–7.2] † | 7.2 [7.1–8.6] | 10.0 [9.7–10.2] | forminate < RHF 1.13×; forminate < Formik 1.56×; forminate-npm < Formik 1.41×; RHF < Formik 1.39× |
| contact | `clickToErrorsPaintMs` | 12.4 [11.9–14.8] | 10.9 [9.5–12.7] | 10.8 [10.6–11.1] | 11.7 [11.3–14.1] | RHF < forminate 1.15× |
| contact | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| contact | `renderMs` | 1.0 [0.90–1.2] † | 1.0 [1.0–1.3] † | 0.10 [0.10–0.10] † | 1.1 [0.90–1.4] † | RHF < forminate 10.0×; RHF < forminate-npm 10.0×; RHF < Formik 11.0× |
| contact | `taskMs` | 50.5 [45.7–55.2] | 53.7 [51.5–54.5] | 33.5 [32.2–34.2] | 38.4 [36.1–40.3] | RHF < forminate 1.51×; Formik < forminate 1.31×; RHF < forminate-npm 1.60×; Formik < forminate-npm 1.40×; RHF < Formik 1.15× |
| contact | `scriptMs` | 5.5 [5.1–6.4] † | 5.8 [5.4–6.0] † | 6.8 [6.6–7.7] | 10.0 [9.8–10.1] | forminate < RHF 1.25×; forminate < Formik 1.82×; forminate-npm < RHF 1.18×; forminate-npm < Formik 1.71×; RHF < Formik 1.46× |
| contact | `layoutMs` | 7.2 [5.9–7.9] † | 8.3 [8.0–8.3] | 0.98 [0.82–0.99] | 0.82 [0.72–0.97] | forminate < forminate-npm 1.15×; RHF < forminate 7.33×; Formik < forminate 8.78×; RHF < forminate-npm 8.42×; Formik < forminate-npm 10.1× |
| contact | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `clickToErrorsMs` | 9.1 [8.7–9.9] † | 6.6 [6.5–7.5] | 7.7 [7.2–8.0] † | 9.1 [9.0–11.0] † | forminate-npm < forminate 1.38×; RHF < forminate 1.18×; forminate-npm < Formik 1.38×; RHF < Formik 1.18× |
| shipping | `clickToErrorsPaintMs` | 12.0 [10.8–14.1] | 13.8 [13.0–14.5] | 10.7 [10.3–11.8] | 12.5 [10.9–12.7] | RHF < forminate-npm 1.29×; Formik < forminate-npm 1.10× |
| shipping | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| shipping | `renderMs` | 1.8 [1.7–2.4] † | 1.6 [1.4–1.6] | 0.20 [0.20–0.20] | 1.1 [1.1–1.5] | forminate-npm < forminate 1.13×; RHF < forminate 9.00×; Formik < forminate 1.64×; RHF < forminate-npm 8.00×; RHF < Formik 5.50× |
| shipping | `taskMs` | 57.0 [52.7–59.8] | 48.9 [48.3–54.5] † | 31.8 [31.4–32.1] | 36.2 [33.4–37.3] | RHF < forminate 1.79×; Formik < forminate 1.57×; RHF < forminate-npm 1.54×; Formik < forminate-npm 1.35×; RHF < Formik 1.14× |
| shipping | `scriptMs` | 7.8 [7.6–8.6] | 6.6 [5.3–7.1] | 6.7 [6.5–7.1] | 9.6 [9.5–10.8] | forminate-npm < forminate 1.18×; RHF < forminate 1.17×; forminate < Formik 1.23×; forminate-npm < Formik 1.45×; RHF < Formik 1.44× |
| shipping | `layoutMs` | 8.4 [8.0–8.9] | 7.6 [7.6–8.2] † | 0.93 [0.70–0.95] | 0.75 [0.63–0.95] † | RHF < forminate 9.00×; Formik < forminate 11.2×; RHF < forminate-npm 8.16×; Formik < forminate-npm 10.2× |
| shipping | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `clickToErrorsMs` | 7.9 [6.7–8.3] † | 5.8 [5.6–6.2] | 7.4 [6.1–8.3] | 11.4 [7.8–12.3] † | forminate-npm < forminate 1.36×; forminate-npm < Formik 1.97× |
| profile | `clickToErrorsPaintMs` | 11.0 [9.6–12.3] | 13.8 [13.0–14.6] | 12.1 [9.8–12.6] | 13.9 [13.3–14.2] | forminate < forminate-npm 1.25×; forminate < Formik 1.26×; RHF < forminate-npm 1.14×; RHF < Formik 1.15× |
| profile | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| profile | `renderMs` | 1.6 [1.6–1.7] † | 1.2 [1.2–1.3] | 0.20 [0.20–0.20] † | 1.6 [1.4–1.8] † | forminate-npm < forminate 1.33×; RHF < forminate 8.00×; RHF < forminate-npm 6.00×; forminate-npm < Formik 1.33×; RHF < Formik 8.00× |
| profile | `taskMs` | 45.3 [45.1–52.4] | 44.0 [43.3–46.0] | 33.1 [29.3–34.9] | 37.6 [32.2–39.3] | RHF < forminate 1.37×; Formik < forminate 1.21×; RHF < forminate-npm 1.33×; Formik < forminate-npm 1.17× |
| profile | `scriptMs` | 6.6 [6.1–6.7] | 5.4 [5.4–5.9] | 7.1 [6.3–7.7] | 11.9 [8.8–12.0] † | forminate-npm < forminate 1.22×; forminate < Formik 1.80×; forminate-npm < RHF 1.31×; forminate-npm < Formik 2.20×; RHF < Formik 1.67× |
| profile | `layoutMs` | 5.3 [4.6–5.4] | 4.6 [4.5–5.2] | 0.73 [0.68–0.74] | 0.65 [0.65–0.70] † | RHF < forminate 7.24×; Formik < forminate 8.07×; RHF < forminate-npm 6.31×; Formik < forminate-npm 7.04× |
| profile | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `clickToErrorsMs` | 7.5 [6.3–7.8] † | 5.0 [4.8–5.4] † | 7.6 [6.5–7.8] | 7.8 [7.7–8.1] | forminate-npm < forminate 1.50×; forminate-npm < RHF 1.52×; forminate-npm < Formik 1.56× |
| conditional | `clickToErrorsPaintMs` | 12.3 [9.1–14.4] † | 13.7 [11.0–15.2] | 12.2 [10.5–14.1] | 12.2 [11.1–12.4] | all comparable |
| conditional | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| conditional | `renderMs` | 1.0 [1.0–1.2] † | 0.80 [0.80–0.80] | 0.20 [0.20–0.20] † | 1.2 [1.2–1.5] | forminate-npm < forminate 1.25×; RHF < forminate 5.00×; RHF < forminate-npm 4.00×; forminate-npm < Formik 1.50×; RHF < Formik 6.00× |
| conditional | `taskMs` | 46.3 [43.3–55.0] | 41.1 [40.6–42.9] | 31.1 [30.1–32.1] | 31.4 [30.6–31.5] | forminate-npm < forminate 1.13×; RHF < forminate 1.49×; Formik < forminate 1.48×; RHF < forminate-npm 1.32×; Formik < forminate-npm 1.31× |
| conditional | `scriptMs` | 5.8 [5.4–6.6] † | 4.5 [4.3–4.6] † | 6.4 [6.3–7.2] | 8.5 [8.3–8.6] | forminate-npm < forminate 1.30×; forminate < Formik 1.46×; forminate-npm < RHF 1.43×; forminate-npm < Formik 1.90×; RHF < Formik 1.33× |
| conditional | `layoutMs` | 4.5 [4.5–5.0] | 4.1 [4.0–4.4] | 0.84 [0.79–0.86] | 0.69 [0.57–0.77] † | RHF < forminate 5.32×; Formik < forminate 6.51×; RHF < forminate-npm 4.87×; Formik < forminate-npm 5.96×; Formik < RHF 1.22× |
| conditional | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `clickToErrorsMs` | 7.5 [6.5–9.2] † | 6.0 [5.9–8.8] † | 7.4 [6.8–7.9] † | 9.7 [7.1–10.0] † | all comparable |
| dependent | `clickToErrorsPaintMs` | 12.0 [11.3–12.0] | 12.4 [11.4–13.9] | 10.7 [9.8–12.6] | 12.8 [11.6–13.5] | all comparable |
| dependent | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| dependent | `renderMs` | 1.1 [0.90–1.3] † | 1.1 [0.90–1.4] † | 0.20 [0.20–0.20] † | 1.1 [1.1–1.1] | RHF < forminate 5.50×; RHF < forminate-npm 5.50×; RHF < Formik 5.50× |
| dependent | `taskMs` | 55.6 [55.2–56.8] | 46.2 [44.7–47.6] | 33.9 [33.4–34.2] | 33.8 [31.4–34.2] † | forminate-npm < forminate 1.20×; RHF < forminate 1.64×; Formik < forminate 1.65×; RHF < forminate-npm 1.36×; Formik < forminate-npm 1.37× |
| dependent | `scriptMs` | 6.0 [5.9–7.8] † | 5.6 [4.9–7.4] † | 6.5 [6.5–7.1] † | 9.8 [7.7–10.2] † | forminate-npm < Formik 1.76×; RHF < Formik 1.50× |
| dependent | `layoutMs` | 6.7 [6.4–6.8] | 5.8 [4.9–6.0] | 1.0 [0.88–1.1] † | 0.71 [0.56–0.74] † | forminate-npm < forminate 1.16×; RHF < forminate 6.73×; Formik < forminate 9.50×; RHF < forminate-npm 5.79×; Formik < forminate-npm 8.18×; Formik < RHF 1.41× |
| dependent | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `clickToErrorsMs` | 16.2 [15.6–16.5] | 14.0 [13.8–20.8] † | 10.8 [9.9–12.8] | 13.6 [12.4–13.8] | RHF < forminate 1.50×; Formik < forminate 1.19×; RHF < forminate-npm 1.30× |
| large (50) | `clickToErrorsPaintMs` | 21.0 [20.6–21.1] | 19.2 [18.6–26.2] † | 12.5 [12.1–14.3] | 17.0 [15.7–17.4] | RHF < forminate 1.68×; Formik < forminate 1.24×; RHF < forminate-npm 1.54×; Formik < forminate-npm 1.13×; RHF < Formik 1.36× |
| large (50) | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| large (50) | `renderMs` | 5.3 [4.5–5.5] | 4.6 [4.6–6.2] † | 1.1 [1.0–1.3] | 2.4 [2.4–2.7] | RHF < forminate 4.82×; Formik < forminate 2.21×; RHF < forminate-npm 4.18×; Formik < forminate-npm 1.92×; RHF < Formik 2.18× |
| large (50) | `taskMs` | 95.3 [86.6–95.9] | 91.6 [78.7–107] | 39.2 [37.9–41.0] | 37.4 [35.5–39.3] | RHF < forminate 2.43×; Formik < forminate 2.55×; RHF < forminate-npm 2.34×; Formik < forminate-npm 2.45× |
| large (50) | `scriptMs` | 15.7 [15.0–15.8] | 13.9 [13.4–18.9] † | 9.4 [8.9–10.4] | 13.8 [12.9–14.4] | RHF < forminate 1.66×; Formik < forminate 1.14×; RHF < forminate-npm 1.47×; RHF < Formik 1.46× |
| large (50) | `layoutMs` | 18.7 [17.1–19.8] | 19.3 [14.5–21.2] † | 1.2 [1.1–1.2] | 1.1 [1.0–1.2] | RHF < forminate 15.5×; Formik < forminate 16.5×; RHF < forminate-npm 16.1×; Formik < forminate-npm 17.1× |
| large (50) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `clickToErrorsMs` | 39.9 [39.1–40.5] | 36.8 [35.9–38.7] | 16.3 [15.3–17.7] | 29.3 [28.1–30.6] | RHF < forminate 2.45×; Formik < forminate 1.36×; RHF < forminate-npm 2.26×; Formik < forminate-npm 1.26×; RHF < Formik 1.80× |
| large (200) | `clickToErrorsPaintMs` | 53.7 [53.3–56.8] | 48.4 [47.0–51.1] | 18.7 [17.5–20.0] | 35.0 [33.6–35.9] | forminate-npm < forminate 1.11×; RHF < forminate 2.87×; Formik < forminate 1.53×; RHF < forminate-npm 2.59×; Formik < forminate-npm 1.38×; RHF < Formik 1.87× |
| large (200) | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| large (200) | `renderMs` | 15.4 [15.4–15.6] | 15.4 [14.3–16.2] | 3.1 [3.0–3.2] | 5.8 [5.7–6.2] | RHF < forminate 4.97×; Formik < forminate 2.65×; RHF < forminate-npm 4.97×; Formik < forminate-npm 2.65×; RHF < Formik 1.87× |
| large (200) | `taskMs` | 153 [153–166] | 154 [154–165] | 48.6 [44.8–50.3] | 56.8 [51.1–58.4] | RHF < forminate 3.14×; Formik < forminate 2.69×; RHF < forminate-npm 3.18×; Formik < forminate-npm 2.72×; RHF < Formik 1.17× |
| large (200) | `scriptMs` | 37.1 [36.2–38.2] | 34.1 [32.6–35.7] | 13.1 [12.5–13.3] | 26.8 [26.1–26.9] | RHF < forminate 2.83×; Formik < forminate 1.38×; RHF < forminate-npm 2.60×; Formik < forminate-npm 1.27×; RHF < Formik 2.04× |
| large (200) | `layoutMs` | 41.9 [41.3–43.1] | 41.3 [41.3–45.4] | 2.0 [1.8–2.0] | 2.0 [2.0–2.2] | RHF < forminate 21.4×; Formik < forminate 20.7×; RHF < forminate-npm 21.1×; Formik < forminate-npm 20.4× |
| large (200) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |

</details>

<details>
<summary>Fill and submit (9 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `clickToSubmitMs` | 7.8 [7.2–8.2] | – | 5.2 [5.2–5.2] | 5.5 [5.5–5.7] | RHF < forminate 1.50×; Formik < forminate 1.42× |
| login | `fillCommits` | 42 [42–42] | – | 2 [2–2] | 70 [70–70] | RHF < forminate 21.0×; forminate < Formik 1.67×; RHF < Formik 35.0× |
| login | `fillRenderMs` | 30.8 [29.5–32.0] | – | 0.30 [0.30–0.30] † | 14.8 [14.2–15.0] | RHF < forminate 102.7×; Formik < forminate 2.08×; RHF < Formik 49.3× |
| login | `fillTaskMs` | 222 [207–228] | – | 136 [131–147] | 199 [194–203] | RHF < forminate 1.62×; Formik < forminate 1.11×; RHF < Formik 1.46× |
| login | `fillScriptMs` | 95.9 [90.1–101] | – | 28.1 [26.2–30.2] | 99.3 [99.3–102] | RHF < forminate 3.41×; RHF < Formik 3.53× |
| login | `fillLayoutMs` | 14.2 [14.2–14.4] | – | 5.4 [5.3–5.6] | 4.9 [4.9–5.1] | RHF < forminate 2.64×; Formik < forminate 2.87× |
| login | `fillWallMs` | 979 [960–988] | – | 930 [915–944] | 972 [970–976] | – |
| login | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| login | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| signup | `clickToSubmitMs` | 6.8 [4.4–8.3] † | – | 5.2 [5.1–5.4] | 5.9 [4.0–6.5] † | all comparable |
| signup | `fillCommits` | 76 [76–76] | – | 2 [2–2] | 128 [128–128] | RHF < forminate 38.0×; forminate < Formik 1.68×; RHF < Formik 64.0× |
| signup | `fillRenderMs` | 59.9 [51.8–61.2] | – | 0.40 [0.40–0.50] | 24.7 [24.5–25.8] | RHF < forminate 149.8×; Formik < forminate 2.42×; RHF < Formik 61.8× |
| signup | `fillTaskMs` | 368 [344–378] | – | 220 [217–223] | 335 [333–352] | RHF < forminate 1.67×; RHF < Formik 1.52× |
| signup | `fillScriptMs` | 169 [156–176] | – | 39.8 [38.7–39.9] | 178 [176–182] | RHF < forminate 4.26×; RHF < Formik 4.48× |
| signup | `fillLayoutMs` | 22.5 [21.3–24.0] | – | 9.3 [9.1–9.3] | 8.4 [8.3–8.4] | RHF < forminate 2.43×; Formik < forminate 2.67×; Formik < RHF 1.10× |
| signup | `fillWallMs` | 1,487 [1,483–1,517] | – | 1,384 [1,381–1,402] | 1,474 [1,464–1,493] | – |
| signup | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| signup | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| contact | `clickToSubmitMs` | 9.9 [9.1–10.9] | – | 4.6 [2.8–5.5] † | 5.6 [3.0–6.5] † | RHF < forminate 2.15×; Formik < forminate 1.77× |
| contact | `fillCommits` | 83 [83–84] | – | 2 [2–2] | 150 [150–150] | RHF < forminate 41.5×; forminate < Formik 1.81×; RHF < Formik 75.0× |
| contact | `fillRenderMs` | 70.1 [68.5–76.4] | – | 0.30 [0.30–0.30] † | 29.3 [28.8–29.7] † | RHF < forminate 233.7×; Formik < forminate 2.39×; RHF < Formik 97.7× |
| contact | `fillTaskMs` | 377 [362–430] | – | 244 [240–262] † | 387 [373–400] † | RHF < forminate 1.54×; RHF < Formik 1.58× |
| contact | `fillScriptMs` | 177 [177–204] | – | 40.1 [38.2–40.3] † | 194 [186–195] † | RHF < forminate 4.42×; RHF < Formik 4.83× |
| contact | `fillLayoutMs` | 19.7 [18.8–21.5] | – | 11.2 [11.0–12.0] † | 10.4 [10.3–10.7] † | RHF < forminate 1.75×; Formik < forminate 1.89× |
| contact | `fillWallMs` | 1,581 [1,562–1,635] | – | 1,478 [1,464–1,492] | 1,596 [1,595–1,624] | – |
| contact | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| contact | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| shipping | `clickToSubmitMs` | 11.0 [10.0–11.2] | – | 5.6 [5.1–5.7] | 6.5 [6.5–6.7] | RHF < forminate 1.96×; Formik < forminate 1.69×; RHF < Formik 1.16× |
| shipping | `fillCommits` | 117 [117–117] | – | 2 [2–2] | 196 [196–196] | RHF < forminate 58.5×; forminate < Formik 1.68×; RHF < Formik 98.0× |
| shipping | `fillRenderMs` | 116 [114–120] | – | 0.50 [0.40–0.60] | 43.1 [42.8–44.5] | RHF < forminate 232.4×; Formik < forminate 2.70×; RHF < Formik 86.2× |
| shipping | `fillTaskMs` | 599 [573–608] | – | 356 [347–374] | 529 [515–540] | RHF < forminate 1.68×; Formik < forminate 1.13×; RHF < Formik 1.49× |
| shipping | `fillScriptMs` | 300 [287–304] | – | 53.9 [51.3–54.1] | 277 [277–288] | RHF < forminate 5.56×; RHF < Formik 5.14× |
| shipping | `fillLayoutMs` | 32.1 [30.2–32.7] | – | 15.4 [15.0–15.9] | 13.6 [13.4–13.9] | RHF < forminate 2.09×; Formik < forminate 2.36×; Formik < RHF 1.13× |
| shipping | `fillWallMs` | 2,167 [2,145–2,172] | – | 1,942 [1,938–1,973] | 2,083 [2,065–2,089] | – |
| shipping | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| shipping | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| profile | `clickToSubmitMs` | 10.1 [9.2–10.8] | – | 4.6 [4.4–5.3] | 6.6 [6.4–6.7] | RHF < forminate 2.20×; Formik < forminate 1.53×; RHF < Formik 1.44× |
| profile | `fillCommits` | 48 [48–48] | – | 2 [2–2] | 70 [70–70] | RHF < forminate 24.0×; forminate < Formik 1.46×; RHF < Formik 35.0× |
| profile | `fillRenderMs` | 61.7 [58.1–63.5] | – | 0.60 [0.50–0.60] † | 23.2 [19.8–23.3] | RHF < forminate 102.8×; Formik < forminate 2.66×; RHF < Formik 38.7× |
| profile | `fillTaskMs` | 266 [262–275] | – | 147 [140–151] | 213 [175–218] | RHF < forminate 1.81×; Formik < forminate 1.25×; RHF < Formik 1.45× |
| profile | `fillScriptMs` | 134 [127–136] | – | 26.8 [26.3–27.1] | 109 [87.8–110] | RHF < forminate 5.01×; Formik < forminate 1.23×; RHF < Formik 4.07× |
| profile | `fillLayoutMs` | 19.0 [17.3–19.9] | – | 8.5 [8.2–8.7] | 5.9 [5.7–6.8] | RHF < forminate 2.24×; Formik < forminate 3.20×; Formik < RHF 1.43× |
| profile | `fillWallMs` | 1,055 [1,046–1,055] | – | 995 [973–995] | 1,031 [995–1,040] | – |
| profile | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| profile | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| conditional | `clickToSubmitMs` | 11.5 [11.0–11.8] | – | 5.5 [5.4–5.5] | 6.7 [6.5–7.0] | RHF < forminate 2.09×; Formik < forminate 1.72×; RHF < Formik 1.22× |
| conditional | `fillCommits` | 86 [86–86] | – | 3 [3–3] | 148 [148–148] | RHF < forminate 28.7×; forminate < Formik 1.72×; RHF < Formik 49.3× |
| conditional | `fillRenderMs` | 67.7 [66.6–73.0] | – | 1.6 [1.4–1.6] | 38.5 [38.4–40.1] | RHF < forminate 42.3×; Formik < forminate 1.76×; RHF < Formik 24.1× |
| conditional | `fillTaskMs` | 442 [433–461] | – | 273 [268–281] | 421 [404–425] | RHF < forminate 1.62×; RHF < Formik 1.54× |
| conditional | `fillScriptMs` | 203 [200–213] | – | 48.4 [46.2–49.1] | 218 [217–227] | RHF < forminate 4.20×; RHF < Formik 4.51× |
| conditional | `fillLayoutMs` | 25.8 [25.7–25.9] | – | 10.6 [10.4–10.8] | 9.2 [9.1–9.6] | RHF < forminate 2.44×; Formik < forminate 2.79×; Formik < RHF 1.14× |
| conditional | `fillWallMs` | 1,667 [1,667–1,690] | – | 1,545 [1,527–1,555] | 1,651 [1,623–1,680] | – |
| conditional | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| conditional | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| dependent | `clickToSubmitMs` | 7.8 [7.4–8.4] † | – | 5.4 [4.8–5.8] | 7.1 [7.1–7.6] | RHF < forminate 1.44×; RHF < Formik 1.31× |
| dependent | `fillCommits` | 26 [26–26] | – | 4 [4–4] | 30 [30–30] | RHF < forminate 6.50×; forminate < Formik 1.15×; RHF < Formik 7.50× |
| dependent | `fillRenderMs` | 14.7 [13.9–15.1] | – | 1.0 [1.0–1.1] † | 6.4 [6.4–6.6] | RHF < forminate 14.7×; Formik < forminate 2.30×; RHF < Formik 6.40× |
| dependent | `fillTaskMs` | 95.0 [91.3–99.2] | – | 63.2 [56.2–70.9] | 78.5 [74.4–81.7] | RHF < forminate 1.50×; Formik < forminate 1.21×; RHF < Formik 1.24× |
| dependent | `fillScriptMs` | 38.0 [34.2–39.3] | – | 15.4 [15.0–15.8] | 34.9 [32.7–39.3] | RHF < forminate 2.47×; RHF < Formik 2.27× |
| dependent | `fillLayoutMs` | 5.6 [5.6–6.2] | – | 2.1 [1.8–2.4] | 2.2 [2.1–2.3] | RHF < forminate 2.74×; Formik < forminate 2.51× |
| dependent | `fillWallMs` | 527 [524–532] | – | 523 [501–528] | 525 [519–543] | – |
| dependent | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| dependent | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| large (50) | `clickToSubmitMs` | 13.8 [13.7–14.9] | – | 6.6 [6.4–6.7] | 8.4 [8.0–8.5] | RHF < forminate 2.09×; Formik < forminate 1.64×; RHF < Formik 1.27× |
| large (50) | `fillCommits` | 294 [294–294] | – | 2 [2–2] | 384 [384–384] | RHF < forminate 147.0×; forminate < Formik 1.31×; RHF < Formik 192.0× |
| large (50) | `fillRenderMs` | 620 [617–645] | – | 2.4 [2.4–2.5] | 165 [158–170] | RHF < forminate 258.3×; Formik < forminate 3.75×; RHF < Formik 68.8× |
| large (50) | `fillTaskMs` | 1,765 [1,758–1,839] | – | 890 [858–899] | 1,384 [1,325–1,451] | RHF < forminate 1.98×; Formik < forminate 1.27×; RHF < Formik 1.55× |
| large (50) | `fillScriptMs` | 1,072 [1,062–1,112] | – | 89.2 [85.8–92.0] | 768 [745–803] | RHF < forminate 12.0×; Formik < forminate 1.40×; RHF < Formik 8.62× |
| large (50) | `fillLayoutMs` | 50.0 [49.8–52.6] | – | 32.4 [31.9–33.2] | 21.6 [21.4–22.7] | RHF < forminate 1.54×; Formik < forminate 2.31×; Formik < RHF 1.50× |
| large (50) | `fillWallMs` | 5,370 [5,350–5,485] | – | 4,329 [4,326–4,332] | 4,761 [4,713–4,938] | – |
| large (50) | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| large (50) | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |
| large (200) | `clickToSubmitMs` | 32.6 [32.6–33.6] | – | 9.5 [8.2–9.7] † | 12.6 [12.5–14.0] | RHF < forminate 3.43×; Formik < forminate 2.59×; RHF < Formik 1.33× |
| large (200) | `fillCommits` | 1,295 [1,295–1,295] | – | 2 [2–2] | 1,786 [1,786–1,786] | RHF < forminate 647.5×; forminate < Formik 1.38×; RHF < Formik 893.0× |
| large (200) | `fillRenderMs` | 6,798 [6,795–6,833] | – | 5.0 [5.0–5.3] | 1,564 [1,540–1,567] | RHF < forminate 1359.6×; Formik < forminate 4.35×; RHF < Formik 312.7× |
| large (200) | `fillTaskMs` | 15,684 [15,621–15,971] | – | 5,281 [4,675–5,478] | 9,630 [9,494–9,659] | RHF < forminate 2.97×; Formik < forminate 1.63×; RHF < Formik 1.82× |
| large (200) | `fillScriptMs` | 11,004 [10,929–11,167] | – | 311 [281–324] | 5,977 [5,908–6,018] | RHF < forminate 35.4×; Formik < forminate 1.84×; RHF < Formik 19.2× |
| large (200) | `fillLayoutMs` | 243 [243–257] | – | 212 [196–226] | 115 [113–119] | RHF < forminate 1.15×; Formik < forminate 2.12×; Formik < RHF 1.85× |
| large (200) | `fillWallMs` | 31,171 [31,152–31,413] | – | 18,482 [17,758–18,533] | 21,398 [21,353–21,410] | – |
| large (200) | `fillConsoleLogs` | 0 [0–0] | – | 0 [0–0] | 0 [0–0] | – |
| large (200) | `valuesPass` | 1 [1–1] | – | 1 [1–1] | 1 [1–1] | – |

</details>

<details>
<summary>Memory (4 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `heapUsedKB` | 2,593 [2,593–2,593] | – | 2,495 [2,495–2,502] | 2,209 [2,209–2,209] | – |
| login | `heapAboveBlankKB` | 910 [910–910] | – | 813 [813–819] | 527 [526–527] | RHF < forminate 1.12×; Formik < forminate 1.73×; Formik < RHF 1.54× |
| login | `domNodes` | 63 [63–63] | – | 44 [44–44] | 44 [44–44] | RHF < forminate 1.43×; Formik < forminate 1.43× |
| login | `jsEventListeners` | 173 [173–173] | – | 170 [170–170] | 170 [170–170] | all comparable |
| signup | `heapUsedKB` | 2,642 [2,642–2,642] | – | 2,557 [2,557–2,557] | 2,251 [2,251–2,251] | – |
| signup | `heapAboveBlankKB` | 960 [960–960] | – | 875 [875–875] | 568 [568–568] | Formik < forminate 1.69×; Formik < RHF 1.54× |
| signup | `domNodes` | 85 [85–85] | – | 56 [56–56] | 56 [56–56] | RHF < forminate 1.52×; Formik < forminate 1.52× |
| signup | `jsEventListeners` | 177 [177–177] | – | 172 [172–172] | 172 [172–172] | all comparable |
| contact | `heapUsedKB` | 2,630 [2,630–2,630] | – | 2,525 [2,525–2,525] | 2,244 [2,244–2,244] | – |
| contact | `heapAboveBlankKB` | 948 [948–948] | – | 842 [842–842] | 561 [561–561] | RHF < forminate 1.13×; Formik < forminate 1.69×; Formik < RHF 1.50× |
| contact | `domNodes` | 116 [116–116] | – | 89 [89–89] | 89 [89–89] | RHF < forminate 1.30×; Formik < forminate 1.30× |
| contact | `jsEventListeners` | 175 [175–175] | – | 171 [171–171] | 171 [171–171] | all comparable |
| shipping | `heapUsedKB` | 2,842 [2,842–2,842] | – | 2,592 [2,592–2,592] | 2,332 [2,332–2,332] | – |
| shipping | `heapAboveBlankKB` | 1,160 [1,160–1,160] | – | 909 [909–910] | 650 [650–650] | RHF < forminate 1.27×; Formik < forminate 1.78×; Formik < RHF 1.40× |
| shipping | `domNodes` | 208 [208–208] | – | 160 [160–160] | 160 [160–160] | RHF < forminate 1.30×; Formik < forminate 1.30× |
| shipping | `jsEventListeners` | 187 [187–187] | – | 177 [177–177] | 177 [177–177] | all comparable |
| profile | `heapUsedKB` | 2,659 [2,659–2,659] | – | 2,525 [2,525–2,531] | 2,226 [2,226–2,226] | – |
| profile | `heapAboveBlankKB` | 976 [976–976] | – | 843 [843–849] | 544 [544–544] | RHF < forminate 1.16×; Formik < forminate 1.79×; Formik < RHF 1.55× |
| profile | `domNodes` | 182 [182–182] | – | 132 [132–132] | 132 [132–132] | RHF < forminate 1.38×; Formik < forminate 1.38× |
| profile | `jsEventListeners` | 195 [195–195] | – | 181 [181–181] | 181 [181–181] | all comparable |
| conditional | `heapUsedKB` | 2,777 [2,776–2,777] | – | 2,484 [2,484–2,484] | 2,174 [2,174–2,174] | – |
| conditional | `heapAboveBlankKB` | 1,094 [1,094–1,094] | – | 801 [801–801] | 491 [491–491] | RHF < forminate 1.36×; Formik < forminate 2.23×; Formik < RHF 1.63× |
| conditional | `domNodes` | 77 [77–77] | – | 56 [56–56] | 56 [56–56] | RHF < forminate 1.38×; Formik < forminate 1.38× |
| conditional | `jsEventListeners` | 179 [179–179] | – | 173 [173–173] | 173 [173–173] | all comparable |
| dependent | `heapUsedKB` | 2,529 [2,528–2,529] | – | 2,424 [2,424–2,424] | 2,147 [2,147–2,147] | – |
| dependent | `heapAboveBlankKB` | 847 [846–847] | – | 741 [741–742] | 464 [464–464] | RHF < forminate 1.14×; Formik < forminate 1.82×; Formik < RHF 1.60× |
| dependent | `domNodes` | 123 [123–123] | – | 101 [101–101] | 101 [101–101] | RHF < forminate 1.22×; Formik < forminate 1.22× |
| dependent | `jsEventListeners` | 173 [173–173] | – | 170 [170–170] | 170 [170–170] | all comparable |
| large (50) | `heapUsedKB` | 3,268 [3,268–3,269] | – | 2,919 [2,919–2,919] | 2,514 [2,514–2,514] | – |
| large (50) | `heapAboveBlankKB` | 1,586 [1,585–1,586] | – | 1,237 [1,237–1,237] | 832 [831–832] | RHF < forminate 1.28×; Formik < forminate 1.91×; Formik < RHF 1.49× |
| large (50) | `domNodes` | 534 [534–534] | – | 378 [378–378] | 378 [378–378] | RHF < forminate 1.41×; Formik < forminate 1.41× |
| large (50) | `jsEventListeners` | 267 [267–267] | – | 217 [217–217] | 217 [217–217] | RHF < forminate 1.23×; Formik < forminate 1.23× |
| large (200) | `heapUsedKB` | 5,071 [5,071–5,071] | – | 4,379 [4,378–4,379] | 3,449 [3,448–3,449] | – |
| large (200) | `heapAboveBlankKB` | 3,389 [3,388–3,389] | – | 2,697 [2,695–2,697] | 1,766 [1,766–1,766] | RHF < forminate 1.26×; Formik < forminate 1.92×; Formik < RHF 1.53× |
| large (200) | `domNodes` | 2,034 [2,034–2,034] | – | 1,428 [1,428–1,428] | 1,428 [1,428–1,428] | RHF < forminate 1.42×; Formik < forminate 1.42× |
| large (200) | `jsEventListeners` | 567 [567–567] | – | 367 [367–367] | 367 [367–367] | RHF < forminate 1.54×; Formik < forminate 1.54× |

</details>

## Functional results

Every variant must submit the spec's values after a valid fill (after normalisation, listed below), show exactly the spec's error texts on an empty submit, and pass the spec's behaviour checks (`conditional` and `dependent` only). 9 form × variant rows have a finding.

| Form | Variant | Fill: values submitted | Spec checks | Empty submit: error texts | Other findings |
|---|---|---|---|---|---|
| login | forminate | pass 6/6 | – | match | none |
| login | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "Email is required", "Password is required"; shown instead "This field is required." ×2 | none |
| login | RHF | pass 6/6 | – | match | none |
| login | Formik | pass 6/6 | – | match | none |
| signup | forminate | pass 6/6 | – | match | none |
| signup | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "Full name is required", "Email is required", "Password is required" and 2 more; shown instead "This field is required." ×5 | none |
| signup | RHF | pass 6/6 | – | match | none |
| signup | Formik | pass 6/6 | – | match | none |
| contact | forminate | pass 6/6 | – | match | none |
| contact | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "Name is required", "Email is required", "Please choose a subject", "Message is required"; shown instead "This field is required." ×4 | none |
| contact | RHF | pass 6/6 | – | match | none |
| contact | Formik | pass 6/6 | – | match | none |
| shipping | forminate | pass 6/6 | – | match | none |
| shipping | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "First name is required", "Last name is required", "Email is required" and 6 more; shown instead "This field is required." ×9 | none |
| shipping | RHF | pass 6/6 | – | match | none |
| shipping | Formik | pass 6/6 | – | match | none |
| profile | forminate | pass 6/6 | – | match | none |
| profile | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "Username is required", "Date of birth is required", "Please select an option", "Pick at least one interest"; shown instead "This field is required." ×4 | none |
| profile | RHF | pass 6/6 | – | match | none |
| profile | Formik | pass 6/6 | – | match | none |
| conditional | forminate | pass 6/6 | pass 1/1 | match | none |
| conditional | forminate-npm | not measured (by design) | FAIL 0/1: "employed shows 2 more fields; empty submit then shows 3 errors" (errors shown: "This field is required.", "This field is required.", "This field is required."; onSubmit called: no; same number of errors as expected, different text) | differs in 6/6 runs: missing "Full name is required", "Please select your employment status"; shown instead "This field is required." ×2 | none |
| conditional | RHF | pass 6/6 | pass 1/1 | match | none |
| conditional | Formik | pass 6/6 | pass 1/1 | match | none |
| dependent | forminate | pass 6/6 | pass 2/2 | match | none |
| dependent | forminate-npm | not measured (by design) | FAIL 1/2: "changing the country resets the chosen city in the form state (submit then shows only the city error, onSubmit not called)" (errors shown: "This field is required."; onSubmit called: no; same number of errors as expected, different text) | differs in 6/6 runs: missing "Please choose a country", "Please choose a city", "Postal code is required"; shown instead "This field is required." ×3 | none |
| dependent | RHF | pass 6/6 | pass 2/2 | match | none |
| dependent | Formik | pass 6/6 | pass 2/2 | match | none |
| large (50) | forminate | pass 6/6 | – | match | none |
| large (50) | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "Field 1 is required", "Field 2 is required", "Field 3 is required" and 47 more; shown instead "This field is required." ×50 | none |
| large (50) | RHF | pass 6/6 | – | match | none |
| large (50) | Formik | pass 6/6 | – | match | none |
| large (200) | forminate | pass 6/6 | – | match | none |
| large (200) | forminate-npm | not measured (by design) | – | differs in 6/6 runs: missing "Field 1 is required", "Field 2 is required", "Field 3 is required" and 197 more; shown instead "This field is required." ×200 | none |
| large (200) | RHF | pass 6/6 | – | match | none |
| large (200) | Formik | pass 6/6 | – | match | none |

<details>
<summary>Normalisation notes (8)</summary>

- login · forminate: rememberMe: "true" read as true
- signup · forminate: acceptTerms: "true" read as true
- shipping · forminate: address2: absent/undefined read as ""
- conditional · forminate: university: absent/undefined read as ""
- conditional · RHF: university: absent/undefined read as ""
- dependent · forminate: expectValue city="": DOM value matched after 1–4 ms
- dependent · RHF: expectValue city="": DOM value matched after 1–2 ms
- dependent · Formik: expectValue city="": DOM value matched after 1–2 ms

</details>

## Lines of code

Non-blank, non-comment lines of each implementation file (the same counter as the benchmark UI). Both react-forminate variants run the same source. Shared files (`form.css`, `dependent/data.ts`) are not counted for anyone. Fewer lines is not automatically better: react-forminate's forms are mostly a configuration object, the others are JSX plus a schema.

| Form | react-forminate (both builds) | React Hook Form + zod | Formik + Yup |
|---|---:|---:|---:|
| login | 36 | 53 | 47 |
| signup | 70 | 98 | 75 |
| contact | 57 | 72 | 67 |
| shipping | 104 | 126 | 119 |
| profile | 84 | 112 | 111 |
| conditional | 84 | 104 | 106 |
| dependent | 73 | 70 | 70 |
| large | 33 | 48 | 47 |
| **total** | **541** | **683** | **642** |

![Lines of code per form implementation](charts/loc.svg)

## Bundle size

gzip -9 of the same-origin JS and CSS files each cold load (no throttling) requested, read from the build output, minus the files the blank page of the same build requested (React, the harness). "Before ready" counts the files requested before the form was ready; "all" adds what arrived within 500 ms after the first paint (react-forminate preloads its other field types when idle). Sizes are in KB (1024 bytes) and do not depend on the run.

| Form | forminate: before ready (all) | forminate-npm: before ready (all) | RHF: before ready (all) | Formik: before ready (all) |
|---|---:|---:|---:|---:|
| login | 19.7 (19.7) | 18.1 (18.1) | 39.2 (39.2) | 25.7 (25.7) |
| signup | 19.9 (19.9) | 18.2 (18.2) | 39.4 (39.4) | 25.9 (25.9) |
| contact | 19.8 (19.8) | 18.1 (18.1) | 39.3 (39.3) | 25.9 (25.9) |
| shipping | 19.7 (19.7) | 18.0 (18.0) | 39.6 (39.6) | 26.2 (26.2) |
| profile | 21.8 (21.8) | 20.1 (20.1) | 39.6 (39.6) | 26.2 (26.2) |
| conditional | 19.8 (19.8) | 18.1 (18.1) | 39.5 (39.5) | 26.0 (26.0) |
| dependent | 19.9 (19.9) | 18.3 (18.3) | 39.6 (39.6) | 26.2 (26.2) |
| large (50) | 18.9 (18.9) | 17.2 (17.2) | 39.1 (39.1) | 25.7 (25.7) |
| large (200) | 18.9 (18.9) | 17.2 (17.2) | 39.1 (39.1) | 25.7 (25.7) |

**Library-only code**: files a variant requested on any form that no other variant and no blank page requested, minus the form implementations themselves. For RHF this includes zod and the resolver, for Formik Yup.

| Variant | gzip KB | Files | Built from |
|---|---:|---:|---|
| react-forminate (this branch) | 21.2 | 9 | `_FieldComponents-DxrYsMMT-CUMNwdKM.js`, `../dist/index-BOfS72xB.js`, `../dist/index-CXPAPGWK.js`, `_index-CYuFZmL5-lgCGy1EK.js`, `../dist/index-Cu9qIiHD.js`, `../dist/index-DWJ79SR3.js`, … |
| react-forminate 1.1.0-beta.15 (npm) | 19.5 | 9 | `_FieldComponents-Yydvd5n1-B8-q71DM.js`, `node_modules/react-forminate-npm/dist/index-BDeavnq3.js`, `node_modules/react-forminate-npm/dist/index-B_F-3WpV.js`, `node_modules/react-forminate-npm/dist/index-BdFm4rpX.js`, `node_modules/react-forminate-npm/dist/index-BwgH9kdB.js`, `node_modules/react-forminate-npm/dist/index-CPrB8sCJ.js`, … |
| React Hook Form + zod | 38.2 | 1 | `_schemas-DAf-iBk8.js` |
| Formik + Yup | 24.8 | 1 | `_index.esm-Cx86ZQG5.js` |

| Baseline | Size |
|---|---|
| blank page (npm build) | 80.6 KB in 1 file |
| blank page (this branch's build) | 80.6 KB in 1 file |

## Root-cause analysis (react-forminate)



Line references are to this branch's source in `../src` (the build measured as "react-forminate (this branch)").
The npm beta.15 build has the same architecture for everything discussed in sections 1, 2 and 4, and its cold-load and
typing numbers are close to this branch's; section 3 is where this branch is measurably slower. Measured numbers
below come from the run in this report.

### 1. Every change re-renders every field

**Symptom.** Filling `large@50` costs react-forminate 620 ms of React render time
across 294 commits; React Hook Form spends 2.4 ms
(2 commits) and Formik 165 ms
(384 commits). While typing 20 characters into one field of `large@50`, forminate
renders for 42.4 ms, against 25.9 ms for Formik
and 0 ms for RHF. Per commit, forminate's cost grows with the number of fields on the form; RHF's does not render at
all while typing, and Formik's grows much more slowly.

Keystroke latency hides part of this: on `large@50` a keystroke reaches the next frame in
8.2 ms with forminate, 12.5 ms with
Formik and 4.5 ms with RHF (CPU 1×, headless, so no vsync wait). Formik renders less but
validates the whole Yup schema on every change, outside React's render phase; forminate debounces validation, so
its cost per keystroke is almost all render. The render cost is still the part that grows fastest with form size
and the one that makes filling a form expensive.

**Why there are about 20 commits for 20 keystrokes.** That part is normal for a controlled input: each keystroke
calls `setValue` → `setValues` (`src/context/FormProvider.tsx:65-67`, `:177-183`), one state update, one commit.
Formik makes two commits per keystroke (the value, then the validation result), and RHF none, because its inputs
are uncontrolled. Login shows 19 commits for forminate and 38 for Formik, not 20 and 40, because the typing field is
`type="email"`: the browser strips the trailing space from an email input's value, so the space keystroke does not
change the value and React fires no `onChange`. The commit count is not the problem; **what each commit
re-renders** is.

**What each commit re-renders.** Every field component subscribes to whole-form state through React context, and
context has no selectors, so any change to any field wakes every field:

- `FormProvider` keeps `values`, `errors`, `touched` and `blurred` as whole objects in `useState`
  (`src/context/FormProvider.tsx:48-55`) and publishes them through `FormValuesContext`, `FormErrorsContext` and
  `FormMetaContext` (`:331-362`).
- The "actions" context is not stable either. `validateField`, `validateForm`, `getFieldSchema` and
  `shouldShowField` close over `values` (`:210-249`), and `actions` lists them as dependencies (`:252-277`), so
  `FormActionsContext` gets a new value on every keystroke. A component that only needs `setValue` re-renders
  anyway.
- The legacy all-in-one `FormContext` value is an object literal created on every provider render
  (`:336-355`), so every consumer of it re-renders on **every** state change: values, errors, touched or blurred.
- Field hooks read the whole objects: `useFormValue` and `useFormError` read the full context and pick one key
  (`src/hooks/formHooks.ts:29-35`, `:65-68`). `useOptimizedField` additionally calls the legacy `useForm()`
  (`src/hooks/useOptimizedField.ts:24`), and `buildFieldEventHandlers`, called during render, calls the
  `useFieldEvents` hook (`src/helpers/buildFieldEventHandlers.ts:99-100`), which also reads `useForm()`
  (`src/hooks/useFieldEvents.ts:5-18`). The other field types use `useField`, which reads all values and errors
  (`src/hooks/useField.ts:23-24`).
- `DynamicFormField` reads values through `useDynamicField` → `useFieldProcessor`
  (`src/hooks/useFieldProcessor.ts:9`, `:14`), plus actions and meta (`src/hooks/useDynamicField.ts:6-7`,
  `src/components/DynamicFormField/DynamicFormField.tsx:97-98`).

**Why the memoisation does not help.** `DynamicFormField`'s custom `React.memo` comparator
(`DynamicFormField.tsx:221-237`) and `React.memo(InputField)` (`src/components/Fields/InputField/InputField.tsx:29`)
only stop re-renders caused by **props**. These re-renders come from **context**, which bypasses `memo`.
`FieldWrapper` is memoised (`src/components/FieldWrapper/FieldWrapper.tsx:65`) but receives a new `children`
element on every `DynamicFormField` render (`DynamicFormField.tsx:214`), so its shallow compare fails too, and
`FieldComponentWithRef` (`:75-78`) is a plain `forwardRef` with no memo. Per field, one keystroke re-renders
`DynamicFormField`, `FieldWrapper`, `FieldComponentWithRef`, the field component and its styled element: about
five components × N fields per commit.

**Work done per field per render.**

- `useFieldProcessor`'s `useMemo` depends on the whole `values` (`src/hooks/useFieldProcessor.ts:14-17`), so it
  re-runs `FieldProcessor.process` for every field on every keystroke. `process` builds a cache key that
  `JSON.stringify`s the field's whole schema plus its dependency values (`src/utils/fieldProcessorUtils.ts:91-103`,
  `:107-116`). The cache then hits, but the key is rebuilt every time.
- `shouldShowField` runs for every field (`src/hooks/useDynamicField.ts:12`).
- `buildFieldEventHandlers` rebuilds every handler on every render (`useOptimizedField.ts:77-89`), which also
  invalidates the hook's final `useMemo` (`:108-129`).
- `fieldParams` depends on the whole `touched` object (`useOptimizedField.ts:92-105`), so focusing any field
  re-runs `initFieldSetup` (with its DOM-prop whitelist) for every field.

**Focus and blur are commits too.** Focus calls `setTouched` (`buildFieldEventHandlers.ts:102-104`); blur calls
`setBlurred` (`:107-108`) and, through `useOptimizedField`'s blur handler, `setTouched` again and
`validateField` (`useOptimizedField.ts:34-40`). Each is a whole-form state change, so moving from one field to the
next re-renders every field once or twice more. That is why filling `large@50` makes
294 commits for about 140 keystrokes. The 500 ms debounced validation
(`FormProvider.tsx:131-175`) runs on one shared timer for the whole form and adds a commit when it fires.

**Suggested fixes (not implemented).**

1. **Per-field subscriptions.** Move `values`/`errors`/`touched`/`blurred` into a small external store (a `Map` +
   listeners) read through `useSyncExternalStore` with a per-field selector, e.g. `useFieldValue(fieldId)`. A
   keystroke then re-renders one field, not N. This is the change that removes the O(N) cost; the others are
   smaller.
2. **Stable actions.** Have `validateField`, `validateForm`, `getFieldSchema` and `shouldShowField` read the
   latest state from a ref instead of closing over `values`, and drop them from `actions`' dependencies, so
   `FormActionsContext` never changes after mount.
3. **Retire the legacy context internally.** Memoise the `FormContext` value (`FormProvider.tsx:336-355`) and
   stop calling `useForm()` from internal hooks (`useOptimizedField.ts:24`, `useFieldEvents.ts:18`); keep it only
   for consumers who use it.
4. **Narrow dependencies.** Key `useFieldProcessor` on the values of the field's own dependencies (from
   `getFieldDependencies`) instead of all `values`, and cache the schema part of the key by field object identity
   (a `WeakMap`) instead of `JSON.stringify` on every call. Depend on `touched[fieldId]`, not `touched`, in
   `useOptimizedField`. Turn `buildFieldEventHandlers` into a proper hook that memoises its handlers.
5. **Don't make focus a form-wide update.** Keep "has been focused" local to the field (it already is,
   `useOptimizedField.ts:25`); with per-field subscriptions the global `touched`/`blurred` updates stop costing
   O(N) anyway.

### 2. Cold load waits for React's Suspense throttle, sometimes twice

**Symptom.** With no throttling, react-forminate becomes ready 309–602 ms later than the faster of the other
two (per-form medians). On most forms the gap is about 300 ms and barely depends on form size; `conditional` is
ready only at 652 ms, a second 300 ms wave even on a fast CPU. Under CPU 4× more forms pay the
second wave (login 754 ms, signup 465 ms, contact 469 ms, shipping 482 ms, profile 481 ms, conditional 750 ms, dependent 756 ms, large (50) 528 ms, large (200) 633 ms). Which forms do is a race between chunk arrival and the throttle
window, not a function of size: at CPU 4× `conditional` ranged from 461 to
765 ms between runs, one wave in some and two in others.

**Mechanism.**

1. Every field type is a separate lazy chunk: `fieldComponents` maps each type to `lazy(() => import(...))`
   (`src/components/DynamicFormField/DynamicFormField.tsx:26-47`). The chunks are tiny (about 0.2–1.3 KB gzip
   each in this build), so lazy loading saves almost no bytes and costs a request waterfall: the chunk requests
   only start once the form renders.
2. Each field has its own `Suspense` boundary with a skeleton fallback (`DynamicFormField.tsx:177`). On a cold
   load the first commit shows the fallbacks.
3. React 19 does not reveal a Suspense boundary's resolved content sooner than **300 ms after a fallback was
   last shown** (`FALLBACK_THROTTLE_MS`; in `node_modules/react-dom/cjs/react-dom-profiling.profiling.js`:
   `globalMostRecentFallbackTime + 300 - now()` at about line 13552, retry lanes only). In this React build the
   timestamp is refreshed when a boundary's fallback appears **or disappears** (`alwaysThrottleRetries`, about
   line 11660). So the reveal commit itself restarts the window: any boundary whose chunk arrives after that commit,
   or whose chunk imports another chunk, is revealed in a second wave 300 ms later.
4. `FormContent` hides the fields (`opacity: 0`, `src/components/DynamicForm/FormContent.tsx:201-205`) and
   renders no submit button (`:131-138`) until every non-conditional field has signalled it loaded (`:74-89`). So
   the user sees nothing usable until the last wave.

The timeline confirms it: in a cold load of `login`, the first commit shows the fallbacks at 52.8 ms and the
next commit, which has 0.9 ms of render work, is committed at 353.8 ms. Its `startTime` is 67 ms; React held it
back for the throttle.

`FormProvider` does try to preload the field chunks, but in `requestIdleCallback` inside an effect
(`src/context/FormProvider.tsx:110-115`), i.e. after the first render has already suspended. And its
`FIELD_COMPONENT_MAP` covers only some types (`src/utils/fieldTypes.ts:5-14`, several are commented out).

**Suggested fixes (not implemented).**

1. **Import the common field types statically.** Text/email/password/number/tel/url, checkbox, radio, select,
   textarea and date are each under about 1 KB gzip here. Put them in the main chunk and keep `lazy` for heavy, rare
   types (gridview, file, multiSelect). That removes the waterfall, the Suspense fallbacks and the throttle for
   typical forms, for a few KB.
2. **If lazy loading stays, resolve before rendering.** Start all needed imports when the schema is known (at
   `DynamicForm` render, or offer `preloadForm(schema)` that apps can call on route entry). Render the fields
   only once every import has resolved, using the resolved components directly rather than `React.lazy` objects,
   which suspend on first read even when the module is already loaded. Never show a per-field fallback in between.
3. **One boundary, not N.** If a fallback is unavoidable, a single `Suspense` around the whole field list
   produces one reveal, so there is never a second 300 ms wave.
4. With 1–3 the `allFieldsLoaded` opacity gate and the hidden submit button become unnecessary, and so does the
   extra commit for every `LoadSignal`.

### 3. This branch mounts large forms more slowly than beta.15

**Symptom.** Warm re-mount of `large@200` takes 33.1 ms on this branch and
22.9 ms on beta.15 (15.4 vs
11.9 ms at 50 fields). The cold load at CPU 4× shows the same:
633 vs 579 ms. React's render work up to ready is
the same in both builds (141 vs 138 ms in
3 commits each), so the extra time is not in the render phase.

**Likely cause (consistent with these numbers; not isolated by an experiment).** Since beta.15 a field reports
that it has loaded from a `LoadSignal` child's `useEffect` (`src/components/DynamicFormField/DynamicFormField.tsx:84-89`,
rendered at `:216`, commit `fb8b294`) instead of from its ref callback. A ref callback runs inside the commit; a
passive effect usually runs after the browser has laid out and painted the still invisible (opacity 0) form. The
`allFieldsLoaded` flag (`src/components/DynamicForm/FormContent.tsx:76-89`) then flips a task later, and the form
is laid out and painted again. That extra pass grows with the DOM and with CPU throttling, as the gap does.

**Suggested fix (not implemented).** Run `LoadSignal`'s callback in `useLayoutEffect`: it still fires only once the
lazy field has mounted (which is what `fb8b294` fixed), but inside the same commit, as the ref callback did. Better,
remove the gate altogether (section 2, fix 4).

### 4. Smaller observations

- `useField` subscribes to the observer and logs `console.log("[id] Observer triggered!")` on every dependency
  notification (`src/hooks/useField.ts:43-49`). It is shipped code; remove it.
- `FormContent` reads all values and errors (`FormContent.tsx:32-34`), so it also re-renders on every keystroke.
  It is one component, so the cost is small.


## Pros and cons

### react-forminate

**Pros**
- **Least code:** 541 lines in total against 642 (Formik) and 683 (RHF), and the shortest in 7 of 8 forms. Forms are a data schema, not JSX.
- **Smallest download:** about 19–22 KB gzip per form above the shared React baseline, with no separate validation library, against about 26 KB (Formik + Yup) and about 39 KB (RHF + zod).
- **Built in:**
  - labels, error rendering with `role="alert"`, ARIA attributes;
  - conditional `visibility`;
  - computed props;
  - API-driven options;
  - grid layout;
  - skeletons.

  RHF and Formik leave all of these to you.
- **Typing on very large forms** is faster than Formik: 35 ms against 59 ms per keystroke at 200 fields with 4× CPU.

**Cons**
- **Slowest to appear:** about +300 ms, sometimes +600 ms, before the form is usable. This is caused by lazy field chunks, React's Suspense reveal throttle, and the "hide until everything loaded" gate.
- **Most rendering work:** every change re-renders every field. Filling a form costs 2–4× Formik's render time and far more than RHF's. It also uses the most memory.
- **Gaps found while building the forms:**
  - The dependent-select reset needs a provider wrapper and a sync component. Without it, the select shows "Berlin" but submits "Osaka".
  - Computed `options` aren't typed.
  - A single checkbox submits the string `"true"`.
  - Radio and checkbox options have no `name` attribute; radios share duplicate ids and are announced by the group label instead of their own label.
  - The default `url` rule accepts relative input.
  - Every form needs an `if (isValid)` wrapper in `onSubmit`.
- **Maturity:**
  - It is still in beta: npm `latest` is 1.1.0-beta.15, last published 2025-08-26 (about 15 months ago), about 127 downloads a week, one maintainer.
  - The published beta.15 ignores `requiredMessage`; this is fixed on this branch but not released.

### React Hook Form + zod

**Pros**
- **Fastest at runtime almost everywhere:**
  - 0 React commits while typing;
  - about 3 ms per keystroke on normal forms;
  - 2–5 ms of render to fill a 50- or 200-field form;
  - the best scaling to 200 fields.
- **Mature and active:** about 70 M downloads a week, version 7.93.0 released 2026-12-05, v8 in beta. Excellent TypeScript inference from the zod schema.
- **Close to native HTML:** uncontrolled inputs with `register`, so it works with any markup or design system.

**Cons**
- **Biggest download:** about 39 KB gzip. RHF, the resolver and zod 4 ship as one chunk, so the split wasn't measured; zod is probably a large share. RHF's built-in rules, or a smaller validator, would cut it.
- **Most code:** the longest in 6 of 8 forms, because every field's label, input and error are written by hand.
- **More patterns to learn for some cases:**
  - Conditional fields need `shouldUnregister` plus `.optional()`.
  - Cross-field re-validation needs `deps`.
  - zod checks must be ordered carefully, because only the first error is shown.

### Formik + Yup

**Pros**
- **Fastest first load:** 3–10 ms ahead of RHF with no throttling, 4–33 ms ahead at 4× CPU, and 60–100 ms ahead on the slow network, thanks to a smaller bundle. Also the fastest re-mount and **the least memory**.
- A simple mental model: `<Formik>`, `<Field>`, `<ErrorMessage>`, and the whole state in one place.
- Mid-sized download: about 26 KB gzip with Yup.

**Cons**
- **Re-renders the whole form twice per keystroke** (40 commits for 20 keys) and validates the whole schema on every change. On the 200-field form that is 59 ms per keystroke at 4× CPU, the slowest typing of the three and well over a 16 ms frame.
- **Maintenance:**
  - The last release, 2.4.9, came on 2025-11-10, after an 18-month gap.
  - v3 has been stalled since 2020.
  - npm lists a single maintainer.
- Small papercuts: `<ErrorMessage>` can't take `role` without a wrapper component, and hidden fields keep their values.

## Recommendations

**For react-forminate, in order of payoff:**
1. **Fix the first-load delay.**
   - Import the common field types statically, or preload every field chunk a schema needs before the first render.
   - Use a single Suspense boundary.
   - Render the form, or its skeleton, immediately instead of hiding it until every chunk has arrived.

   This should remove most of the +300–600 ms and bring cold load close to RHF and Formik.
2. **Stop re-rendering every field on every change.** Move values into a store that fields subscribe to individually (`useSyncExternalStore` with per-field selectors) and keep the actions object stable. This is the change that would make large forms competitive.
3. **Before releasing this branch,** fix the large-form mount regression. Try `useLayoutEffect` in `LoadSignal`, then re-run `npm run bench -- --forms large`.
4. Remove the `console.log` in `useField`, and fix the gaps listed in the cons: dependent reset, typed computed options, boolean checkbox values, option-group accessibility.
5. **Change the marketing.**
   - Claim "less code" and "small bundle", which these numbers support, but at the measured size. The blog says about 43% less code (83 against 146/149 lines). Here it is 16–21% less overall, and only 7% less than Formik on the sign-up form. Line counts also depend on formatting.
   - Drop "Performance ✅" from the blog until items 1 and 2 ship. Then re-run this benchmark and publish the results.
6. Keep this benchmark as a release check. `npm run build && npm run bench -- --quick` takes a few minutes and would have caught the regression in item 3.

**Choosing a library today:**
- **Performance matters, the forms are large, or the project is long-lived:** React Hook Form. It is fastest at runtime and the most mature; its costs are more code and a bigger bundle with zod.
- **Schema-driven forms where less code matters:** react-forminate is reasonable for small-to-medium forms in admin panels, internal tools and prototypes, if a ≈0.3–0.6 s initial delay is acceptable and a beta is acceptable.
- **Formik:** only for existing codebases. It performs well on small forms, but its large-form typing cost and its maintenance status make it a weak choice for new projects.

## Methodology and limitations

**Procedure.** 2654 page loads in 91 minutes of measuring over 2 sessions (session 1: 57.6 min, `node scripts/bench.mjs`; load average 0.76 → 0.81; stopped on purpose after its last complete scenario, the rest was measured in the next session; session 2: 33.6 min, `node scripts/bench.mjs --resume results/2026-12-14T10-18-30-337Z.json --keep cold:none,cold:cpu4,cold:cpu4-net,warm,typing:cpu1 --scenarios typing,submit,fill,memory,checks --typing-cpu 4 --runs 5 --skip-variants fill=forminate-npm,memory=forminate-npm`; load average 0.41 → 0.97). Every measurement opens a fresh browser context (cold cache, no shared state) on a production build served by `vite preview` on 127.0.0.1: `dist/` for this branch, `dist-npm/` for the npm build, the same React in both. Variants are interleaved round by round in a seeded random order, so drift in machine state (temperature, background load) spreads over all variants instead of landing on one. React render time comes from `<Profiler>` with `react-dom/profiling` for every variant; main-thread time from CDP `Performance.getMetrics`; readiness from a `MutationObserver` that waits until every control of the spec is visible and the submit button exists. The README in the benchmark folder defines every metric.

**Statistics.** Per variant, form and metric: median, p25, p75 (R type 7), p95, min, max, mean, sd and CV over the measured runs. Meaningful = medians differ by more than 10 % and the IQRs do not overlap; fewer than 5 runs on either side gives no verdict. The report applies the rule to all 6 pairs of variants (the runner's console summary covers four). With 5–10 runs, quartiles are coarse: a "meaningful" verdict is strong evidence of a real difference on this machine; "comparable" means no difference was demonstrated, not that there is none.

**Noisy results.** 79 of 396 charted medians have a coefficient of variation above 20 % (marked †). Treat them as rough. The CV uses the mean and standard deviation, so a single outlier run inflates it: a high CV next to a tight IQR means a stable median with an occasional outlier, while a wide IQR means the whole distribution is spread. Most of these are metrics of a few milliseconds (warm re-mounts, keystrokes at CPU 1×, empty submit), where scheduling jitter of 1–3 ms is a large fraction.

<details>
<summary>Charted results with CV above 20 % (79)</summary>

| Scenario | Form | Variant | Metric | Median [p25–p75] | CV | n |
|---|---|---|---|---:|---:|---:|
| fill | contact | RHF | `fillRenderMs` | 0.30 [0.30–0.30] | 56 % | 5 |
| warm | signup | RHF | `mountReadyMs` | 5.2 [1.9–5.3] | 48 % | 10 |
| submit | login | forminate-npm | `clickToErrorsMs` | 7.2 [5.5–8.0] | 42 % | 5 |
| warm | dependent | RHF | `mountReadyMs` | 5.3 [2.5–5.5] | 42 % | 10 |
| warm | conditional | RHF | `mountReadyMs` | 5.3 [3.0–5.5] | 41 % | 10 |
| fill | contact | Formik | `clickToSubmitMs` | 5.6 [3.0–6.5] | 40 % | 5 |
| warm | contact | RHF | `mountReadyMs` | 5.3 [2.6–5.7] | 40 % | 10 |
| submit | contact | forminate | `clickToErrorsMs` | 6.4 [5.6–6.8] | 40 % | 5 |
| warm | signup | Formik | `mountReadyMs` | 3.9 [1.9–4.0] | 38 % | 10 |
| warm | shipping | RHF | `mountReadyMs` | 4.3 [3.0–6.0] | 37 % | 10 |
| submit | conditional | forminate | `clickToErrorsMs` | 7.5 [6.3–7.8] | 36 % | 5 |
| fill | contact | RHF | `clickToSubmitMs` | 4.6 [2.8–5.5] | 36 % | 5 |
| typing:cpu1 | conditional | forminate | `keyLatencyMedianMs` | 3.5 [3.0–4.1] | 36 % | 10 |
| typing:cpu1 | login | Formik | `keyLatencyMedianMs` | 5.9 [3.0–6.4] | 35 % | 10 |
| typing:cpu1 | contact | forminate | `keyLatencyMedianMs` | 6.5 [3.7–6.7] | 35 % | 10 |
| submit | dependent | RHF | `clickToErrorsMs` | 7.4 [6.8–7.9] | 35 % | 5 |
| typing:cpu1 | contact | forminate-npm | `keyLatencyMedianMs` | 6.3 [3.6–6.5] | 35 % | 10 |
| warm | shipping | forminate-npm | `mountReadyMs` | 7.3 [4.7–7.7] | 34 % | 10 |
| typing:cpu1 | profile | forminate-npm | `keyLatencyMedianMs` | 5.0 [4.2–7.8] | 34 % | 10 |
| typing:cpu1 | large (50) | forminate | `keyLatencyMedianMs` | 8.2 [5.3–10.2] | 34 % | 10 |
| typing:cpu1 | signup | forminate | `keyLatencyMedianMs` | 5.9 [3.6–6.1] | 34 % | 10 |
| fill | signup | Formik | `clickToSubmitMs` | 5.9 [4.0–6.5] | 33 % | 5 |
| fill | signup | forminate | `clickToSubmitMs` | 6.8 [4.4–8.3] | 33 % | 5 |
| warm | login | Formik | `mountReadyMs` | 3.5 [3.0–3.8] | 33 % | 10 |
| typing:cpu1 | profile | Formik | `keyLatencyMedianMs` | 7.5 [4.8–7.7] | 32 % | 10 |
| warm | profile | RHF | `mountReadyMs` | 6.3 [4.5–6.4] | 32 % | 10 |
| submit | profile | Formik | `clickToErrorsMs` | 11.4 [7.8–12.3] | 32 % | 5 |
| warm | conditional | Formik | `mountReadyMs` | 4.0 [3.5–4.1] | 31 % | 10 |
| submit | dependent | forminate-npm | `clickToErrorsMs` | 6.0 [5.9–8.8] | 31 % | 5 |
| warm | dependent | Formik | `mountReadyMs` | 4.4 [2.8–4.5] | 31 % | 10 |
| typing:cpu1 | profile | RHF | `keyLatencyMedianMs` | 3.2 [2.0–3.3] | 30 % | 10 |
| submit | conditional | forminate-npm | `clickToErrorsMs` | 5.0 [4.8–5.4] | 30 % | 5 |
| submit | contact | forminate-npm | `clickToErrorsMs` | 7.1 [6.6–7.2] | 30 % | 5 |
| typing:cpu1 | profile | forminate | `keyLatencyMedianMs` | 7.8 [5.6–8.0] | 29 % | 10 |
| typing:cpu1 | shipping | Formik | `keyLatencyMedianMs` | 8.0 [7.0–8.1] | 29 % | 10 |
| submit | signup | forminate | `clickToErrorsMs` | 7.9 [7.8–9.1] | 29 % | 5 |
| submit | large (50) | forminate-npm | `clickToErrorsMs` | 14.0 [13.8–20.8] | 29 % | 5 |
| typing:cpu1 | signup | RHF | `keyLatencyMedianMs` | 2.9 [1.9–3.0] | 29 % | 10 |
| fill | contact | Formik | `fillRenderMs` | 29.3 [28.8–29.7] | 29 % | 5 |
| warm | contact | forminate-npm | `mountReadyMs` | 6.7 [6.3–6.8] | 28 % | 10 |
| warm | signup | forminate | `mountReadyMs` | 7.3 [6.7–9.1] | 28 % | 10 |
| typing:cpu1 | dependent | forminate-npm | `keyLatencyMedianMs` | 6.0 [5.9–6.2] | 28 % | 10 |
| typing:cpu1 | signup | Formik | `keyLatencyMedianMs` | 6.9 [6.6–7.0] | 27 % | 10 |
| fill | large (200) | RHF | `clickToSubmitMs` | 9.5 [8.2–9.7] | 26 % | 5 |
| warm | contact | forminate | `mountReadyMs` | 7.3 [6.8–7.7] | 25 % | 10 |
| typing:cpu1 | conditional | forminate-npm | `keyLatencyMedianMs` | 3.6 [3.2–4.4] | 25 % | 10 |
| typing:cpu1 | shipping | forminate-npm | `keyLatencyMedianMs` | 6.5 [5.6–6.8] | 25 % | 10 |
| typing:cpu1 | conditional | Formik | `keyLatencyMedianMs` | 5.0 [4.5–6.2] | 25 % | 10 |
| typing:cpu1 | large (50) | forminate-npm | `keyLatencyMedianMs` | 9.7 [8.8–10.2] | 25 % | 10 |
| warm | contact | Formik | `mountReadyMs` | 4.3 [3.9–4.6] | 24 % | 10 |
| submit | dependent | forminate | `clickToErrorsMs` | 7.5 [6.5–9.2] | 24 % | 5 |
| warm | dependent | forminate | `mountReadyMs` | 6.8 [4.8–7.4] | 24 % | 10 |
| submit | login | forminate | `clickToErrorsMs` | 7.4 [5.8–9.1] | 24 % | 5 |
| warm | conditional | forminate-npm | `mountReadyMs` | 6.3 [5.9–6.6] | 24 % | 10 |
| warm | shipping | Formik | `mountReadyMs` | 4.8 [4.5–5.0] | 24 % | 10 |
| warm | conditional | forminate | `mountReadyMs` | 7.0 [6.5–7.2] | 24 % | 10 |
| fill | login | RHF | `fillRenderMs` | 0.30 [0.30–0.30] | 24 % | 5 |
| warm | login | forminate-npm | `mountReadyMs` | 6.1 [5.3–6.2] | 24 % | 10 |
| submit | dependent | Formik | `clickToErrorsMs` | 9.7 [7.1–10.0] | 24 % | 5 |
| typing:cpu1 | dependent | Formik | `keyLatencyMedianMs` | 6.7 [5.0–6.9] | 23 % | 10 |
| submit | signup | forminate-npm | `clickToErrorsMs` | 5.9 [5.8–6.5] | 23 % | 5 |
| fill | dependent | RHF | `fillRenderMs` | 1.0 [1.0–1.1] | 23 % | 5 |
| submit | profile | forminate | `clickToErrorsMs` | 7.9 [6.7–8.3] | 23 % | 5 |
| cold:cpu4 | conditional | forminate-npm | `readyMs` | 747 [470–749] | 23 % | 10 |
| typing:cpu1 | login | RHF | `keyLatencyMedianMs` | 3.0 [3.0–3.0] | 23 % | 10 |
| typing:cpu1 | large (200) | forminate | `keyLatencyMedianMs` | 16.0 [11.9–16.9] | 22 % | 10 |
| fill | dependent | forminate | `clickToSubmitMs` | 7.8 [7.4–8.4] | 22 % | 5 |
| submit | shipping | Formik | `clickToErrorsMs` | 9.1 [9.0–11.0] | 22 % | 5 |
| warm | profile | forminate-npm | `mountReadyMs` | 7.3 [6.8–7.6] | 22 % | 10 |
| submit | shipping | RHF | `clickToErrorsMs` | 7.7 [7.2–8.0] | 22 % | 5 |
| warm | login | forminate | `mountReadyMs` | 7.0 [6.7–7.3] | 21 % | 10 |
| submit | shipping | forminate | `clickToErrorsMs` | 9.1 [8.7–9.9] | 21 % | 5 |
| typing:cpu1 | dependent | forminate | `keyLatencyMedianMs` | 6.3 [6.3–6.3] | 21 % | 10 |
| typing:cpu1 | signup | forminate-npm | `keyLatencyMedianMs` | 5.9 [5.8–6.0] | 21 % | 10 |
| typing:cpu1 | dependent | RHF | `keyLatencyMedianMs` | 3.0 [3.0–3.1] | 21 % | 10 |
| fill | profile | RHF | `fillRenderMs` | 0.60 [0.50–0.60] | 20 % | 5 |
| warm | profile | Formik | `mountReadyMs` | 5.7 [5.4–5.9] | 20 % | 10 |
| warm | shipping | forminate | `mountReadyMs` | 8.9 [8.8–11.5] | 20 % | 10 |
| typing:cpu1 | login | forminate-npm | `keyLatencyMedianMs` | 5.5 [5.5–5.5] | 20 % | 10 |

</details>

**Samples that were not ok.** None: every measurement in every cell completed.

**Limitations.**

- **One machine, headless Chrome.** Absolute numbers do not transfer to other hardware; ratios travel better, not perfectly. CPU throttling is Chrome's emulation of a slower main thread, not a slow phone.
- **CPU frequency was not pinned** (governor `powersave`; changing it needs root). Turbo and thermal state move absolute numbers; interleaving spreads that over all variants, and the IQRs show it.
- **No vsync wait in headless Chrome.** A frame is produced right after the input task, so keystroke latency here is processing latency. On a real display every library pays an extra 0–16.7 ms (60 Hz) per keystroke, and differences of a few milliseconds can disappear into, or be rounded up to, one frame.
- **Network emulation** is DevTools request-level throttling over HTTP/1.1 from `vite preview`; no TCP/TLS handshakes or slow start. A CDN with HTTP/2 and Brotli would shorten request waterfalls for every variant, react-forminate's per-field-type chunks most.
- **React's Suspense reveal throttle** (300 ms after a fallback is shown, restarted when one is hidden) dominates react-forminate's cold load on a fast machine and makes its cold numbers move in ~300 ms steps; see the root-cause analysis. It is real for users.
- **Default validation timing differs by design** and was not tuned: RHF validates on submit and then on change, Formik on every change and blur, react-forminate on blur with a 500 ms debounce. Typing, empty submit and fill exercise different code paths per library; that is the default experience, which is what was measured.
- **The forms were written for this benchmark**, one implementation per library, following each library's documentation; another author could write faster or slower ones. The source is shown in the benchmark UI.
- **Profiler render time excludes** DOM mutation, layout, paint and work outside React (Formik's Yup promises, react-forminate's debounced validation); the CDP task times cover that.
- **A DevTools client is attached**, which makes `console.*` calls more expensive than for a real user; react-forminate's `useField` logs on every dependency notification and is not suppressed. Calls inside measured windows are counted (`consoleLogs`, `fillConsoleLogs` in the full table).
- **The profiling build of react-dom** is used for every variant (needed for `<Profiler>` timings in production); it is slower than the normal production build, and its overhead grows with the number of component renders, so it inflates the gaps for variants that render more (react-forminate and Formik) somewhat more than for React Hook Form (almost no renders). It cannot reverse the direction of the results, but treat the size of the render-heavy gaps as an upper bound.
- **Styling is not equalised.** Each variant loads its own stylesheet, as a real app would: react-forminate its default `react-forminate.css` (10.4 KB raw), React Hook Form and Formik a shared 0.76 KB `form.css`. The extra CSS probably costs react-forminate some style and layout work in every timing (not measured separately).
- **Memory** is the V8 heap after forced GC and includes loaded code; differences of tens of KB are noise.
- **Five runs is a small sample.** Where a cell has 5 or fewer measured runs (`cold:cpu4-net`, `typing:cpu4`, `submit`, `fill`, `memory`), p25 and p75 are the 2nd and 4th values, so one outlier moves a quartile and the IQR test is coarser: it misses smaller real differences, and a "meaningful" verdict rests on very few points. The rule is unchanged (medians more than 10 % apart and IQRs not overlapping); read "comparable" in these cells as "not shown to differ".

## How to reproduce

From the `benchmark/` folder, at git `5635331`:

```sh
npm ci --prefix ..        # the library itself; its dist/ is the "this branch" variant
npm ci
npm run build             # library dist, typecheck, dist/ and dist-npm/
node scripts/bench.mjs   # session 1, 58 min here
node scripts/bench.mjs --resume results/2026-12-14T10-18-30-337Z.json --keep cold:none,cold:cpu4,cold:cpu4-net,warm,typing:cpu1 --scenarios typing,submit,fill,memory,checks --typing-cpu 4 --runs 5 --skip-variants fill=forminate-npm,memory=forminate-npm   # session 2, 34 min here
npm run report            # this report, from results/latest.json
```

Each session writes `results/<timestamp>.json` and `results/latest.json`. With `--resume <file> --keep <scenarios>`, a session reuses the listed scenarios' samples from an earlier file of the same builds (it refuses if the builds differ) and writes one results file covering all sessions; that is how this report's `results/latest.json` was produced. Only `latest.json` is committed. Passing a session's `--seed` repeats its variant order; `--quick` is a 2-run smoke test that never claims a winner; `--help` lists the other options (forms, variants, scenarios, profiles, run counts). Close other programs and keep the machine on AC power while it runs. `report/narrative.md` holds the hand-written sections; `report/root-cause.md` the analysis (its numbers are filled in from the results).
