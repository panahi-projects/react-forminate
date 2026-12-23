# react-forminate vs React Hook Form vs Formik

Eight forms (see [SPEC.md](SPEC.md)), each written once with **react-forminate**, once with **React Hook Form**
(RHF, zod resolver) and once with **Formik** (Yup), plus:

- a side-by-side UI to look at the forms, their source and their line counts;
- an in-page measurement harness (`#/run/...`);
- an automated runner (`scripts/bench.mjs`, Node + playwright-core + Chrome) that measures them.

Two builds of the same app are made, differing only in which react-forminate they bundle:

| build | folder | react-forminate | served by the runner on |
|---|---|---|---|
| default (`vite build`) | `dist/` | `../dist`, i.e. this repo's current build (the next release) | 5310 |
| `--mode npm` | `dist-npm/` | the published `1.1.0-beta.15` from npm | 5311 |

## Running the UI

```sh
npm install
npm run dev                 # http://localhost:5300  (development React, profiling dev build)
# or the production builds:
npm run build               # also rebuilds the library's ../dist first
npm run preview             # http://localhost:5310  (local react-forminate)
npm run preview:npm         # http://localhost:5311  (react-forminate 1.1.0-beta.15)
```

- `#/`: every form, its field count and the LOC of each implementation.
- `#/form/<formId>?lib=<lib>`: one library at a time (tabs): the live form, its LOC, the last submitted values and
  its source. The three implementations use the same field ids, so rendering them together would give the page
  duplicate ids and mis-wired labels; that is why it is tabs and not columns. `large` takes `&n=50|200`.
- The header shows which react-forminate build is running (`import.meta.env.FORMINATE_BUILD`).
- Implementations are discovered from `src/forms/<formId>/{forminate,rhf,formik}.tsx`; a missing file shows as
  "not implemented".

**LOC** = non-blank, non-comment lines of the implementation file (`src/harness/shared.mjs#countLoc`; a line that
only holds a JSX comment counts as a comment). Shared data (`dependent/data.ts`), `bench-types.ts` and `form.css`
are not counted. The same counter is used for all three.

## The measurement page

`#/run/<formId>/<lib>` (`?n=<count>` for `large`) and `#/run/blank`.

- Only the harness and that one implementation are loaded. The UI is a separate lazy chunk and is never requested.
- The implementation is lazy-imported. For react-forminate the harness also loads `react-forminate/style.css`
  (a consumer imports it once at app level). The RHF and Formik files import `../form.css` themselves, so that
  stylesheet arrives with their chunk and counts as theirs. The form renders once the module **and** the CSS are in,
  as it would with the CSS linked in `<head>`.
- `#/run/blank` renders an empty `<div>` through the same harness: it is the baseline every "above blank" number
  subtracts (app boot, React, harness).
- Everything the runner reads is on `window.__bench` (`src/harness/run.tsx`).

### `react-dom/profiling`

In a production build `<React.Profiler onRender>` is only called with the profiling build of react-dom.
`vite.config.ts` aliases `react-dom/client` to `react-dom/profiling` (same client API) for both builds, in dev and
prod. **Every variant, including the blank baseline, runs on the profiling build.** It is a little slower than the
production build (it times every component render), so absolute numbers are slightly pessimistic for all three
libraries; comparisons between them are unaffected in direction but not guaranteed identical in size.

### Readiness ("ready for the user")

`readyAt` is `performance.now()` (milliseconds since navigation start) inside the `MutationObserver` callback
(childList + subtree + attributes on the form's container) in which **all** of these first hold:

1. at least the expected number of controls (`input` except hidden/submit/button/reset/image, `select`,
   `textarea`) are in the DOM. Expected counts come from SPEC.md (`src/harness/spec.json`): radios and checkbox-group
   options count one each, conditional fields start hidden (login 3, signup 5, contact 4, shipping 10, profile 14,
   conditional 6, dependent 3, large N);
2. the submit button exists, has a non-zero box and is visible (`checkVisibility` with opacity and visibility:
   no ancestor at `opacity: 0` or `visibility: hidden`, not `display: none`);
3. the first and last control's parents are visible by the same test (the parent, so a library that hides native
   radios behind a custom box would still count).

This matters for react-forminate: beta.15 lazy-loads one chunk per field type behind `Suspense`, keeps the fields at
`opacity: 0` and renders no submit button until every field has loaded. "Mounted" is not "ready" there. The local
build renders its bundled field types in the first commit, but still holds the submit button back while a field
type it loads on demand (`group`, `container`, `gridview`, …) is being imported.

A `MutationObserver` callback is a microtask right after the DOM change, so `readyAt` is taken in the task that
committed, before the browser paints. `firstPaintAfterReadyAt` is then `requestAnimationFrame` → `MessageChannel`
task: the frame that shows the form has been produced (the GPU/compositor part of presentation is not seen).

## The runner

```sh
npm run build                                   # dist/ and dist-npm/ (the runner builds nothing)
node scripts/bench.mjs                          # everything: 10 runs + 1 warm-up per cell (hours)
node scripts/bench.mjs --quick                  # 2 runs: a smoke test, no verdicts
node scripts/bench.mjs --forms login,large --variants forminate,rhf --scenarios cold,typing --runs 5
node scripts/bench.mjs --help
```

- Starts `vite preview` for `dist/` on 5310 and `dist-npm/` on 5311 (only if `forminate-npm` is selected), and
  stops them at the end. `vite preview` gzips responses on the fly.
- Refuses to run if `dist*/` is older than `src/` or the library's `../dist` (`--allow-stale` overrides; recorded).
- Chrome: `/usr/bin/google-chrome` (`--chrome` or `CHROME_PATH`), headless, launched once. **Every measurement runs
  in a fresh browser context** (new renderer process, empty cache, `Network.setCacheDisabled`), viewport 1280×900,
  locale en-US, timezone UTC.
- Variants: `forminate` (local dist), `forminate-npm` (beta.15, react-forminate routes only), `rhf`, `formik`.
- Cells: the 8 forms; `large` twice, at n = 50 and n = 200 (`--large`).
- **Preflight**: one plain load of every variant × cell. One that never becomes ready (or errors) is recorded with
  the in-page diagnosis and skipped everywhere else, instead of burning a timeout in every scenario.
- **Order**: scenario → cell → round; within a round the variants run in a random order (seeded, `--seed`; the seed
  is in the results) so thermal and background drift spreads over all of them. Round 0 is a discarded warm-up
  (`--warmup`). Default 10 measured rounds (`--runs`, `--quick` = 2), except 5 for `cold:cpu4-net` and for `fill` on
  `large@200` (`--runs-for`, capped at `--runs`).
- **Timeouts**: every measurement has one (cold load 20 / 40 / 90 s per profile, typing 60 s, empty submit 30 s,
  fill 180 s, memory 30 s, plus a hard stop 5 s later). A timeout is recorded as `timeout` with the reason and the
  page's own diagnosis (controls found, submit present/visible, visible errors, page errors), and the run continues.
  Two consecutive timeouts of the same variant/cell/scenario skip its remaining rounds (recorded as `skipped`).
- Output: `results/<timestamp>.json` and `results/latest.json` (raw samples, summary, comparisons, bundle,
  functional findings, environment), plus a console summary. `config.runsByScenario` records the measured runs
  per scenario and cell.
- `--skip-variants fill=forminate-npm,memory=forminate-npm` leaves a variant out of a scenario (recorded in
  `config.skipVariants`; the report shows it as "not measured", not as a failure).
- **Sessions**: Ctrl+C finishes the current measurement and writes partial results. `--resume <file> --keep
  cold:none,warm,…` then reuses the samples of those (complete) scenarios from that file and measures only the
  scenarios you select, into one results file (`meta.sessions` lists each session's command, time and load). It
  refuses if the builds' hashes differ or a kept scenario is incomplete. All variants of a scenario are always
  measured in the same session, so comparisons never cross sessions.

## The report

```sh
npm run report                                  # from results/latest.json
node scripts/report.mjs --in results/<timestamp>.json
node scripts/report.mjs --before none            # without the "What changed" section
```

Writes `report/benchmark-report.md` (charts in `report/charts/*.svg`) and `report/benchmark-report.html` (one
self-contained file: inline CSS and SVG, no external requests, follows the system's light/dark setting). No browser,
no network: it only reads the results file and the two hand-written inputs:

- `report/narrative.md`: the **Verdict**, **Pros and cons** and **Recommendations** sections, copied in as written
  (a section that is still empty shows as "not written yet").
- `report/root-cause.md`: the code-level analysis of react-forminate's costs. Its `{{scenario|cell|variant|metric}}`
  tokens are replaced with that median from the results, so its numbers always match the run the report shows.

It also reads `results/2026-12-14-before-perf.json` (or the file given with `--before`), the run of the 14 December
2026 report, before the perf work, and adds a "What changed" section: this branch against the npm build in the same
session, and this branch against itself in that earlier run, with the drift of the builds that did not change
(npm build, RHF, Formik) between the two runs and the blank page of both.

The "Totals" charts divide each variant's median on each form by the best variant's median on that form and take
the geometric mean (1.0 = best everywhere), and count wins / comparable / losses with the rule below over all six
pairs of variants. Results with a coefficient of variation above 20 % are marked † and listed.

## Scenarios and metrics

All times are milliseconds. "Commits" and "render ms" come from `<React.Profiler>` around the form:
`actualDuration` summed over commits. That is **render-phase time of the form's React subtree only**: it excludes DOM
mutation, layout, paint, event-handler code outside render, and work done outside React (e.g. Formik running Yup in
a promise, react-forminate's debounced validation). The CDP numbers (`taskMs`, `scriptMs`) cover that gap.

### 1. Cold load (`cold:none`, `cold:cpu4`, `cold:cpu4-net`)

Fresh context, cache disabled, navigate to the run route.

| metric | definition |
|---|---|
| `readyMs` | `readyAt`: navigation start → ready for the user (see above) |
| `readyAboveBlankMs` | `readyMs` − median `readyMs` of `#/run/blank` in the same build and profile |
| `paintMs` | navigation start → `firstPaintAfterReadyAt` |
| `moduleLoadedMs` | navigation start → implementation chunk and CSS loaded |
| `mountToReadyMs` | first `root.render` → ready |
| `commitsToReady`, `renderMsToReady` | Profiler commits (and summed `actualDuration`) up to `readyAt` |
| `fcpMs` | first-contentful-paint entry, for reference |

Profiles: no throttling; CPU 4× (`Emulation.setCPUThrottlingRate`); CPU 4× + network 150 ms latency, 1.6 Mbps
down, 750 kbps up (`Network.emulateNetworkConditions`, Lighthouse's mobile numbers). Throttling is set before
navigation. The network profile matters because react-forminate beta.15 requests a chunk per field type after it
starts rendering (the local build only for the types it loads on demand): those are extra round-trips on a real
network.

### 2. Warm mount (`warm`)

After a normal load, in the same page: `__bench.unmount()`, then 10 × (`mount()` → wait 100 ms → `unmount()` →
wait 50 ms). `mount()` creates a new root, renders, and resolves with mount → ready (and → next paint).

| metric | definition |
|---|---|
| `firstMountReadyMs` | the first of the 10 re-mounts (module and lazy chunks already loaded) |
| `mountReadyMs` / `mountPaintMs` | median of re-mounts 2–10 within the run |
| `unmountMs` | median synchronous `root.unmount()` time |
| `mountReadyPooledMs` (summary only) | all re-mounts 2–10 of all runs |

### 3. Typing (`typing:cpu1`, `typing:cpu4`)

Load, wait 300 ms, set the CPU rate, click the field, wait 600 ms (longer than react-forminate's 500 ms debounce),
then type `"Lovelace Analytical1"` (20 characters) with Playwright's real key events, 50 ms between keys, then
settle 1000 ms. Field: the form's first text field (`large`: field 25 of 50, field 100 of 200).

Per keystroke, on `document` in the capture phase: `t0` = the `keydown` event's `timeStamp` (when the browser
created the event, so input delay is included); a `requestAnimationFrame` is requested from that listener, and in the
rAF callback a `MessageChannel` task records `t1`. If the keystroke's `input` event has not been processed yet when
the frame comes, the harness waits one more frame (counted in `deferredFrames`; normally 0), so `t1` is the end of
the first frame that can show the character.

| metric | definition |
|---|---|
| `keyLatencyMedianMs`, `keyLatencyP95Ms` | median / p95 over the run's 20 keystrokes of `t1 − t0` |
| `keyLatencyPooledMs` (summary only) | all keystrokes of all runs (not independent samples; distribution shape only) |
| `keyInputTaskMedianMs` | `input` listener posts a `MessageChannel` task; median of (that task's time − `t0`). Input delay + the synchronous work of the keystroke, **without** waiting for a frame |
| `commits`, `renderMs` | Profiler commits / summed `actualDuration` from the first key to the end of the settle |
| `eventTimingMaxMs` | max `duration` of Event Timing entries (`PerformanceObserver({type:'event', durationThreshold:16, buffered:true})`) in the window, 0 if none ≥ 16 ms |
| `eventTimingOver16` | number of such entries |
| `taskMs`, `scriptMs`, `layoutMs` | deltas of CDP `Performance.getMetrics` `TaskDuration`, `ScriptDuration`, `LayoutDuration`+`RecalcStyleDuration` over the window: all main-thread work, React or not (includes the harness's tiny listeners and Playwright's input dispatch, equal for all) |
| `consoleLogs` | console messages during the window |

### 4. Empty submit (`submit`)

Load, wait 300 ms, arm a watcher, click submit (real mouse click).

| metric | definition |
|---|---|
| `clickToErrorsMs` | click event `timeStamp` → the `MutationObserver` callback in which the spec's number of visible, non-empty `[role="alert"]` elements first exist |
| `clickToErrorsPaintMs` | click → the next frame after that |
| `commits`, `renderMs`, `taskMs`, … | from arming to 700 ms after the errors appeared |

The visible error texts (after the 700 ms) are compared, order-insensitively, with SPEC.md: missing and unexpected
texts are recorded as **functional findings**, not crashes. An `onSubmit` call on an empty form is a finding too. If
the expected count never appears within 5 s the sample is a `timeout` with the errors that were visible.

### 5. Fill and submit (`fill`, functional check)

Load, then the spec's valid fill with real input: keyboard typing (10 ms between keys), `selectOption` after
focusing the select, clicks on radios and checkboxes (if a native input is not clickable, its `<label>` is clicked and
that is noted), and the date typed into Chrome's date control as `MM DD YYYY` keystrokes (falls back to `fill()`, and
says so, if that does not produce the value). `dependent` follows the spec's steps and checks that the city select's
DOM value becomes `""` within 2 s of switching the country. Then click submit.

| metric | definition |
|---|---|
| `clickToSubmitMs` | submit click `timeStamp` → `onSubmit` called (react-forminate validates asynchronously first) |
| `fillCommits`, `fillRenderMs`, `fillTaskMs`, … | from the first fill step to 300 ms after `onSubmit` |
| `fillWallMs` | wall time of the whole fill, dominated by Playwright; informational |
| `valuesPass` | 1 if the submitted values match the spec after normalisation |

Normalisation (each rule that fires is listed in the results as a note): single checkbox `true`/`"on"`/`"true"`/`["on"]`
→ true and `false`/`""`/absent → false; checkbox groups sorted; strings trimmed; absent/`undefined`/`null` → `""` (so a
hidden or untouched field may be absent or empty); a `Date` → its UTC calendar date; numbers → strings. Anything
else that differs is a diff, with the raw value. A step the UI does not allow (an option that never appears, a
control that cannot be found) fails the sample with the step and reason; no `onSubmit` within 5 s is a failure
with the visible errors. These are findings about the library or our implementation, and are reported as such.

### 6. Memory (`memory`)

Load, wait 500 ms, `HeapProfiler.collectGarbage` twice, then `Runtime.getHeapUsage().usedSize` (`heapUsedKB`) and
`Memory.getDOMCounters` (`domNodes`, `jsEventListeners`). `heapAboveBlankKB` subtracts the blank route's median in the
same build. The heap includes the code of the modules the page loaded.

### 7. Functional checks (`checks`, run once)

Spec behaviours that are not timed: `conditional`: choosing "employed" shows 2 more controls and an empty submit then
shows exactly the 3 expected errors; `dependent`: the city select has no options besides the placeholder before a
country is chosen, and after jp → Osaka → de (with a valid postal code) a submit shows only "Please choose a city"
and does not call `onSubmit` (this checks the form **state** was reset, not just the DOM).

### Bundle cost

From the `cold:none` runs: the same-origin `.js`/`.css` files in Resource Timing, read from `dist*/` on disk and
gzipped with zlib level 9 (deterministic; the wire size depends on the server's level). Per variant × form, the files
not requested by `#/run/blank` of the same build: **before ready** (requested before `readyAt`) and **all** (until
500 ms after first paint, which catches idle-time preloading). **Library-only code** per variant = files it requested
on any form that no other variant and no blank page requested, minus our own form chunks (`src/forms/**`, identified
through Vite's `.vite/manifest.json`). File names are content hashes, so identical chunks in the two builds count as
shared. For RHF this includes zod and the resolver; for Formik, Yup; the shared `form.css` is excluded from both.

`npm run budget` (`scripts/budget.mjs`) checks react-forminate against a size budget with these same numbers: one
cold load per form of `forminate`, `rhf` and `formik` (no throttling, no warm-up) into a temporary folder, so
`results/latest.json` is untouched. It fails if any form is over 22.7 KB before ready, if the library-only code is
over 22.5 KB, or if react-forminate is not the smallest of the three on either count (`--max-form-kb`,
`--max-lib-kb`; `--in <results.json>` checks an existing results file instead of measuring). Build first.

## Statistics

Per variant × cell × metric over the measured runs: median, p25, p75, p95, min, max, mean, sample standard
deviation and coefficient of variation (sd / mean). Quantiles use linear interpolation (R type 7). With 10 runs the
p95 is essentially the second-largest value: read it as "the bad end", not as a precise percentile.

A difference between two variants is called **meaningful** only if the medians differ by more than 10 % **and** the
interquartile ranges do not overlap; otherwise **comparable**. With fewer than 5 runs on either side there is no
verdict (`insufficient-data`), so `--quick` never claims a winner. Comparisons use per-run values (one number per
fresh page), never pooled keystrokes, which are not independent. Compared pairs: forminate–rhf, forminate–formik,
rhf–formik, forminate–forminate-npm. Lower is better for every compared metric.

## Known limitations (read before quoting a number)

- **One machine, headless Chrome.** Absolute numbers will not transfer to other hardware; ratios travel better but
  not perfectly. CPU throttling is Chrome's emulation of a slower main thread, not a slow phone (no slower GPU,
  memory or I/O). The environment (CPU, cores, RAM, OS, governor, AC power, load average, Chrome, Node, every library
  version, git SHA, dirty state, build hashes) is in every results file.
- **Different default validation timing**, deliberately not tuned (SPEC.md): RHF validates on submit, then
  re-validates on change; Formik validates the whole schema on every change and blur (errors shown once touched);
  react-forminate validates on blur with a 500 ms debounce. Typing therefore costs different amounts of work by
  design, and the empty-submit and fill scenarios exercise different code paths. That is the default experience,
  which is what is measured.
- **The forms were written by us**, one implementation per library, following each library's docs. A different
  author could write a faster or slower version. The source is in the UI.
- **The profiling build of react-dom** is used for all variants (see above).
- **React's Suspense reveal throttle.** When a Suspense fallback has been shown, React 19 commits the resolved
  content no sooner than 300 ms after that fallback appeared (`FALLBACK_THROTTLE_MS`, visible in react-dom as
  `globalMostRecentFallbackTime + 300`). react-forminate beta.15's lazy field components trigger it on a cold load
  (the local build no longer uses `React.lazy` for field types), so most
  of its cold `readyMs` on a fast machine is this fixed wait, not CPU work. In this React build both a fallback
  appearing **and** disappearing restart the window (`alwaysThrottleRetries`), so when the field chunks resolve in
  two waves the wait is paid twice: in the smoke run, forminate `login` at CPU 4× was ready at ~760 ms (two waves)
  and `profile` at ~500 ms (one). Expect forminate's cold numbers to move in ~300 ms steps, and look at min/max, not
  only the median. It is real for users (the form is not visible before then) and a consequence of the library's
  architecture, not of the harness. Warm mounts do not suspend and do not pay it.
- **Timer resolution.** `performance.now()` is coarsened to 0.1 ms here (the page is not cross-origin isolated).
  Event Timing durations are rounded to 8 ms and only entries of 16 ms or more are reported, so
  `eventTimingMaxMs = 0` means "no event took 16 ms or more", not "0 ms".
- **No vsync wait in headless Chrome.** Headless Chrome produces a frame right after the input task: in the smoke
  runs key → next paint was within 0.1–0.2 ms of `keyInputTaskMedianMs` for every library. A real display adds a
  wait for the next vsync (0–16.7 ms at 60 Hz, at a random phase) to every keystroke of every library. So the
  key-latency numbers here are processing latency; they are not what a user would measure end to end, and a few
  milliseconds of difference can be absorbed by, or rounded up to, a frame on a real screen.
- **CPU frequency is not pinned.** The governor and AC state are recorded; turbo and thermal state still move
  absolute numbers between runs, which is what the interleaving and the spread statistics are for.
- **A DevTools client is attached.** Playwright enables CDP's Runtime domain, which makes every `console.*` call
  more expensive than in a user's browser with DevTools closed (arguments are serialised for the client).
  react-forminate beta.15's `useField` calls `console.log("[id] Observer triggered!")` on every dependency
  notification (removed in the local build). It is shipped library code, so it is **not** suppressed; page `console.log/info/debug` calls in each
  measured window are counted (`consoleLogs`, `fillConsoleLogs`), and when they occur their cost here is probably
  somewhat higher than for a real user. (In the phase-1 smoke runs none fired inside a measured window.)
- **Network emulation** is DevTools request-level throttling (added latency per request and a bandwidth cap), not
  packet-level: TCP/TLS handshakes and slow start are not modelled. `vite preview` speaks HTTP/1.1 (6 connections
  per host, gzip on the fly); a CDN with HTTP/2 or HTTP/3 and Brotli would shorten waterfalls for every variant.
- **Bundling is Vite/Rollup's code splitting of this app.** Each implementation is its own lazy chunk;
  libraries end up in shared chunks. Another app would split differently. react-forminate beta.15 ships one chunk per
  field type and requests them while rendering; the local build bundles the common types and splits off the rest.
- **Fill commits depend on typing speed** for libraries that validate asynchronously (10 ms between keys here).
- **Memory** is the V8 heap after forced GC, and includes loaded code; small differences (tens of KB) are within
  noise.
- **The npm beta.15 build** lacks fixes that are in the local build (for example `requiredMessage` is ignored there,
  so many error texts differ, and its `<form>` has no `noValidate`). Those show up as functional findings for
  `forminate-npm`, which is the point of measuring it.
