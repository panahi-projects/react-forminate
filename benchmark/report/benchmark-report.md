# react-forminate vs React Hook Form vs Formik: performance benchmark

Run 2026-12-22 06:43–08:08 UTC (86 min) · git `33a2f29` on `feature/perf` · headless Chrome 158.0.8127.88

| Item | Value |
|---|---|
| Machine | 12th Gen Intel(R) Core(TM) i7-12650H, 16 logical cores, 14.7 GB RAM, Ubuntu 26.04.1 LTS (Linux 7.0.0-44-generic (linux/x64)) |
| Power | CPU governor `powersave` (not pinned), on AC power: yes; load average 1.6 / 1.26 / 1.12 at start, 2.23 / 1.99 / 1.79 at end |
| Browser | Chrome 158.0.8127.88 (headless) driven by playwright-core 1.66.0; Node v26.14.0 |
| react-forminate | this branch: 1.1.0-beta.15 + working tree at the git sha above (../dist); npm: 1.1.0-beta.15 |
| Others | react-hook-form 7.93.0 + @hookform/resolvers 7.0.16 + zod 4.6.7; formik 2.4.9 + yup 1.7.1; react / react-dom 19.3.1 (profiling build); vite 6.4.6 |
| Git | `33a2f29dfe85c3be044794cc9f7431c87b8b7545` |
| Builds | library dist 558b84b67a0406a0, benchmark dist de9d9d5b8e134f89, npm-variant dist 4c413673906606f3 (sha256 prefixes) |

## What was measured

The same forms (`login`, `signup`, `contact`, `shipping`, `profile`, `conditional`, `dependent`, plus a generated `large` form at 50 and 200 fields) were written once per library following each library's documentation, and each was measured in four variants: **react-forminate (this branch)**, **react-forminate 1.1.0-beta.15 (npm)**, **React Hook Form + zod**, **Formik + Yup**. Every measurement loads a production build (`vite preview`) in a fresh headless-Chrome context and records, inside the page, when the form is ready for the user, how long keystrokes take to reach the next frame, how long an empty submit takes to show its errors, how long filling and submitting valid values takes and how much React work it causes, the JS heap after garbage collection, and the bytes downloaded. Cold loads run without throttling, at CPU 4× and at CPU 4× with a slow network. Each cell is measured 10 times in `cold:none`, `cold:cpu4`, `warm`, `typing:cpu1`; 5 times in `cold:cpu4-net`, `typing:cpu4`, `submit`, `fill`, `memory` after 1 warm-up round, with the four variants interleaved in a seeded random order (seed 458906833). Medians are reported with their interquartile range; a difference is called meaningful only if the medians differ by more than 10 % **and** the interquartile ranges do not overlap.

## Verdict

**This branch of react-forminate is no longer the slowest of the three.** It loads a form as fast as Formik and
never more slowly than React Hook Form. It types faster than Formik on every form, fills as fast or faster, and
on ordinary forms it uses about as little memory as Formik. **React Hook Form is still the fastest at runtime**:
typing, filling, and the empty submit on larger forms. Formik still mounts slightly faster and uses less memory on
large forms.

It keeps its two earlier wins. It needs the **least code**, and it downloads the **least JavaScript** of the three,
though now 1–4 KB more than beta.15. The improvements are on this branch only: anyone installing from npm still
gets 1.1.0-beta.15, which has all the old costs.

**Least code.** 541 lines across the 8 forms, against 642 for Formik and 683 for RHF: 16–21% less. It is shorter on
7 of the 8 forms; on the dependent-select form it is 3 lines longer. The forms did not change since 14 December.

**Smallest download.** About 21 KB gzip to show any form, against about 26 KB for Formik + Yup and about 39 KB for
RHF + zod. beta.15 needs 17–20 KB. The common field types are now in the main chunk, so every form pays for all of
them. These are increments above the shared React baseline of about 81 KB, so the difference in total page weight is
smaller than it reads.

On this machine, the differences that matter are these (medians per form).

**Loading the form**

| Measurement | react-forminate | RHF | Formik | beta.15 |
|---|---|---|---|---|
| Time to a usable form | 47–63 ms | 52–73 ms | 48–63 ms | 357–386 ms (653 ms on `conditional`) |
| Same, at 4× slower CPU | 150–201 ms | 155–228 ms | 151–199 ms | 461–750 ms |
| Same, at 4× CPU on a slow network (150 ms, 1.6 Mbps) | 1075–1129 ms | 1167–1247 ms | 1098–1152 ms | 1353–1488 ms |

- The 300 ms wait is gone. The form now renders completely in its first commit, and it never loses to the other
  two on loading. It is within the noise of Formik on every form and condition. It is ahead of RHF on 8 of the 27:
  5 of the 9 forms with no throttling, the 200-field form at 4× CPU, and both large forms on the slow network.
- On the slow network it has the lowest median on every form, about 10–25 ms ahead of Formik and 80–120 ms ahead of
  RHF. Against Formik that is still within the noise.

**Typing**

| Measurement | react-forminate | RHF | Formik | beta.15 |
|---|---|---|---|---|
| Per keystroke, the 7 small forms, 4× CPU | 5.0–6.7 ms | 3.1–4.3 ms | 7.8–10.8 ms | 6.9–11.3 ms |
| Per keystroke, 200 fields, 4× CPU | 15.8 ms | 11.1 ms | 61.6 ms | 35.1 ms |
| React commits for 20 keystrokes | 20 (19 on login) | 0 | 40 (38 on login) | 20 (19 on login) |
| React render time for those 20 keystrokes, CPU 1× | 3.1–4.3 ms on every form | 0 | 11–41 ms | 18–129 ms |

- A keystroke now re-renders only the field it changes, so render time no longer grows with the size of the form.
- On ordinary forms every library is well inside a 16 ms frame, and none of these differences can be felt.
- On the 200-field form react-forminate is about **4× faster than Formik** and about 1.4× slower than RHF. It is
  faster than Formik on all 18 form × CPU combinations and slower than RHF on 17 of them. RHF's inputs are
  uncontrolled, so typing never commits in React.

**Filling a whole form**

| Measurement | react-forminate | RHF | Formik | beta.15 |
|---|---|---|---|---|
| React render time, 50 fields | 14.7 ms | 2.3 ms | 144 ms | 542 ms |
| React render time, 200 fields | 68 ms | 5.9 ms | 1.6 s | 6.9 s |
| Main-thread time, 200 fields | 5.5 s | 3.9 s | 10.0 s | 15.3 s |

- Filling is no longer dominated by React rendering. At 200 fields react-forminate needs about 1.4× RHF's
  main-thread time and about half of Formik's. On the small forms it needs more main-thread time than RHF on 6 of 7
  forms, and less than Formik, or the same within noise.

**Other measurements**

- **Re-mounting:** all three take under 12 ms, which is not perceptible. react-forminate takes 3.6–8.7 ms,
  Formik 2.9–8.4 ms and RHF 4.3–11.9 ms. Formik is faster on 4 of the 9 forms, by about 0.6–1.7 ms.
- **Empty-submit validation:** on the small forms it takes 6–12 ms with react-forminate, 6–8 ms with RHF and 7–10 ms
  with Formik. At 200 fields it is 27 ms, against 17.5 ms for RHF and 32 ms for Formik.
- **Memory above a blank page:** on the small forms 0.46–0.67 MB, against 0.46–0.65 MB for Formik and 0.74–0.91 MB
  for RHF. That is less than RHF on every form and the same as Formik within noise. At 200 fields it is 2.3 MB,
  against 1.8 MB for Formik and 2.7 MB for RHF.
- **This branch against the published 1.1.0-beta.15**, in the same session: better on every form in load, re-mount,
  typing and memory. Filling is better on most forms and the same on the rest. Two things are worse.
  - **Empty submit:** slower on 3 small forms (contact, shipping, conditional), by 1.4–4.3 ms. On 14 December the
    branch was already slower than beta.15 on 4 forms, so this predates the performance work. The cause has not
    been isolated.
  - **Download:** 0.9–3.6 KB larger per form, because the bundled field types are paid for by every form.

**Honest bottom line.** For small and medium forms the three libraries now differ by less than a user can perceive,
on the first load as well as at runtime. For large forms react-forminate sits between the other two: faster than
Formik to type and fill, slower than RHF, and heavier than Formik in memory. "Less code" and "smaller bundle" are
supported. "Performance" can be claimed for load time and against Formik, once this branch is released. It cannot
be claimed against RHF's runtime.

All numbers are medians from one machine, headless Chrome, and forms written by us. Read the limitations section
before quoting them.

## What changed since the 14 December report

The 14 December report measured this branch before the performance work (git `5635331` plus 1 uncommitted path), next to the published 1.1.0-beta.15, React Hook Form and Formik. Its results are kept in `results/2026-12-14-before-perf.json`. There are two ways to compare.

**In the same session: this branch against 1.1.0-beta.15.** 1.1.0-beta.15 is what the branch started from, measured interleaved with it in this run, so these ratios carry no drift between days. A ratio below 1 means this branch is faster or smaller. "Better / same / worse" counts the forms by the runner's rule (medians more than 10 % apart and IQRs not overlapping).

| Metric | This branch ÷ 1.1.0-beta.15 | Change | Range over the forms | Better / same / worse |
|---|---:|---:|---:|---:|
| Cold load, no throttling | 0.13× | −87 % | 0.072×–0.16× | 9 / 0 / 0 |
| Cold load, CPU 4× | 0.29× | −71 % | 0.20×–0.36× | 9 / 0 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | 0.79× | −21 % | 0.76×–0.80× | 9 / 0 / 0 |
| Warm re-mount | 0.61× | −39 % | 0.38×–0.85× | 9 / 0 / 0 |
| Keystroke latency, CPU 1× | 0.70× | −30 % | 0.60×–0.79× | 9 / 0 / 0 |
| Keystroke latency, CPU 4× | 0.65× | −35 % | 0.45×–0.81× | 9 / 0 / 0 |
| Render time while typing, CPU 1× | 0.099× | −90 % | 0.028×–0.17× | 9 / 0 / 0 |
| Empty submit | 1.15× | +15 % | 0.72×–1.57× | 1 / 5 / 3 |
| Fill: React render time | 0.10× | −90 % | 0.0099×–0.27× | 9 / 0 / 0 |
| Fill: main-thread task time | 0.75× | −25 % | 0.36×–1.11× | 5 / 4 / 0 |
| Fill: submit click → onSubmit | 0.66× | −34 % | 0.27×–1.23× | 7 / 2 / 0 |
| Memory above the blank page | 0.57× | −43 % | 0.43×–0.71× | 9 / 0 / 0 |
| Bundle before ready (gzip) | 1.15× | +15 % | 1.04×–1.21× | 0 / 1 / 8 |

![This branch ÷ 1.1.0-beta.15 in the same session](charts/change-in-session.svg)

<details>
<summary>Every metric the two react-forminate builds share (77)</summary>

Geometric mean over the forms of this branch's median ÷ 1.1.0-beta.15's median. Counts, pooled and informational metrics get no verdict ("–").

| Scenario | Metric | Ratio | Range | Better / same / worse |
|---|---|---:|---:|---:|
| Cold load, no throttling | `readyMs` | 0.13× | 0.072×–0.16× | 9 / 0 / 0 |
| Cold load, no throttling | `paintMs` | 0.14× | 0.074×–0.18× | 9 / 0 / 0 |
| Cold load, no throttling | `moduleLoadedMs` | 1.02× | 0.98×–1.07× | 0 / 9 / 0 |
| Cold load, no throttling | `mountToReadyMs` | 0.039× | 0.018×–0.073× | 9 / 0 / 0 |
| Cold load, no throttling | `commitsToReady` | 0.31× | 0.17×–0.33× | 9 / 0 / 0 |
| Cold load, no throttling | `renderMsToReady` | 0.65× | 0.43×–0.89× | 9 / 0 / 0 |
| Cold load, no throttling | `fcpMs` | 0.19× | 0.14×–0.79× | 9 / 0 / 0 |
| Cold load, no throttling | `jsCssRequests` | 0.56× | 0.36×–0.67× | – |
| Cold load, no throttling | `jsCssRequestsBeforeReady` | 0.56× | 0.36×–0.67× | – |
| Cold load, no throttling | `readyAboveBlankMs` | 0.040× | 0.018×–0.075× | 9 / 0 / 0 |
| Cold load, CPU 4× | `readyMs` | 0.29× | 0.20×–0.36× | 9 / 0 / 0 |
| Cold load, CPU 4× | `paintMs` | 0.30× | 0.21×–0.39× | 9 / 0 / 0 |
| Cold load, CPU 4× | `moduleLoadedMs` | 1.02× | 0.99×–1.04× | 0 / 9 / 0 |
| Cold load, CPU 4× | `mountToReadyMs` | 0.12× | 0.067×–0.20× | 9 / 0 / 0 |
| Cold load, CPU 4× | `commitsToReady` | 0.28× | 0.17×–0.33× | 9 / 0 / 0 |
| Cold load, CPU 4× | `renderMsToReady` | 0.57× | 0.38×–0.72× | 9 / 0 / 0 |
| Cold load, CPU 4× | `fcpMs` | 0.35× | 0.21×–0.84× | 7 / 0 / 0 (+2 n<5) |
| Cold load, CPU 4× | `jsCssRequests` | 0.56× | 0.36×–0.67× | – |
| Cold load, CPU 4× | `jsCssRequestsBeforeReady` | 0.56× | 0.36×–0.67× | – |
| Cold load, CPU 4× | `readyAboveBlankMs` | 0.11× | 0.061×–0.20× | 9 / 0 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `readyMs` | 0.79× | 0.76×–0.80× | 9 / 0 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `paintMs` | 0.80× | 0.77×–0.81× | 9 / 0 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `moduleLoadedMs` | 1.03× | 1.02×–1.04× | 0 / 9 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `mountToReadyMs` | 0.14× | 0.12×–0.19× | 9 / 0 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `commitsToReady` | 0.32× | 0.25×–0.33× | 9 / 0 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `renderMsToReady` | 0.65× | 0.42×–0.93× | 8 / 1 / 0 |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `fcpMs` | 0.81× | 0.75×–1.00× | 7 / 1 / 0 (+1 n<5) |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `jsCssRequests` | 0.56× | 0.36×–0.67× | – |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `jsCssRequestsBeforeReady` | 0.56× | 0.36×–0.67× | – |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | `readyAboveBlankMs` | 0.52× | 0.50×–0.54× | 9 / 0 / 0 |
| Warm re-mount | `firstMountReadyMs` | 0.66× | 0.49×–0.84× | 8 / 1 / 0 |
| Warm re-mount | `firstMountPaintMs` | 0.78× | 0.62×–0.89× | 4 / 5 / 0 |
| Warm re-mount | `mountReadyMs` | 0.61× | 0.38×–0.85× | 9 / 0 / 0 |
| Warm re-mount | `mountPaintMs` | 0.78× | 0.57×–0.91× | 7 / 2 / 0 |
| Warm re-mount | `unmountMs` | 1.05× | 0.91×–1.42× | 0 / 8 / 1 |
| Warm re-mount | `mountReadyPooledMs` | 0.61× | 0.38×–0.79× | – |
| Typing, CPU 1× | `keyLatencyMedianMs` | 0.70× | 0.60×–0.79× | 9 / 0 / 0 |
| Typing, CPU 1× | `keyLatencyP95Ms` | 0.69× | 0.55×–0.80× | 9 / 0 / 0 |
| Typing, CPU 1× | `keyInputTaskMedianMs` | 0.70× | 0.60×–0.79× | 9 / 0 / 0 |
| Typing, CPU 1× | `commits` | 1.00× | 1.00×–1.00× | 0 / 9 / 0 |
| Typing, CPU 1× | `renderMs` | 0.099× | 0.028×–0.17× | 9 / 0 / 0 |
| Typing, CPU 1× | `taskMs` | 0.77× | 0.60×–0.88× | 9 / 0 / 0 |
| Typing, CPU 1× | `scriptMs` | 0.50× | 0.23×–0.70× | 9 / 0 / 0 |
| Typing, CPU 1× | `layoutMs` | 0.97× | 0.91×–1.01× | 0 / 9 / 0 |
| Typing, CPU 1× | `keysMeasured` | 1.00× | 1.00×–1.00× | – |
| Typing, CPU 1× | `keyLatencyPooledMs` | 0.71× | 0.57×–0.81× | – |
| Typing, CPU 4× | `keyLatencyMedianMs` | 0.65× | 0.45×–0.81× | 9 / 0 / 0 |
| Typing, CPU 4× | `keyLatencyP95Ms` | 0.69× | 0.42×–0.93× | 8 / 1 / 0 |
| Typing, CPU 4× | `keyInputTaskMedianMs` | 0.65× | 0.45×–0.81× | 9 / 0 / 0 |
| Typing, CPU 4× | `commits` | 1.00× | 1.00×–1.00× | 0 / 9 / 0 |
| Typing, CPU 4× | `renderMs` | 0.096× | 0.025×–0.23× | 9 / 0 / 0 |
| Typing, CPU 4× | `eventTimingMaxMs` | 0.40× | – | 4 / 5 / 0 |
| Typing, CPU 4× | `eventTimingOver16` | 0.037× | – | 4 / 5 / 0 |
| Typing, CPU 4× | `taskMs` | 0.67× | 0.49×–0.82× | 8 / 1 / 0 |
| Typing, CPU 4× | `scriptMs` | 0.44× | 0.17×–0.64× | 9 / 0 / 0 |
| Typing, CPU 4× | `layoutMs` | 0.98× | 0.80×–1.30× | 1 / 8 / 0 |
| Typing, CPU 4× | `keysMeasured` | 1.00× | 1.00×–1.00× | – |
| Typing, CPU 4× | `keyLatencyPooledMs` | 0.65× | 0.44×–0.80× | – |
| Empty submit | `clickToErrorsMs` | 1.15× | 0.72×–1.57× | 1 / 5 / 3 |
| Empty submit | `clickToErrorsPaintMs` | 1.04× | 0.78×–1.30× | 2 / 7 / 0 |
| Empty submit | `commits` | 1.00× | 1.00×–1.00× | 0 / 9 / 0 |
| Empty submit | `renderMs` | 0.82× | 0.38×–1.29× | 4 / 5 / 0 |
| Empty submit | `taskMs` | 1.05× | 0.79×–1.29× | 0 / 8 / 1 |
| Empty submit | `scriptMs` | 1.22× | 0.74×–1.61× | 1 / 5 / 3 |
| Empty submit | `layoutMs` | 1.02× | 0.68×–1.28× | 0 / 8 / 1 |
| Fill and submit | `clickToSubmitMs` | 0.66× | 0.27×–1.23× | 7 / 2 / 0 |
| Fill and submit | `fillCommits` | 0.88× | 0.73×–0.94× | 4 / 5 / 0 |
| Fill and submit | `fillRenderMs` | 0.10× | 0.0099×–0.27× | 9 / 0 / 0 |
| Fill and submit | `fillTaskMs` | 0.75× | 0.36×–1.11× | 5 / 4 / 0 |
| Fill and submit | `fillScriptMs` | 0.46× | 0.10×–0.74× | 8 / 1 / 0 |
| Fill and submit | `fillLayoutMs` | 1.08× | 0.96×–1.47× | 0 / 9 / 0 |
| Fill and submit | `fillWallMs` | 0.91× | 0.59×–1.06× | – |
| Fill and submit | `valuesPass` | 1.00× | 1.00×–1.00× | – |
| Memory | `heapUsedKB` | 0.83× | 0.78×–0.85× | – |
| Memory | `domNodes` | 0.97× | 0.94×–1.00× | 0 / 9 / 0 |
| Memory | `jsEventListeners` | 1.00× | 1.00×–1.00× | 0 / 9 / 0 |
| Memory | `heapAboveBlankKB` | 0.57× | 0.43×–0.71× | 9 / 0 / 0 |

</details>

**Across sessions: this branch now against this branch on 14 December.** This compares two runs on different days (the 14 December data itself came from two sessions that day), so machine state can move every number. The last column shows how far the builds that are the same in both runs moved between them (geometric mean over the forms): that is the drift to allow for. At least one of them moved by more than 10 % on 6 of the 13 metrics (Warm re-mount; Keystroke latency, CPU 1×; Render time while typing, CPU 1×; Fill: React render time; Fill: main-thread task time; Fill: submit click → onSubmit). For those, the cross-session ratio is not a reliable measure of what the branch changed; the in-session table above is.

| Metric | Now ÷ 14 December (this branch) | Range over the forms | Unchanged builds, now ÷ 14 December (drift) |
|---|---:|---:|---|
| Cold load, no throttling | 0.13× | 0.072×–0.16× | forminate-npm 1.00× · RHF 1.00× · Formik 1.00× |
| Cold load, CPU 4× | 0.28× | 0.20×–0.35× | forminate-npm 1.00× · RHF 0.98× · Formik 0.98× |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps | 0.78× | 0.72×–0.79× | forminate-npm 1.00× · RHF 1.00× · Formik 1.00× |
| Warm re-mount | 0.55× | 0.26×–0.75× | forminate-npm 1.06× · RHF 1.03× · Formik 0.88× |
| Keystroke latency, CPU 1× | 0.77× | 0.59×–1.33× | forminate-npm 1.14× · RHF 1.09× · Formik 1.06× |
| Keystroke latency, CPU 4× | 0.66× | 0.45×–0.85× | forminate-npm 1.05× · RHF 1.04× · Formik 1.03× |
| Render time while typing, CPU 1× | 0.11× | 0.030×–0.23× | forminate-npm 1.18× · Formik 1.10× |
| Empty submit | 0.97× | 0.68×–1.30× | forminate-npm 1.03× · RHF 0.95× · Formik 0.96× |
| Fill: React render time | 0.074× | 0.010×–0.20× | RHF 0.67× · Formik 0.81× |
| Fill: main-thread task time | 0.56× | 0.35×–0.86× | RHF 0.66× · Formik 0.81× |
| Fill: submit click → onSubmit | 0.44× | 0.26×–0.78× | RHF 0.64× · Formik 0.84× |
| Memory above the blank page | 0.56× | 0.42×–0.68× | RHF 1.00× · Formik 1.00× |
| Bundle before ready (gzip) | 1.06× | 0.96×–1.10× | forminate-npm 1.00× · RHF 1.00× · Formik 1.00× |

The blank page (React and the harness, no form library) in both runs:

| Blank page | 14 December | Now | Now ÷ 14 December |
|---|---:|---:|---:|
| Cold load, no throttling: ready (ms) | 34.5 | 36.0 | 1.04× |
| Cold load, CPU 4×: ready (ms) | 112 | 111 | 0.99× |
| Cold load, CPU 4× + 150 ms / 1.6 Mbps: ready (ms) | 783 | 773 | 0.99× |
| JS heap after GC (KB) | 1,683 | 1,682 | 1.00× |
| Bytes the page requests (gzip KB) | 80.6 | 80.6 | 1.00× |

**Totals of both reports**, each against the best variant of its own session (see "Totals" below), as 14 December → now:

| Variant | Cold load | Warm mount | Typing | Empty submit | Fill and submit | Memory | Bundle |
|---|---:|---:|---:|---:|---:|---:|---:|
| react-forminate (this branch) | 3.24× → 1.01× | 1.98× → 1.22× | 2.24× → 1.49× | 1.40× → 1.38× | 1.86× → 1.44× | 1.83× → 1.05× | 1.09× → 1.15× |
| react-forminate 1.1.0-beta.15 (npm) | 3.19× → 3.25× | 1.68× → 2.00× | 2.14× → 2.20× | 1.16× → 1.21× | not measured → 2.04× | not measured → 1.84× | 1.00× → 1.00× |
| React Hook Form + zod | 1.07× → 1.08× | 1.22× → 1.42× | 1.00× → 1.00× | 1.15× → 1.11× | 1.00× → 1.01× | 1.53× → 1.57× | 2.17× → 2.17× |
| Formik + Yup | 1.00× → 1.02× | 1.01× → 1.00× | 2.62× → 2.56× | 1.54× → 1.51× | 1.36× → 1.76× | 1.00× → 1.03× | 1.43× → 1.43× |

Read this table with care: each ratio is against the best variant of its own session, so a variant whose code did not change still moves when the best one moves. Formik's fill going from 1.36× to 1.76× is RHF getting faster between the runs, not Formik getting slower, and the same drift understates this branch's improvement on fill. For what changed in this branch, use the in-session table above.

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
| react-forminate (this branch) | 1.01× | 1.22× | 1.49× | 1.38× | 1.44× | 1.05× | 1.15× |
| react-forminate 1.1.0-beta.15 (npm) | 3.25× | 2.00× | 2.20× | 1.21× | 2.04× | 1.84× | 1.00× |
| React Hook Form + zod | 1.08× | 1.42× | 1.00× | 1.11× | 1.01× | 1.57× | 2.17× |
| Formik + Yup | 1.02× | 1.00× | 2.56× | 1.51× | 1.76× | 1.03× | 1.43× |

**Wins / comparable / losses** against each of the other 3 variants, over every form and condition in the group, using the runner's rule (meaningful = medians differ by more than 10 % and the IQRs do not overlap). Bundle sizes are deterministic, so for them only the 10 % threshold applies.

| Variant | Cold load | Warm mount | Typing | Empty submit | Fill and submit | Memory | Bundle |
|---|---:|---:|---:|---:|---:|---:|---:|
| react-forminate (this branch) | 35 / 46 / 0 | 11 / 12 / 4 | 36 / 1 / 17 | 5 / 15 / 7 | 17 / 28 / 9 | 18 / 7 / 2 | 18 / 1 / 8 |
| react-forminate 1.1.0-beta.15 (npm) | 0 / 0 / 81 | 0 / 0 / 27 | 13 / 5 / 36 | 10 / 11 / 6 | 0 / 16 / 38 | 0 / 1 / 26 | 26 / 1 / 0 |
| React Hook Form + zod | 27 / 44 / 10 | 9 / 8 / 10 | 53 / 1 / 0 | 13 / 11 / 3 | 41 / 13 / 0 | 8 / 1 / 18 | 0 / 0 / 27 |
| Formik + Yup | 29 / 52 / 0 | 21 / 6 / 0 | 0 / 5 / 49 | 2 / 11 / 14 | 9 / 25 / 20 | 20 / 7 / 0 | 9 / 0 / 18 |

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
| login | `readyMs` | 47.0 [46.5–47.6] | 360 [359–361] | 53.5 [52.3–56.7] | 50.3 [48.3–52.0] | forminate < forminate-npm 7.67×; forminate < RHF 1.14×; RHF < forminate-npm 6.74×; Formik < forminate-npm 7.16× |
| login | `readyAboveBlankMs` | 10.9 [10.6–11.6] † | 325 [323–326] | 17.4 [16.3–20.7] | 14.3 [12.3–16.0] | forminate < forminate-npm 29.7×; forminate < RHF 1.59×; forminate < Formik 1.31×; RHF < forminate-npm 18.6×; Formik < forminate-npm 22.7×; Formik < RHF 1.22× |
| login | `paintMs` | 48.8 [48.7–51.8] | 362 [362–364] | 54.1 [53.1–57.4] | 53.9 [50.5–56.0] | forminate < forminate-npm 7.42×; forminate < RHF 1.11×; RHF < forminate-npm 6.69×; Formik < forminate-npm 6.72× |
| login | `moduleLoadedMs` | 35.8 [35.6–37.1] | 35.5 [34.9–36.8] | 41.3 [39.5–43.6] | 40.6 [38.9–42.6] | forminate < RHF 1.15×; forminate < Formik 1.13×; forminate-npm < RHF 1.16×; forminate-npm < Formik 1.14× |
| login | `mountToReadyMs` | 10.9 [10.7–11.1] | 323 [322–325] | 12.1 [11.7–12.6] | 9.4 [9.2–9.5] | forminate < forminate-npm 29.5×; forminate < RHF 1.10×; Formik < forminate 1.17×; RHF < forminate-npm 26.8×; Formik < forminate-npm 34.4×; Formik < RHF 1.28× |
| login | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| login | `renderMsToReady` | 4.8 [4.7–4.9] | 7.3 [7.0–7.4] | 4.0 [3.9–4.0] | 3.5 [3.5–3.6] | forminate < forminate-npm 1.50×; RHF < forminate 1.21×; Formik < forminate 1.39×; RHF < forminate-npm 1.82×; Formik < forminate-npm 2.09×; Formik < RHF 1.14× |
| login | `fcpMs` | 52 [52–55] | 368 [368–372] | 60 [57–64] | 56 [56–60] | forminate < forminate-npm 7.08×; forminate < RHF 1.15×; RHF < forminate-npm 6.13×; Formik < forminate-npm 6.57× |
| login | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| login | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `readyMs` | 47.6 [47.1–48.6] | 360 [355–361] | 53.0 [51.8–55.3] | 49.6 [48.3–50.2] | forminate < forminate-npm 7.55×; forminate < RHF 1.11×; RHF < forminate-npm 6.79×; Formik < forminate-npm 7.25× |
| signup | `readyAboveBlankMs` | 11.7 [11.2–12.6] | 325 [320–325] | 16.9 [15.8–19.3] | 13.6 [12.3–14.2] | forminate < forminate-npm 27.9×; forminate < RHF 1.46×; RHF < forminate-npm 19.1×; Formik < forminate-npm 23.9×; Formik < RHF 1.25× |
| signup | `paintMs` | 50.5 [49.4–51.6] | 362 [360–363] | 54.4 [52.8–56.6] | 51.8 [51.3–52.7] | forminate < forminate-npm 7.17×; RHF < forminate-npm 6.65×; Formik < forminate-npm 6.99× |
| signup | `moduleLoadedMs` | 35.5 [35.3–36.5] | 36.4 [34.6–37.5] | 41.0 [39.7–43.2] | 40.3 [38.6–40.5] | forminate < RHF 1.16×; forminate < Formik 1.13×; forminate-npm < RHF 1.13×; forminate-npm < Formik 1.11× |
| signup | `mountToReadyMs` | 11.7 [11.5–12.4] | 321 [319–324] | 11.9 [11.7–12.3] | 9.6 [9.3–9.7] | forminate < forminate-npm 27.4×; Formik < forminate 1.22×; RHF < forminate-npm 26.9×; Formik < forminate-npm 33.4×; Formik < RHF 1.24× |
| signup | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| signup | `renderMsToReady` | 5.1 [5.0–5.3] | 7.5 [7.3–8.2] | 4.0 [3.9–4.2] | 3.6 [3.5–3.7] | forminate < forminate-npm 1.46×; RHF < forminate 1.26×; Formik < forminate 1.42×; RHF < forminate-npm 1.84×; Formik < forminate-npm 2.07×; Formik < RHF 1.13× |
| signup | `fcpMs` | 56 [53–56] | 370 [368–376] | 60 [60–63] | 56 [56–56] | forminate < forminate-npm 6.61×; RHF < forminate-npm 6.17×; Formik < forminate-npm 6.61× |
| signup | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| contact | `readyMs` | 50.1 [48.5–52.5] | 359 [356–361] | 52.5 [51.7–53.9] | 50.1 [48.5–51.7] | forminate < forminate-npm 7.17×; RHF < forminate-npm 6.85×; Formik < forminate-npm 7.17× |
| contact | `readyAboveBlankMs` | 14.2 [12.5–16.5] | 324 [320–325] | 16.4 [15.7–17.9] | 14.2 [12.4–15.7] | forminate < forminate-npm 22.9×; RHF < forminate-npm 19.7×; Formik < forminate-npm 22.9×; Formik < RHF 1.16× |
| contact | `paintMs` | 52.5 [50.6–54.6] | 361 [358–362] | 54.5 [52.8–56.0] | 53.8 [51.8–55.4] | forminate < forminate-npm 6.88×; RHF < forminate-npm 6.63×; Formik < forminate-npm 6.71× |
| contact | `moduleLoadedMs` | 37.5 [36.0–39.9] | 35.1 [34.9–36.5] | 39.7 [39.3–41.0] | 40.1 [38.8–41.4] | forminate-npm < RHF 1.13×; forminate-npm < Formik 1.14× |
| contact | `mountToReadyMs` | 12.6 [12.2–13.0] | 323 [319–325] | 12.3 [12.1–12.8] | 9.9 [9.8–10.3] | forminate < forminate-npm 25.7×; Formik < forminate 1.26×; RHF < forminate-npm 26.3×; Formik < forminate-npm 32.5×; Formik < RHF 1.24× |
| contact | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| contact | `renderMsToReady` | 5.2 [5.2–5.5] | 7.2 [6.8–7.8] | 4.2 [4.1–4.3] | 3.8 [3.7–3.9] | forminate < forminate-npm 1.38×; RHF < forminate 1.24×; Formik < forminate 1.39×; RHF < forminate-npm 1.70×; Formik < forminate-npm 1.91×; Formik < RHF 1.12× |
| contact | `fcpMs` | 60 [56–60] | 368 [368–371] | 60 [56–60] | 60 [56–60] | forminate < forminate-npm 6.13×; RHF < forminate-npm 6.13×; Formik < forminate-npm 6.13× |
| contact | `jsCssRequests` | 4 [4–4] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| contact | `jsCssRequestsBeforeReady` | 4 [4–4] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| shipping | `readyMs` | 49.3 [48.9–50.3] | 362 [357–362] | 53.8 [52.8–56.4] | 50.6 [49.5–52.8] | forminate < forminate-npm 7.34×; RHF < forminate-npm 6.72×; Formik < forminate-npm 7.14× |
| shipping | `readyAboveBlankMs` | 13.3 [12.9–14.3] † | 326 [321–327] | 17.8 [16.8–20.4] | 14.6 [13.5–16.8] | forminate < forminate-npm 24.6×; forminate < RHF 1.34×; RHF < forminate-npm 18.3×; Formik < forminate-npm 22.3×; Formik < RHF 1.22× |
| shipping | `paintMs` | 52.1 [51.6–53.3] | 364 [359–365] | 54.9 [53.9–57.5] | 53.0 [51.8–55.1] | forminate < forminate-npm 6.98×; RHF < forminate-npm 6.63×; Formik < forminate-npm 6.85× |
| shipping | `moduleLoadedMs` | 35.9 [35.4–36.4] | 35.3 [34.1–36.9] | 39.5 [39.0–42.8] | 40.3 [38.9–42.0] | forminate < RHF 1.10×; forminate < Formik 1.12×; forminate-npm < RHF 1.12×; forminate-npm < Formik 1.14× |
| shipping | `mountToReadyMs` | 13.4 [13.1–13.8] | 325 [323–326] | 13.6 [13.3–14.1] | 10.5 [10.3–10.8] | forminate < forminate-npm 24.1×; Formik < forminate 1.28×; RHF < forminate-npm 23.9×; Formik < forminate-npm 30.9×; Formik < RHF 1.29× |
| shipping | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| shipping | `renderMsToReady` | 5.9 [5.8–6.0] † | 8.6 [8.3–8.8] | 4.4 [4.3–4.5] | 4.1 [4.0–4.2] | forminate < forminate-npm 1.45×; RHF < forminate 1.34×; Formik < forminate 1.44×; RHF < forminate-npm 1.94×; Formik < forminate-npm 2.08× |
| shipping | `fcpMs` | 60 [57–60] | 372 [372–375] | 62 [60–64] | 58 [56–60] | forminate < forminate-npm 6.20×; RHF < forminate-npm 6.00×; Formik < forminate-npm 6.41× |
| shipping | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| shipping | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| profile | `readyMs` | 53.5 [52.0–55.9] | 364 [362–367] | 58.1 [55.6–59.3] | 54.2 [52.9–55.7] | forminate < forminate-npm 6.80×; RHF < forminate-npm 6.26×; Formik < forminate-npm 6.72× |
| profile | `readyAboveBlankMs` | 17.6 [16.0–19.9] † | 329 [327–332] | 22.1 [19.6–23.3] | 18.2 [16.9–19.7] | forminate < forminate-npm 18.8×; RHF < forminate-npm 14.9×; Formik < forminate-npm 18.1× |
| profile | `paintMs` | 56.5 [54.6–58.9] | 367 [364–370] | 59.4 [56.9–60.5] | 56.5 [55.4–59.2] | forminate < forminate-npm 6.50×; RHF < forminate-npm 6.18×; Formik < forminate-npm 6.49× |
| profile | `moduleLoadedMs` | 36.5 [35.0–37.9] | 35.9 [35.4–36.7] | 41.3 [38.8–41.9] | 40.5 [39.0–42.1] | forminate < RHF 1.13×; forminate < Formik 1.11×; forminate-npm < RHF 1.15×; forminate-npm < Formik 1.13× |
| profile | `mountToReadyMs` | 17.0 [16.5–17.4] | 328 [325–331] | 17.0 [16.7–17.4] | 13.9 [13.5–14.2] | forminate < forminate-npm 19.3×; Formik < forminate 1.22×; RHF < forminate-npm 19.3×; Formik < forminate-npm 23.6×; Formik < RHF 1.22× |
| profile | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| profile | `renderMsToReady` | 8.2 [8.0–8.3] | 9.2 [8.7–10.1] | 6.5 [6.4–6.6] | 6.3 [6.1–6.4] | forminate < forminate-npm 1.12×; RHF < forminate 1.25×; Formik < forminate 1.29×; RHF < forminate-npm 1.41×; Formik < forminate-npm 1.45× |
| profile | `fcpMs` | 62 [60–64] | 376 [369–379] | 64 [64–67] | 62 [60–64] | forminate < forminate-npm 6.07×; RHF < forminate-npm 5.88×; Formik < forminate-npm 6.07× |
| profile | `jsCssRequests` | 4 [4–4] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| profile | `jsCssRequestsBeforeReady` | 4 [4–4] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| conditional | `readyMs` | 47.0 [46.0–47.9] | 653 [651–655] | 53.5 [51.9–54.3] | 49.5 [48.6–50.9] | forminate < forminate-npm 13.9×; forminate < RHF 1.14×; RHF < forminate-npm 12.2×; Formik < forminate-npm 13.2× |
| conditional | `readyAboveBlankMs` | 10.9 [10.1–11.9] † | 618 [616–619] | 17.6 [15.8–18.3] | 13.6 [12.7–14.9] | forminate < forminate-npm 56.4×; forminate < RHF 1.60×; forminate < Formik 1.24×; RHF < forminate-npm 35.2×; Formik < forminate-npm 45.6×; Formik < RHF 1.29× |
| conditional | `paintMs` | 48.8 [47.8–50.9] | 658 [657–660] | 54.9 [53.8–56.3] | 51.1 [50.2–53.4] | forminate < forminate-npm 13.5×; forminate < RHF 1.12×; RHF < forminate-npm 12.0×; Formik < forminate-npm 12.9× |
| conditional | `moduleLoadedMs` | 36.0 [34.8–36.9] | 35.5 [34.8–36.8] | 40.4 [39.5–41.9] | 39.6 [39.5–40.8] | forminate < RHF 1.12×; forminate-npm < RHF 1.14×; forminate-npm < Formik 1.12× |
| conditional | `mountToReadyMs` | 11.0 [10.8–11.4] | 617 [616–618] | 12.4 [12.2–12.6] | 9.6 [9.0–10.2] | forminate < forminate-npm 56.0×; forminate < RHF 1.13×; Formik < forminate 1.15×; RHF < forminate-npm 49.7×; Formik < forminate-npm 64.6×; Formik < RHF 1.30× |
| conditional | `commitsToReady` | 1 [1–1] | 6 [6–6] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 6.00×; forminate < RHF 2.00×; RHF < forminate-npm 3.00×; Formik < forminate-npm 6.00×; Formik < RHF 2.00× |
| conditional | `renderMsToReady` | 4.8 [4.6–4.9] | 8.0 [7.5–8.0] | 4.1 [4.0–4.2] | 3.3 [3.3–3.5] | forminate < forminate-npm 1.67×; RHF < forminate 1.16×; Formik < forminate 1.44×; RHF < forminate-npm 1.94×; Formik < forminate-npm 2.41×; Formik < RHF 1.24× |
| conditional | `fcpMs` | 52 [52–56] | 66 [64–68] | 62 [60–64] | 56 [53–56] | forminate < forminate-npm 1.27×; forminate < RHF 1.19×; Formik < forminate-npm 1.18×; Formik < RHF 1.11× |
| conditional | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| conditional | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| dependent | `readyMs` | 49.4 [49.1–49.7] | 357 [356–358] | 52.3 [50.8–52.8] | 48.4 [47.9–49.5] | forminate < forminate-npm 7.24×; RHF < forminate-npm 6.84×; Formik < forminate-npm 7.38× |
| dependent | `readyAboveBlankMs` | 13.3 [13.1–13.7] | 322 [321–323] | 16.3 [14.8–16.8] | 12.4 [11.9–13.5] | forminate < forminate-npm 24.1×; forminate < RHF 1.22×; RHF < forminate-npm 19.8×; Formik < forminate-npm 26.0×; Formik < RHF 1.31× |
| dependent | `paintMs` | 51.6 [51.3–53.2] | 359 [358–360] | 53.5 [52.3–53.7] | 51.4 [49.9–54.6] | forminate < forminate-npm 6.95×; RHF < forminate-npm 6.70×; Formik < forminate-npm 6.98× |
| dependent | `moduleLoadedMs` | 37.3 [36.7–37.6] | 34.8 [34.2–36.3] | 40.1 [39.0–40.7] | 39.2 [38.4–39.8] | forminate-npm < RHF 1.16×; forminate-npm < Formik 1.13× |
| dependent | `mountToReadyMs` | 11.9 [11.8–12.0] | 322 [321–324] | 12.0 [11.8–12.2] | 9.4 [9.1–9.6] | forminate < forminate-npm 27.0×; Formik < forminate 1.26×; RHF < forminate-npm 26.9×; Formik < forminate-npm 34.1×; Formik < RHF 1.27× |
| dependent | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| dependent | `renderMsToReady` | 5.0 [5.0–5.1] | 7.0 [6.7–7.3] | 4.0 [4.0–4.2] | 3.3 [3.2–3.4] | forminate < forminate-npm 1.41×; RHF < forminate 1.25×; Formik < forminate 1.51×; RHF < forminate-npm 1.76×; Formik < forminate-npm 2.14×; Formik < RHF 1.21× |
| dependent | `fcpMs` | 56 [56–56] | 364 [361–367] | 60 [56–60] | 54 [52–59] | forminate < forminate-npm 6.50×; RHF < forminate-npm 6.07×; Formik < forminate-npm 6.74× |
| dependent | `jsCssRequests` | 5 [5–5] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| dependent | `jsCssRequestsBeforeReady` | 5 [5–5] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| large (50) | `readyMs` | 51.0 [50.4–52.5] | 363 [362–366] | 57.5 [56.8–59.0] | 52.5 [51.6–54.1] | forminate < forminate-npm 7.12×; forminate < RHF 1.13×; RHF < forminate-npm 6.32×; Formik < forminate-npm 6.93× |
| large (50) | `readyAboveBlankMs` | 15.0 [14.4–16.4] | 328 [327–330] | 21.5 [20.8–22.9] | 16.4 [15.7–18.1] | forminate < forminate-npm 21.9×; forminate < RHF 1.43×; RHF < forminate-npm 15.3×; Formik < forminate-npm 19.9×; Formik < RHF 1.31× |
| large (50) | `paintMs` | 55.6 [54.6–57.3] | 366 [365–369] | 59.0 [58.2–60.3] | 56.7 [56.4–58.5] | forminate < forminate-npm 6.57×; RHF < forminate-npm 6.20×; Formik < forminate-npm 6.45× |
| large (50) | `moduleLoadedMs` | 36.0 [35.2–37.0] | 35.4 [33.4–36.0] | 38.5 [38.0–39.6] | 39.1 [38.6–40.2] | forminate-npm < Formik 1.11× |
| large (50) | `mountToReadyMs` | 14.8 [14.6–15.3] | 329 [328–331] | 19.1 [18.6–19.6] | 13.6 [13.2–13.8] | forminate < forminate-npm 22.1×; forminate < RHF 1.28×; RHF < forminate-npm 17.3×; Formik < forminate-npm 24.3×; Formik < RHF 1.41× |
| large (50) | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (50) | `renderMsToReady` | 8.2 [8.1–8.3] | 15.6 [15.3–15.9] | 8.3 [8.2–8.7] | 7.0 [6.9–7.1] | forminate < forminate-npm 1.90×; Formik < forminate 1.17×; RHF < forminate-npm 1.87×; Formik < forminate-npm 2.22×; Formik < RHF 1.19× |
| large (50) | `fcpMs` | 60 [57–64] | 380 [372–387] | 64 [64–67] | 60 [60–64] | forminate < forminate-npm 6.33×; RHF < forminate-npm 5.94×; Formik < forminate-npm 6.33× |
| large (50) | `jsCssRequests` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (50) | `jsCssRequestsBeforeReady` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `readyMs` | 62.5 [60.1–63.7] | 386 [382–388] | 73.1 [71.3–74.6] | 62.6 [61.3–63.3] | forminate < forminate-npm 6.18×; forminate < RHF 1.17×; RHF < forminate-npm 5.29×; Formik < forminate-npm 6.17×; Formik < RHF 1.17× |
| large (200) | `readyAboveBlankMs` | 26.5 [24.1–27.7] | 351 [347–353] | 37.1 [35.3–38.6] | 26.6 [25.3–27.3] | forminate < forminate-npm 13.3×; forminate < RHF 1.40×; RHF < forminate-npm 9.46×; Formik < forminate-npm 13.2×; Formik < RHF 1.39× |
| large (200) | `paintMs` | 71.4 [68.5–72.3] | 391 [387–393] | 75.3 [73.3–76.6] | 73.7 [72.9–74.1] | forminate < forminate-npm 5.48×; RHF < forminate-npm 5.20×; Formik < forminate-npm 5.31× |
| large (200) | `moduleLoadedMs` | 36.3 [34.9–37.5] | 35.9 [34.0–37.9] | 38.3 [38.0–39.7] | 38.3 [37.5–39.3] | all comparable |
| large (200) | `mountToReadyMs` | 25.6 [24.6–26.5] | 349 [348–350] | 33.5 [32.8–35.7] | 23.6 [23.1–24.1] | forminate < forminate-npm 13.7×; forminate < RHF 1.31×; RHF < forminate-npm 10.4×; Formik < forminate-npm 14.8×; Formik < RHF 1.42× |
| large (200) | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (200) | `renderMsToReady` | 14.8 [14.6–15.0] | 34.7 [34.2–37.3] | 18.4 [17.9–19.5] | 14.6 [14.3–15.0] | forminate < forminate-npm 2.35×; forminate < RHF 1.25×; RHF < forminate-npm 1.88×; Formik < forminate-npm 2.38×; Formik < RHF 1.27× |
| large (200) | `fcpMs` | 72 [68–72] | 400 [396–403] | 80 [80–83] | 72 [68–72] | forminate < forminate-npm 5.56×; forminate < RHF 1.11×; RHF < forminate-npm 5.00×; Formik < forminate-npm 5.56×; Formik < RHF 1.11× |
| large (200) | `jsCssRequests` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `jsCssRequestsBeforeReady` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |

</details>

<details>
<summary>Cold load, CPU 4× (10 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `readyMs` | 150 [150–153] | 750 [748–752] | 155 [155–157] | 152 [150–155] | forminate < forminate-npm 4.99×; RHF < forminate-npm 4.83×; Formik < forminate-npm 4.94× |
| login | `readyAboveBlankMs` | 39.2 [38.4–42.0] | 639 [637–641] | 44.3 [43.7–46.3] | 40.6 [38.6–43.4] | forminate < forminate-npm 16.3×; forminate < RHF 1.13×; RHF < forminate-npm 14.4×; Formik < forminate-npm 15.7× |
| login | `paintMs` | 158 [156–161] | 755 [752–758] | 159 [158–160] | 158 [155–160] | forminate < forminate-npm 4.79×; RHF < forminate-npm 4.76×; Formik < forminate-npm 4.79× |
| login | `moduleLoadedMs` | 108 [106–110] | 105 [104–107] | 112 [112–114] | 117 [116–120] | forminate-npm < Formik 1.11× |
| login | `mountToReadyMs` | 42.9 [41.6–43.6] | 644 [644–645] | 43.5 [42.6–43.8] | 34.1 [33.4–35.0] | forminate < forminate-npm 15.0×; Formik < forminate 1.26×; RHF < forminate-npm 14.8×; Formik < forminate-npm 18.9×; Formik < RHF 1.27× |
| login | `commitsToReady` | 1 [1–1] | 5 [5–5] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 5.00×; forminate < RHF 2.00×; RHF < forminate-npm 2.50×; Formik < forminate-npm 5.00×; Formik < RHF 2.00× |
| login | `renderMsToReady` | 17.7 [17.4–18.2] | 24.6 [24.3–24.9] | 14.3 [14.0–14.6] | 12.8 [12.2–13.0] | forminate < forminate-npm 1.39×; RHF < forminate 1.23×; Formik < forminate 1.38×; RHF < forminate-npm 1.72×; Formik < forminate-npm 1.92×; Formik < RHF 1.12× |
| login | `fcpMs` | 160 [156–164] (n=9) | 760 [757–763] (n=6) | 166 [164–168] (n=8) | 158 [156–160] | forminate < forminate-npm 4.75×; RHF < forminate-npm 4.58×; Formik < forminate-npm 4.81× |
| login | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| login | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `readyMs` | 154 [153–159] | 461 [459–462] | 159 [156–162] | 153 [152–154] | forminate < forminate-npm 2.99×; RHF < forminate-npm 2.89×; Formik < forminate-npm 3.01× |
| signup | `readyAboveBlankMs` | 42.9 [41.8–48.3] | 350 [348–351] | 48.2 [44.5–50.6] | 42.0 [40.9–42.6] | forminate < forminate-npm 8.16×; RHF < forminate-npm 7.25×; Formik < forminate-npm 8.31×; Formik < RHF 1.15× |
| signup | `paintMs` | 162 [161–167] | 465 [463–466] | 162 [159–165] | 160 [158–162] | forminate < forminate-npm 2.88×; RHF < forminate-npm 2.86×; Formik < forminate-npm 2.91× |
| signup | `moduleLoadedMs` | 109 [108–112] | 105 [104–106] | 114 [112–116] | 118 [117–118] | forminate-npm < Formik 1.12× |
| signup | `mountToReadyMs` | 44.9 [43.6–45.8] | 355 [354–356] | 45.0 [43.3–45.6] | 34.6 [34.2–36.2] | forminate < forminate-npm 7.91×; Formik < forminate 1.29×; RHF < forminate-npm 7.87×; Formik < forminate-npm 10.2×; Formik < RHF 1.30× |
| signup | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| signup | `renderMsToReady` | 18.9 [18.4–19.9] | 32.3 [31.3–33.0] | 15.1 [14.7–15.4] | 13.6 [13.0–14.1] | forminate < forminate-npm 1.71×; RHF < forminate 1.25×; Formik < forminate 1.39×; RHF < forminate-npm 2.14×; Formik < forminate-npm 2.38×; Formik < RHF 1.11× |
| signup | `fcpMs` | 168 [164–172] (n=9) | 470 [468–472] (n=6) | 168 [164–168] (n=9) | 160 [160–164] | forminate < forminate-npm 2.80×; RHF < forminate-npm 2.80×; Formik < forminate-npm 2.94× |
| signup | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| contact | `readyMs` | 156 [152–159] | 466 [464–470] | 159 [157–162] | 154 [151–157] | forminate < forminate-npm 2.99×; RHF < forminate-npm 2.94×; Formik < forminate-npm 3.04× |
| contact | `readyAboveBlankMs` | 44.7 [41.3–47.9] | 355 [353–359] | 47.4 [46.2–51.2] | 42.4 [40.3–45.9] | forminate < forminate-npm 7.95×; RHF < forminate-npm 7.50×; Formik < forminate-npm 8.38×; Formik < RHF 1.12× |
| contact | `paintMs` | 165 [162–169] | 472 [468–477] | 162 [161–167] | 160 [158–164] | forminate < forminate-npm 2.85×; RHF < forminate-npm 2.90×; Formik < forminate-npm 2.95× |
| contact | `moduleLoadedMs` | 107 [105–109] | 106 [104–111] | 114 [111–115] | 116 [115–119] | all comparable |
| contact | `mountToReadyMs` | 48.5 [47.1–49.6] | 359 [359–360] | 45.9 [44.8–47.1] | 37.0 [36.1–37.6] | forminate < forminate-npm 7.40×; Formik < forminate 1.31×; RHF < forminate-npm 7.82×; Formik < forminate-npm 9.71×; Formik < RHF 1.24× |
| contact | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| contact | `renderMsToReady` | 19.4 [19.1–19.9] | 32.4 [31.6–33.8] | 15.5 [15.2–16.4] | 13.9 [13.7–14.2] | forminate < forminate-npm 1.67×; RHF < forminate 1.25×; Formik < forminate 1.39×; RHF < forminate-npm 2.09×; Formik < forminate-npm 2.33×; Formik < RHF 1.11× |
| contact | `fcpMs` | 166 [161–168] | 480 [473–480] | 168 [167–169] (n=8) | 164 [160–164] | forminate < forminate-npm 2.89×; RHF < forminate-npm 2.86×; Formik < forminate-npm 2.93× |
| contact | `jsCssRequests` | 4 [4–4] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| contact | `jsCssRequestsBeforeReady` | 4 [4–4] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| shipping | `readyMs` | 160 [158–161] | 468 [465–472] | 162 [160–162] | 153 [153–155] | forminate < forminate-npm 2.92×; RHF < forminate-npm 2.90×; Formik < forminate-npm 3.05× |
| shipping | `readyAboveBlankMs` | 49.2 [46.9–50.3] | 357 [354–361] | 50.5 [49.1–51.2] | 42.2 [41.8–43.8] | forminate < forminate-npm 7.26×; Formik < forminate 1.17×; RHF < forminate-npm 7.08×; Formik < forminate-npm 8.46×; Formik < RHF 1.20× |
| shipping | `paintMs` | 171 [169–172] | 474 [472–478] | 166 [164–167] | 162 [161–163] | forminate < forminate-npm 2.77×; RHF < forminate-npm 2.85×; Formik < forminate-npm 2.92× |
| shipping | `moduleLoadedMs` | 107 [105–109] | 104 [103–105] | 113 [112–114] | 116 [115–118] | forminate-npm < Formik 1.12× |
| shipping | `mountToReadyMs` | 52.9 [51.3–53.7] | 363 [362–366] | 48.2 [48.0–49.0] | 37.2 [37.0–37.8] | forminate < forminate-npm 6.85×; Formik < forminate 1.42×; RHF < forminate-npm 7.52×; Formik < forminate-npm 9.75×; Formik < RHF 1.30× |
| shipping | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| shipping | `renderMsToReady` | 21.6 [21.3–23.1] | 39.8 [39.0–40.7] | 15.6 [15.4–16.5] | 14.8 [14.5–15.3] | forminate < forminate-npm 1.85×; RHF < forminate 1.38×; Formik < forminate 1.45×; RHF < forminate-npm 2.55×; Formik < forminate-npm 2.68× |
| shipping | `fcpMs` | 172 [168–172] | 480 [476–483] | 172 [169–176] | 164 [164–167] | forminate < forminate-npm 2.79×; RHF < forminate-npm 2.79×; Formik < forminate-npm 2.93× |
| shipping | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| shipping | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| profile | `readyMs` | 170 [169–173] | 476 [473–477] | 174 [172–176] | 167 [165–169] | forminate < forminate-npm 2.79×; RHF < forminate-npm 2.74×; Formik < forminate-npm 2.85× |
| profile | `readyAboveBlankMs` | 59.2 [58.2–61.5] | 365 [361–366] | 62.4 [61.2–64.4] | 55.9 [53.5–58.1] | forminate < forminate-npm 6.17×; RHF < forminate-npm 5.85×; Formik < forminate-npm 6.54×; Formik < RHF 1.12× |
| profile | `paintMs` | 182 [181–184] | 482 [479–484] | 180 [178–181] | 177 [173–178] | forminate < forminate-npm 2.64×; RHF < forminate-npm 2.68×; Formik < forminate-npm 2.73× |
| profile | `moduleLoadedMs` | 106 [105–109] | 106 [105–108] | 113 [111–114] | 117 [114–118] | forminate < Formik 1.10×; forminate-npm < Formik 1.10× |
| profile | `mountToReadyMs` | 63.6 [63.0–65.1] | 369 [368–370] | 61.3 [59.2–63.0] | 50.1 [49.9–50.7] | forminate < forminate-npm 5.80×; Formik < forminate 1.27×; RHF < forminate-npm 6.02×; Formik < forminate-npm 7.37×; Formik < RHF 1.22× |
| profile | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| profile | `renderMsToReady` | 30.1 [29.5–30.5] | 48.5 [47.5–51.2] | 23.9 [23.2–24.3] | 22.6 [22.4–23.1] | forminate < forminate-npm 1.61×; RHF < forminate 1.25×; Formik < forminate 1.33×; RHF < forminate-npm 2.02×; Formik < forminate-npm 2.14× |
| profile | `fcpMs` | 184 [180–184] | 486 [481–488] | 184 [184–187] | 180 [177–180] | forminate < forminate-npm 2.64×; RHF < forminate-npm 2.64×; Formik < forminate-npm 2.70× |
| profile | `jsCssRequests` | 4 [4–4] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| profile | `jsCssRequestsBeforeReady` | 4 [4–4] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| conditional | `readyMs` | 150 [149–151] | 750 [459–751] † | 157 [156–161] | 151 [149–152] | forminate < forminate-npm 5.00×; RHF < forminate-npm 4.78×; Formik < forminate-npm 4.97× |
| conditional | `readyAboveBlankMs` | 38.9 [37.4–39.9] | 639 [348–640] † | 45.9 [44.7–49.8] | 39.9 [38.3–40.6] | forminate < forminate-npm 16.4×; forminate < RHF 1.18×; RHF < forminate-npm 13.9×; Formik < forminate-npm 16.0×; Formik < RHF 1.15× |
| conditional | `paintMs` | 157 [156–158] | 754 [464–756] † | 160 [159–164] | 157 [156–159] | forminate < forminate-npm 4.80×; RHF < forminate-npm 4.72×; Formik < forminate-npm 4.79× |
| conditional | `moduleLoadedMs` | 105 [104–107] | 106 [104–108] | 111 [111–113] | 117 [115–118] | forminate < Formik 1.11×; forminate-npm < Formik 1.10× |
| conditional | `mountToReadyMs` | 44.1 [42.4–44.7] | 642 [351–645] † | 45.1 [44.2–48.5] | 33.8 [33.2–34.5] | forminate < forminate-npm 14.5×; Formik < forminate 1.31×; RHF < forminate-npm 14.2×; Formik < forminate-npm 19.0×; Formik < RHF 1.34× |
| conditional | `commitsToReady` | 1 [1–1] | 6 [4–6] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 6.00×; forminate < RHF 2.00×; RHF < forminate-npm 3.00×; Formik < forminate-npm 6.00×; Formik < RHF 2.00× |
| conditional | `renderMsToReady` | 17.4 [16.9–17.9] | 28.8 [27.2–29.8] | 15.1 [14.8–15.7] | 12.2 [11.8–12.4] | forminate < forminate-npm 1.65×; RHF < forminate 1.16×; Formik < forminate 1.43×; RHF < forminate-npm 1.90×; Formik < forminate-npm 2.36×; Formik < RHF 1.24× |
| conditional | `fcpMs` | 156 [156–160] (n=9) | 186 [177–195] | 164 [164–165] (n=8) | 160 [156–160] (n=9) | forminate < forminate-npm 1.19×; RHF < forminate-npm 1.13×; Formik < forminate-npm 1.16× |
| conditional | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| conditional | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| dependent | `readyMs` | 156 [155–158] | 750 [749–755] | 157 [155–162] | 151 [149–155] | forminate < forminate-npm 4.81×; RHF < forminate-npm 4.79×; Formik < forminate-npm 4.97× |
| dependent | `readyAboveBlankMs` | 44.6 [43.7–47.0] | 639 [638–644] | 45.5 [43.8–50.4] | 39.8 [37.4–43.7] | forminate < forminate-npm 14.3×; RHF < forminate-npm 14.0×; Formik < forminate-npm 16.1×; Formik < RHF 1.15× |
| dependent | `paintMs` | 165 [163–167] | 760 [755–764] | 160 [158–165] | 158 [155–162] | forminate < forminate-npm 4.62×; RHF < forminate-npm 4.74×; Formik < forminate-npm 4.82× |
| dependent | `moduleLoadedMs` | 108 [107–110] | 106 [105–110] | 112 [111–116] | 116 [114–120] | all comparable |
| dependent | `mountToReadyMs` | 48.0 [46.8–48.7] | 644 [643–644] | 44.5 [43.1–45.3] | 34.0 [33.5–34.5] | forminate < forminate-npm 13.4×; Formik < forminate 1.41×; RHF < forminate-npm 14.5×; Formik < forminate-npm 18.9×; Formik < RHF 1.31× |
| dependent | `commitsToReady` | 1 [1–1] | 5 [5–5] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 5.00×; forminate < RHF 2.00×; RHF < forminate-npm 2.50×; Formik < forminate-npm 5.00×; Formik < RHF 2.00× |
| dependent | `renderMsToReady` | 18.4 [18.1–18.9] | 25.6 [24.8–26.7] | 15.1 [14.7–15.4] | 11.9 [11.6–12.3] | forminate < forminate-npm 1.39×; RHF < forminate 1.22×; Formik < forminate 1.55×; RHF < forminate-npm 1.69×; Formik < forminate-npm 2.15×; Formik < RHF 1.27× |
| dependent | `fcpMs` | 164 [164–164] | 756 [755–760] (n=4) | 168 [164–171] | 160 [157–164] | all comparable (some pairs n<5) |
| dependent | `jsCssRequests` | 5 [5–5] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| dependent | `jsCssRequestsBeforeReady` | 5 [5–5] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| large (50) | `readyMs` | 164 [162–169] | 494 [492–497] | 176 [175–178] | 162 [161–170] | forminate < forminate-npm 3.02×; RHF < forminate-npm 2.80×; Formik < forminate-npm 3.05× |
| large (50) | `readyAboveBlankMs` | 52.5 [50.5–57.5] | 383 [381–386] | 65.0 [64.2–66.7] | 50.6 [49.5–59.1] | forminate < forminate-npm 7.28×; forminate < RHF 1.24×; RHF < forminate-npm 5.88×; Formik < forminate-npm 7.56×; Formik < RHF 1.28× |
| large (50) | `paintMs` | 181 [179–183] | 505 [504–510] | 182 [181–185] | 177 [177–187] | forminate < forminate-npm 2.80×; RHF < forminate-npm 2.78×; Formik < forminate-npm 2.85× |
| large (50) | `moduleLoadedMs` | 107 [106–109] | 106 [104–107] | 107 [105–111] | 113 [112–120] | all comparable |
| large (50) | `mountToReadyMs` | 57.5 [54.7–59.8] | 388 [387–389] | 68.5 [66.0–69.6] | 48.8 [48.4–50.0] | forminate < forminate-npm 6.76×; forminate < RHF 1.19×; Formik < forminate 1.18×; RHF < forminate-npm 5.67×; Formik < forminate-npm 7.97×; Formik < RHF 1.40× |
| large (50) | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (50) | `renderMsToReady` | 28.9 [28.5–29.3] | 63.5 [62.8–65.7] | 29.9 [29.0–31.1] | 24.7 [24.3–25.6] | forminate < forminate-npm 2.19×; Formik < forminate 1.17×; RHF < forminate-npm 2.13×; Formik < forminate-npm 2.57×; Formik < RHF 1.21× |
| large (50) | `fcpMs` | 174 [172–179] | 516 [510–520] (n=3) | 188 [185–191] | 174 [172–180] | all comparable (some pairs n<5) |
| large (50) | `jsCssRequests` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (50) | `jsCssRequestsBeforeReady` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `readyMs` | 201 [200–207] | 573 [568–578] | 228 [226–230] | 199 [198–201] | forminate < forminate-npm 2.85×; forminate < RHF 1.13×; RHF < forminate-npm 2.51×; Formik < forminate-npm 2.88×; Formik < RHF 1.15× |
| large (200) | `readyAboveBlankMs` | 90.0 [89.1–95.7] | 462 [457–466] | 117 [115–119] | 87.8 [86.4–89.7] | forminate < forminate-npm 5.13×; forminate < RHF 1.30×; RHF < forminate-npm 3.94×; Formik < forminate-npm 5.26×; Formik < RHF 1.33× |
| large (200) | `paintMs` | 236 [235–242] | 613 [608–617] | 238 [235–240] | 241 [239–242] | forminate < forminate-npm 2.59×; RHF < forminate-npm 2.58×; Formik < forminate-npm 2.54× |
| large (200) | `moduleLoadedMs` | 110 [106–113] | 108 [107–109] | 108 [107–109] | 115 [115–116] | all comparable |
| large (200) | `mountToReadyMs` | 93.5 [91.9–94.6] | 465 [462–468] | 120 [118–124] | 83.2 [82.4–84.6] | forminate < forminate-npm 4.97×; forminate < RHF 1.29×; Formik < forminate 1.12×; RHF < forminate-npm 3.86×; Formik < forminate-npm 5.59×; Formik < RHF 1.45× |
| large (200) | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (200) | `renderMsToReady` | 52.9 [51.7–54.8] | 137 [133–142] | 65.5 [63.2–67.4] | 51.3 [50.6–52.5] | forminate < forminate-npm 2.60×; forminate < RHF 1.24×; RHF < forminate-npm 2.10×; Formik < forminate-npm 2.68×; Formik < RHF 1.28× |
| large (200) | `fcpMs` | 216 [213–223] | 614 [609–616] | 242 [240–244] | 212 [212–212] | forminate < forminate-npm 2.84×; forminate < RHF 1.12×; RHF < forminate-npm 2.54×; Formik < forminate-npm 2.90×; Formik < RHF 1.14× |
| large (200) | `jsCssRequests` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `jsCssRequestsBeforeReady` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |

</details>

<details>
<summary>Cold load, CPU 4× + 150 ms / 1.6 Mbps (10 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `readyMs` | 1,075 [1,074–1,082] | 1,353 [1,353–1,355] | 1,167 [1,166–1,168] | 1,098 [1,096–1,106] | forminate < forminate-npm 1.26×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| login | `readyAboveBlankMs` | 302 [301–309] | 578 [578–581] | 394 [393–395] | 325 [324–333] | forminate < forminate-npm 1.92×; forminate < RHF 1.30×; RHF < forminate-npm 1.47×; Formik < forminate-npm 1.78×; Formik < RHF 1.21× |
| login | `paintMs` | 1,081 [1,080–1,088] | 1,355 [1,355–1,358] | 1,171 [1,169–1,171] | 1,103 [1,102–1,111] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| login | `moduleLoadedMs` | 1,033 [1,031–1,039] | 1,001 [1,001–1,001] | 1,124 [1,124–1,125] | 1,063 [1,063–1,071] | forminate-npm < RHF 1.12× |
| login | `mountToReadyMs` | 42.0 [41.5–43.2] | 351 [351–353] | 42.4 [41.4–42.8] | 34.2 [33.6–34.7] | forminate < forminate-npm 8.37×; Formik < forminate 1.23×; RHF < forminate-npm 8.29×; Formik < forminate-npm 10.3×; Formik < RHF 1.24× |
| login | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| login | `renderMsToReady` | 17.6 [17.2–17.7] | 25.1 [23.6–25.2] | 14.4 [14.4–14.9] | 12.5 [12.4–13.2] | forminate < forminate-npm 1.43×; RHF < forminate 1.22×; Formik < forminate 1.41×; RHF < forminate-npm 1.74×; Formik < forminate-npm 2.01×; Formik < RHF 1.15× |
| login | `fcpMs` | 1,084 [1,080–1,088] | 1,360 [1,360–1,364] | 1,172 [1,172–1,176] | 1,104 [1,104–1,112] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| login | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| login | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `readyMs` | 1,080 [1,074–1,084] | 1,362 [1,362–1,365] | 1,168 [1,168–1,178] | 1,099 [1,098–1,099] | forminate < forminate-npm 1.26×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| signup | `readyAboveBlankMs` | 307 [302–312] | 588 [587–590] | 395 [395–405] | 327 [326–327] | forminate < forminate-npm 1.92×; forminate < RHF 1.29×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.80×; Formik < RHF 1.21× |
| signup | `paintMs` | 1,088 [1,081–1,091] | 1,365 [1,365–1,368] | 1,172 [1,171–1,183] | 1,106 [1,104–1,106] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| signup | `moduleLoadedMs` | 1,032 [1,032–1,038] | 1,009 [1,008–1,009] | 1,125 [1,124–1,132] | 1,064 [1,064–1,064] | forminate-npm < RHF 1.12× |
| signup | `mountToReadyMs` | 45.7 [43.6–47.1] | 356 [354–356] | 43.3 [42.3–45.1] | 34.6 [34.6–35.3] | forminate < forminate-npm 7.78×; Formik < forminate 1.32×; RHF < forminate-npm 8.21×; Formik < forminate-npm 10.3×; Formik < RHF 1.25× |
| signup | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| signup | `renderMsToReady` | 19.9 [19.7–20.6] | 28.6 [28.3–28.7] | 15.0 [14.7–15.1] | 13.7 [12.6–14.0] | forminate < forminate-npm 1.44×; RHF < forminate 1.33×; Formik < forminate 1.45×; RHF < forminate-npm 1.91×; Formik < forminate-npm 2.09× |
| signup | `fcpMs` | 1,088 [1,088–1,092] | 1,370 [1,368–1,372] (n=4) | 1,180 [1,180–1,184] | 1,108 [1,104–1,108] | all comparable (some pairs n<5) |
| signup | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| signup | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| contact | `readyMs` | 1,090 [1,085–1,093] | 1,359 [1,359–1,366] | 1,171 [1,169–1,174] | 1,100 [1,097–1,107] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.24× |
| contact | `readyAboveBlankMs` | 317 [313–321] | 585 [585–591] | 399 [396–401] | 327 [324–334] | forminate < forminate-npm 1.84×; forminate < RHF 1.26×; RHF < forminate-npm 1.47×; Formik < forminate-npm 1.79×; Formik < RHF 1.22× |
| contact | `paintMs` | 1,099 [1,094–1,103] | 1,363 [1,362–1,370] | 1,176 [1,174–1,180] | 1,107 [1,103–1,113] | forminate < forminate-npm 1.24×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| contact | `moduleLoadedMs` | 1,039 [1,039–1,044] | 1,002 [1,001–1,008] | 1,124 [1,124–1,130] | 1,063 [1,063–1,070] | forminate-npm < RHF 1.12× |
| contact | `mountToReadyMs` | 47.1 [46.6–50.3] | 358 [357–358] | 45.3 [44.7–45.8] | 36.0 [34.7–36.6] | forminate < forminate-npm 7.59×; Formik < forminate 1.31×; RHF < forminate-npm 7.89×; Formik < forminate-npm 9.93×; Formik < RHF 1.26× |
| contact | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| contact | `renderMsToReady` | 19.4 [19.3–19.8] | 27.3 [27.1–27.3] | 15.1 [14.7–16.2] | 13.7 [13.4–13.9] | forminate < forminate-npm 1.41×; RHF < forminate 1.28×; Formik < forminate 1.42×; RHF < forminate-npm 1.81×; Formik < forminate-npm 1.99×; Formik < RHF 1.10× |
| contact | `fcpMs` | 1,100 [1,096–1,100] | 1,368 [1,368–1,376] | 1,182 [1,179–1,184] (n=4) | 1,112 [1,104–1,116] | forminate < forminate-npm 1.24×; Formik < forminate-npm 1.23× (some pairs n<5) |
| contact | `jsCssRequests` | 4 [4–4] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| contact | `jsCssRequestsBeforeReady` | 4 [4–4] | 8 [8–8] | 4 [4–4] | 4 [4–4] | – |
| shipping | `readyMs` | 1,085 [1,083–1,091] | 1,367 [1,364–1,371] | 1,175 [1,174–1,179] | 1,106 [1,105–1,107] | forminate < forminate-npm 1.26×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.24× |
| shipping | `readyAboveBlankMs` | 312 [311–318] | 592 [590–597] | 403 [401–406] | 334 [332–334] | forminate < forminate-npm 1.90×; forminate < RHF 1.29×; RHF < forminate-npm 1.47×; Formik < forminate-npm 1.78×; Formik < RHF 1.21× |
| shipping | `paintMs` | 1,095 [1,095–1,102] | 1,372 [1,369–1,376] | 1,183 [1,179–1,183] | 1,114 [1,113–1,115] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| shipping | `moduleLoadedMs` | 1,032 [1,032–1,039] | 1,001 [1,001–1,009] | 1,125 [1,124–1,131] | 1,070 [1,063–1,071] | forminate-npm < RHF 1.12× |
| shipping | `mountToReadyMs` | 51.7 [51.6–52.5] | 363 [362–363] | 48.9 [47.9–51.5] | 38.7 [36.7–38.9] | forminate < forminate-npm 7.01×; Formik < forminate 1.34×; RHF < forminate-npm 7.42×; Formik < forminate-npm 9.37×; Formik < RHF 1.26× |
| shipping | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| shipping | `renderMsToReady` | 22.1 [21.5–22.3] | 32.0 [31.9–32.7] | 16.2 [15.6–16.9] | 15.5 [14.8–15.6] | forminate < forminate-npm 1.45×; RHF < forminate 1.36×; Formik < forminate 1.43×; RHF < forminate-npm 1.98×; Formik < forminate-npm 2.06× |
| shipping | `fcpMs` | 1,100 [1,100–1,104] | 1,380 [1,380–1,384] | 1,186 [1,183–1,190] (n=4) | 1,116 [1,112–1,116] | forminate < forminate-npm 1.25×; Formik < forminate-npm 1.24× (some pairs n<5) |
| shipping | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| shipping | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| profile | `readyMs` | 1,094 [1,093–1,096] | 1,377 [1,369–1,378] | 1,188 [1,185–1,192] | 1,114 [1,113–1,121] | forminate < forminate-npm 1.26×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.24× |
| profile | `readyAboveBlankMs` | 321 [321–324] | 603 [595–603] | 415 [412–419] | 341 [340–348] | forminate < forminate-npm 1.88×; forminate < RHF 1.29×; RHF < forminate-npm 1.45×; Formik < forminate-npm 1.76×; Formik < RHF 1.22× |
| profile | `paintMs` | 1,106 [1,105–1,108] | 1,382 [1,374–1,383] | 1,194 [1,191–1,199] | 1,123 [1,121–1,130] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| profile | `moduleLoadedMs` | 1,031 [1,031–1,031] | 1,002 [1,001–1,002] | 1,124 [1,124–1,131] | 1,064 [1,063–1,070] | forminate-npm < RHF 1.12× |
| profile | `mountToReadyMs` | 62.8 [62.6–64.1] | 369 [368–376] † | 61.0 [60.7–62.5] | 49.7 [49.4–50.0] | forminate < forminate-npm 5.87×; Formik < forminate 1.26×; RHF < forminate-npm 6.04×; Formik < forminate-npm 7.42×; Formik < RHF 1.23× |
| profile | `commitsToReady` | 1 [1–1] | 3 [3–3] † | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| profile | `renderMsToReady` | 30.1 [30.1–30.2] | 32.2 [31.9–33.6] | 23.6 [23.1–24.0] | 23.4 [22.9–23.5] | RHF < forminate 1.27×; Formik < forminate 1.29×; RHF < forminate-npm 1.36×; Formik < forminate-npm 1.38× |
| profile | `fcpMs` | 1,108 [1,104–1,108] | 1,388 [1,380–1,388] | 1,200 [1,196–1,204] | 1,124 [1,124–1,132] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.24× |
| profile | `jsCssRequests` | 4 [4–4] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| profile | `jsCssRequestsBeforeReady` | 4 [4–4] | 11 [11–11] | 4 [4–4] | 4 [4–4] | – |
| conditional | `readyMs` | 1,075 [1,074–1,081] | 1,355 [1,354–1,357] | 1,171 [1,168–1,171] | 1,098 [1,098–1,098] | forminate < forminate-npm 1.26×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| conditional | `readyAboveBlankMs` | 302 [302–308] | 580 [579–583] | 398 [396–398] | 325 [325–326] | forminate < forminate-npm 1.92×; forminate < RHF 1.32×; RHF < forminate-npm 1.46×; Formik < forminate-npm 1.78×; Formik < RHF 1.22× |
| conditional | `paintMs` | 1,083 [1,082–1,088] | 1,357 [1,357–1,362] | 1,175 [1,173–1,175] | 1,104 [1,104–1,108] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.23× |
| conditional | `moduleLoadedMs` | 1,033 [1,032–1,038] | 1,006 [1,002–1,008] | 1,125 [1,124–1,125] | 1,064 [1,064–1,064] | forminate-npm < RHF 1.12× |
| conditional | `mountToReadyMs` | 41.4 [41.4–44.1] | 348 [347–350] | 45.8 [44.3–46.3] | 34.0 [33.5–34.1] | forminate < forminate-npm 8.41×; forminate < RHF 1.11×; Formik < forminate 1.22×; RHF < forminate-npm 7.61×; Formik < forminate-npm 10.2×; Formik < RHF 1.35× |
| conditional | `commitsToReady` | 1 [1–1] | 4 [4–4] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 4.00×; forminate < RHF 2.00×; RHF < forminate-npm 2.00×; Formik < forminate-npm 4.00×; Formik < RHF 2.00× |
| conditional | `renderMsToReady` | 17.3 [17.2–17.4] | 26.3 [25.1–26.3] | 14.5 [14.4–15.4] | 12.6 [12.5–12.8] | forminate < forminate-npm 1.52×; RHF < forminate 1.19×; Formik < forminate 1.37×; RHF < forminate-npm 1.81×; Formik < forminate-npm 2.09×; Formik < RHF 1.15× |
| conditional | `fcpMs` | 1,084 [1,084–1,088] | 1,080 [1,068–1,084] | 1,176 [1,176–1,178] (n=4) | 1,108 [1,104–1,112] | all comparable (some pairs n<5) |
| conditional | `jsCssRequests` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| conditional | `jsCssRequestsBeforeReady` | 4 [4–4] | 7 [7–7] | 4 [4–4] | 4 [4–4] | – |
| dependent | `readyMs` | 1,103 [1,094–1,104] | 1,384 [1,379–1,385] | 1,181 [1,179–1,188] | 1,114 [1,103–1,117] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| dependent | `readyAboveBlankMs` | 330 [322–332] | 609 [605–611] | 408 [406–415] | 341 [331–345] | forminate < forminate-npm 1.85×; forminate < RHF 1.24×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.79×; Formik < RHF 1.20× |
| dependent | `paintMs` | 1,113 [1,103–1,114] | 1,388 [1,383–1,389] | 1,186 [1,184–1,193] | 1,121 [1,113–1,125] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| dependent | `moduleLoadedMs` | 1,052 [1,046–1,052] | 1,015 [1,014–1,016] | 1,136 [1,131–1,138] | 1,077 [1,069–1,078] | forminate-npm < RHF 1.12× |
| dependent | `mountToReadyMs` | 49.5 [49.0–52.4] | 364 [363–369] | 48.2 [44.5–50.5] | 35.4 [34.3–39.5] | forminate < forminate-npm 7.34×; Formik < forminate 1.40×; RHF < forminate-npm 7.54×; Formik < forminate-npm 10.3×; Formik < RHF 1.36× |
| dependent | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| dependent | `renderMsToReady` | 21.8 [19.3–22.0] | 28.6 [27.2–33.5] | 16.0 [14.7–16.7] | 13.1 [12.0–14.1] | forminate < forminate-npm 1.31×; RHF < forminate 1.36×; Formik < forminate 1.66×; RHF < forminate-npm 1.79×; Formik < forminate-npm 2.18×; Formik < RHF 1.22× |
| dependent | `fcpMs` | 1,112 [1,100–1,116] | 1,392 [1,392–1,396] | 1,188 [1,188–1,196] | 1,120 [1,116–1,124] | forminate < forminate-npm 1.25×; RHF < forminate-npm 1.17×; Formik < forminate-npm 1.24× |
| dependent | `jsCssRequests` | 5 [5–5] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| dependent | `jsCssRequestsBeforeReady` | 5 [5–5] | 8 [8–8] | 5 [5–5] | 5 [5–5] | – |
| large (50) | `readyMs` | 1,091 [1,090–1,094] | 1,391 [1,391–1,397] | 1,205 [1,190–1,208] | 1,116 [1,110–1,116] | forminate < forminate-npm 1.27×; forminate < RHF 1.10×; RHF < forminate-npm 1.15×; Formik < forminate-npm 1.25× |
| large (50) | `readyAboveBlankMs` | 318 [317–321] | 617 [616–622] | 433 [417–435] | 343 [338–343] | forminate < forminate-npm 1.94×; forminate < RHF 1.36×; RHF < forminate-npm 1.43×; Formik < forminate-npm 1.80×; Formik < RHF 1.26× |
| large (50) | `paintMs` | 1,109 [1,109–1,110] | 1,401 [1,401–1,406] | 1,211 [1,196–1,216] | 1,132 [1,128–1,132] | forminate < forminate-npm 1.26×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.24× |
| large (50) | `moduleLoadedMs` | 1,032 [1,031–1,038] | 1,002 [1,001–1,002] | 1,125 [1,125–1,133] | 1,062 [1,061–1,066] | forminate-npm < RHF 1.12× |
| large (50) | `mountToReadyMs` | 57.5 [56.8–59.4] | 390 [389–390] | 71.8 [66.5–75.6] | 49.8 [49.2–49.8] | forminate < forminate-npm 6.77×; forminate < RHF 1.25×; Formik < forminate 1.16×; RHF < forminate-npm 5.42×; Formik < forminate-npm 7.82×; Formik < RHF 1.44× |
| large (50) | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (50) | `renderMsToReady` | 29.2 [28.9–29.6] | 64.2 [63.8–65.3] | 32.6 [29.9–35.6] | 26.0 [25.7–26.5] | forminate < forminate-npm 2.20×; forminate < RHF 1.12×; Formik < forminate 1.12×; RHF < forminate-npm 1.97×; Formik < forminate-npm 2.47×; Formik < RHF 1.25× |
| large (50) | `fcpMs` | 1,104 [1,100–1,104] | 1,412 [1,408–1,420] | 1,216 [1,200–1,220] | 1,128 [1,124–1,128] | forminate < forminate-npm 1.28×; forminate < RHF 1.10×; RHF < forminate-npm 1.16×; Formik < forminate-npm 1.25× |
| large (50) | `jsCssRequests` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (50) | `jsCssRequestsBeforeReady` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `readyMs` | 1,129 [1,128–1,131] | 1,488 [1,486–1,493] | 1,247 [1,238–1,249] | 1,152 [1,151–1,157] | forminate < forminate-npm 1.32×; forminate < RHF 1.10×; RHF < forminate-npm 1.19×; Formik < forminate-npm 1.29× |
| large (200) | `readyAboveBlankMs` | 356 [355–358] | 714 [712–718] | 474 [466–476] | 380 [378–384] | forminate < forminate-npm 2.01×; forminate < RHF 1.33×; RHF < forminate-npm 1.50×; Formik < forminate-npm 1.88×; Formik < RHF 1.25× |
| large (200) | `paintMs` | 1,165 [1,165–1,167] | 1,510 [1,509–1,515] | 1,257 [1,249–1,259] | 1,196 [1,193–1,201] | forminate < forminate-npm 1.30×; RHF < forminate-npm 1.20×; Formik < forminate-npm 1.26× |
| large (200) | `moduleLoadedMs` | 1,038 [1,038–1,039] | 1,009 [1,008–1,009] | 1,125 [1,118–1,126] | 1,067 [1,067–1,068] | forminate-npm < RHF 1.11× |
| large (200) | `mountToReadyMs` | 89.8 [89.6–92.5] | 482 [477–484] | 121 [120–123] | 85.6 [82.9–89.0] | forminate < forminate-npm 5.37×; forminate < RHF 1.35×; RHF < forminate-npm 3.97×; Formik < forminate-npm 5.63×; Formik < RHF 1.42× |
| large (200) | `commitsToReady` | 1 [1–1] | 3 [3–3] | 2 [2–2] | 1 [1–1] | forminate < forminate-npm 3.00×; forminate < RHF 2.00×; RHF < forminate-npm 1.50×; Formik < forminate-npm 3.00×; Formik < RHF 2.00× |
| large (200) | `renderMsToReady` | 53.3 [50.6–53.4] | 128 [123–128] | 66.3 [65.4–66.9] | 51.9 [51.8–55.1] | forminate < forminate-npm 2.40×; forminate < RHF 1.24×; RHF < forminate-npm 1.93×; Formik < forminate-npm 2.46×; Formik < RHF 1.28× |
| large (200) | `fcpMs` | 1,144 [1,144–1,144] | 1,528 [1,524–1,528] | 1,260 [1,252–1,264] | 1,164 [1,164–1,168] | forminate < forminate-npm 1.34×; forminate < RHF 1.10×; RHF < forminate-npm 1.21×; Formik < forminate-npm 1.31× |
| large (200) | `jsCssRequests` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |
| large (200) | `jsCssRequestsBeforeReady` | 4 [4–4] | 6 [6–6] | 4 [4–4] | 4 [4–4] | – |

</details>

<details>
<summary>Warm re-mount (6 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `firstMountReadyMs` | 5.5 [5.3–5.7] | 6.7 [6.2–7.4] | 5.7 [5.0–6.4] | 4.3 [3.7–4.4] | forminate < forminate-npm 1.23×; Formik < forminate 1.27×; Formik < forminate-npm 1.56×; Formik < RHF 1.31× |
| login | `firstMountPaintMs` | 6.8 [6.2–7.0] | 7.6 [6.8–8.5] | 6.5 [5.7–7.5] | 5.8 [5.2–6.5] | Formik < forminate-npm 1.30× |
| login | `mountReadyMs` | 4.1 [3.9–4.5] | 6.2 [6.1–6.3] | 4.8 [4.7–4.9] | 3.5 [3.3–3.8] | forminate < forminate-npm 1.51×; forminate < RHF 1.17×; Formik < forminate 1.17×; RHF < forminate-npm 1.29×; Formik < forminate-npm 1.77×; Formik < RHF 1.37× |
| login | `mountPaintMs` | 6.0 [5.9–6.2] | 7.2 [6.8–7.4] | 5.8 [5.7–6.0] | 5.3 [5.0–5.5] | forminate < forminate-npm 1.21×; Formik < forminate 1.12×; RHF < forminate-npm 1.23×; Formik < forminate-npm 1.36×; Formik < RHF 1.10× |
| login | `unmountMs` | 1.2 [1.1–1.2] | 1.1 [1.0–1.3] | 1.0 [0.90–1.0] | 1.1 [1.0–1.2] | RHF < forminate 1.20× |
| login | `mountReadyPooledMs` | 4.2 [3.8–4.7] † | 6.2 [5.6–6.7] | 4.8 [4.4–5.1] | 3.4 [3.0–3.9] † | – |
| signup | `firstMountReadyMs` | 5.6 [4.8–6.5] † | 8.1 [7.3–8.7] † | 5.4 [5.1–6.1] † | 4.0 [3.6–4.3] † | forminate < forminate-npm 1.44×; Formik < forminate 1.38×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.99×; Formik < RHF 1.33× |
| signup | `firstMountPaintMs` | 7.8 [6.5–9.6] † | 9.3 [8.2–9.8] † | 6.5 [5.9–7.4] † | 6.4 [6.0–6.9] † | RHF < forminate-npm 1.42×; Formik < forminate-npm 1.45× |
| signup | `mountReadyMs` | 4.3 [4.0–4.5] | 6.7 [6.3–6.9] | 4.7 [4.1–4.8] | 2.9 [2.6–3.3] † | forminate < forminate-npm 1.55×; Formik < forminate 1.51×; RHF < forminate-npm 1.43×; Formik < forminate-npm 2.33×; Formik < RHF 1.63× |
| signup | `mountPaintMs` | 6.5 [6.3–6.8] | 7.8 [7.1–8.3] | 6.0 [5.2–6.1] | 5.0 [4.7–5.4] † | forminate < forminate-npm 1.19×; Formik < forminate 1.29×; RHF < forminate-npm 1.30×; Formik < forminate-npm 1.53× |
| signup | `unmountMs` | 1.2 [1.2–1.2] | 1.1 [1.0–1.1] | 1 [1–1] † | 0.85 [0.80–1.0] † | RHF < forminate 1.20×; Formik < forminate 1.41× |
| signup | `mountReadyPooledMs` | 4.2 [3.5–4.8] † | 6.7 [5.8–7.8] † | 4.7 [3.8–5.4] † | 2.9 [2.1–3.3] † | – |
| contact | `firstMountReadyMs` | 4.3 [3.5–5.3] † | 7.0 [6.6–8.6] † | 5.7 [4.3–6.2] † | 3.8 [3.4–4.4] † | forminate < forminate-npm 1.65×; RHF < forminate-npm 1.24×; Formik < forminate-npm 1.87× |
| contact | `firstMountPaintMs` | 6.8 [5.9–7.1] † | 8.7 [7.3–9.9] † | 6.7 [5.5–7.9] † | 6.4 [5.7–6.7] † | forminate < forminate-npm 1.28×; Formik < forminate-npm 1.36× |
| contact | `mountReadyMs` | 4.5 [3.8–4.9] † | 7.5 [7.2–7.8] | 5.5 [4.2–5.7] † | 3.9 [3.5–4.1] † | forminate < forminate-npm 1.70×; RHF < forminate-npm 1.36×; Formik < forminate-npm 1.94×; Formik < RHF 1.42× |
| contact | `mountPaintMs` | 6.7 [6.2–7.0] † | 9.1 [8.2–9.2] | 6.3 [5.2–6.7] † | 6.3 [5.8–6.6] † | forminate < forminate-npm 1.36×; RHF < forminate-npm 1.43×; Formik < forminate-npm 1.45× |
| contact | `unmountMs` | 1.1 [1.0–1.2] † | 1.0 [0.93–1.2] | 0.95 [0.90–1.1] † | 1.0 [0.90–1.1] † | all comparable |
| contact | `mountReadyPooledMs` | 4.3 [3.4–5.3] † | 7.5 [6.5–8.2] † | 5.0 [3.8–5.9] † | 3.8 [2.6–4.5] † | – |
| shipping | `firstMountReadyMs` | 6.2 [4.0–7.0] † | 8.8 [7.4–10.6] † | 6.0 [4.8–7.5] † | 4.5 [2.7–5.1] † | forminate < forminate-npm 1.43×; Formik < forminate-npm 1.95× |
| shipping | `firstMountPaintMs` | 8.6 [6.5–9.5] † | 10.1 [8.4–11.9] † | 6.7 [6.2–9.1] † | 6.6 [4.9–8.0] † | Formik < forminate-npm 1.52× |
| shipping | `mountReadyMs` | 5.2 [4.6–5.8] † | 9.0 [8.3–9.2] | 5.9 [5.1–6.1] † | 3.5 [2.6–4.3] † | forminate < forminate-npm 1.73×; Formik < forminate 1.47×; RHF < forminate-npm 1.52×; Formik < forminate-npm 2.54×; Formik < RHF 1.66× |
| shipping | `mountPaintMs` | 7.6 [6.6–8.1] | 10.2 [9.8–10.6] | 7.5 [6.5–8.1] † | 5.5 [4.3–7.1] † | forminate < forminate-npm 1.34×; RHF < forminate-npm 1.36×; Formik < forminate-npm 1.84× |
| shipping | `unmountMs` | 1.1 [1.0–1.2] | 1.1 [1.0–1.2] | 1.1 [0.93–1.1] | 0.80 [0.60–0.97] † | Formik < forminate 1.38×; Formik < forminate-npm 1.31× |
| shipping | `mountReadyPooledMs` | 5.3 [3.5–6.2] † | 8.8 [7.4–9.6] † | 5.8 [4.5–6.7] † | 3.8 [2.0–4.8] † | – |
| profile | `firstMountReadyMs` | 7.2 [3.8–7.8] † | 8.6 [7.8–13.0] † | 6.8 [4.4–7.5] † | 5.5 [5.2–6.2] † | RHF < forminate-npm 1.26×; Formik < forminate-npm 1.55× |
| profile | `firstMountPaintMs` | 8.6 [5.3–10.1] † | 9.7 [8.7–14.8] † | 7.9 [5.6–8.8] † | 7.7 [6.9–8.8] † | all comparable |
| profile | `mountReadyMs` | 6.3 [5.5–6.4] † | 7.3 [7.0–8.7] | 6.1 [4.2–6.6] † | 5.5 [4.7–5.8] † | forminate < forminate-npm 1.18×; RHF < forminate-npm 1.21×; Formik < forminate-npm 1.32× |
| profile | `mountPaintMs` | 7.7 [7.4–8.4] † | 8.5 [8.1–10.1] | 7.3 [5.1–8.2] † | 7.5 [7.1–8.0] † | Formik < forminate-npm 1.14× |
| profile | `unmountMs` | 1.2 [1.1–1.4] † | 1.3 [1.2–1.4] † | 1.1 [0.70–1.2] † | 1.3 [1.2–1.4] † | all comparable |
| profile | `mountReadyPooledMs` | 6.1 [4.0–7.0] † | 7.8 [6.9–9.5] † | 6.1 [2.9–7.3] † | 5.3 [4.1–6.0] † | – |
| conditional | `firstMountReadyMs` | 3.9 [2.1–6.0] † | 7.8 [7.0–8.7] † | 6.6 [3.1–7.0] † | 3.8 [2.4–4.8] † | forminate < forminate-npm 2.03×; RHF < forminate-npm 1.18×; Formik < forminate-npm 2.08× |
| conditional | `firstMountPaintMs` | 5.6 [3.3–8.5] † | 9.1 [8.1–10.2] † | 8.1 [3.8–8.3] † | 5.8 [4.9–7.5] † | Formik < forminate-npm 1.56× |
| conditional | `mountReadyMs` | 3.6 [2.6–4.5] † | 6.3 [5.8–7.0] | 4.3 [3.4–5.0] † | 3.1 [3.0–3.3] | forminate < forminate-npm 1.74×; RHF < forminate-npm 1.46×; Formik < forminate-npm 2.05×; Formik < RHF 1.40× |
| conditional | `mountPaintMs` | 6.2 [4.2–6.8] † | 7.5 [6.9–8.4] | 5.5 [4.2–6.1] † | 5.2 [5.1–5.3] | forminate < forminate-npm 1.21×; RHF < forminate-npm 1.35×; Formik < forminate-npm 1.44× |
| conditional | `unmountMs` | 1.0 [0.68–1.2] † | 1.1 [1.0–1.3] | 0.95 [0.90–1.1] † | 1.0 [0.82–1.1] | all comparable |
| conditional | `mountReadyPooledMs` | 4.0 [2.5–4.9] † | 6.3 [5.0–7.3] † | 4.7 [2.7–5.4] † | 3.2 [2.7–3.8] † | – |
| dependent | `firstMountReadyMs` | 5.6 [5.3–6.1] | 8.1 [7.8–8.4] | 5.7 [5.4–6.3] † | 3.8 [1.8–4.8] † | forminate < forminate-npm 1.45×; Formik < forminate 1.49×; RHF < forminate-npm 1.42×; Formik < forminate-npm 2.16×; Formik < RHF 1.52× |
| dependent | `firstMountPaintMs` | 8.0 [7.0–8.4] | 9.6 [9.3–10.1] | 7.3 [6.4–7.8] † | 6.0 [2.9–6.4] † | forminate < forminate-npm 1.20×; Formik < forminate 1.32×; RHF < forminate-npm 1.31×; Formik < forminate-npm 1.59×; Formik < RHF 1.21× |
| dependent | `mountReadyMs` | 4.6 [3.9–5.1] | 6.3 [5.6–6.8] | 5.0 [4.7–5.3] | 3.6 [3.2–3.9] | forminate < forminate-npm 1.37×; RHF < forminate-npm 1.26×; Formik < forminate-npm 1.73×; Formik < RHF 1.37× |
| dependent | `mountPaintMs` | 6.8 [6.3–7.5] | 7.7 [7.0–8.4] | 6.2 [5.8–6.4] | 5.5 [5.0–5.8] | Formik < forminate 1.23×; RHF < forminate-npm 1.23×; Formik < forminate-npm 1.38×; Formik < RHF 1.12× |
| dependent | `unmountMs` | 1.1 [1.1–1.2] | 1.0 [0.90–1.1] | 1.0 [0.90–1.0] | 1.0 [0.90–1.0] † | all comparable |
| dependent | `mountReadyPooledMs` | 4.6 [3.4–5.2] † | 6.3 [4.8–7.1] † | 5.0 [4.2–5.5] † | 3.8 [2.7–4.1] † | – |
| large (50) | `firstMountReadyMs` | 8.1 [6.8–9.2] † | 13.9 [13.1–17.2] † | 11.4 [8.9–12.8] † | 7.7 [4.5–8.2] † | forminate < forminate-npm 1.73×; RHF < forminate-npm 1.22×; Formik < forminate-npm 1.82×; Formik < RHF 1.49× |
| large (50) | `firstMountPaintMs` | 11.9 [10.5–12.4] | 16.2 [14.8–19.1] † | 12.8 [9.9–14.7] † | 12.3 [8.7–12.6] † | forminate < forminate-npm 1.36×; RHF < forminate-npm 1.27×; Formik < forminate-npm 1.32× |
| large (50) | `mountReadyMs` | 8.2 [7.7–9.0] | 14.3 [13.1–14.7] | 10.4 [8.8–10.7] | 7.2 [7.0–7.5] † | forminate < forminate-npm 1.75×; Formik < forminate 1.14×; RHF < forminate-npm 1.38×; Formik < forminate-npm 2.00×; Formik < RHF 1.46× |
| large (50) | `mountPaintMs` | 11.9 [10.3–13.5] | 15.9 [15.2–16.7] | 11.8 [9.9–12.1] | 12.2 [11.3–13.0] | forminate < forminate-npm 1.34×; RHF < forminate-npm 1.35×; Formik < forminate-npm 1.31× |
| large (50) | `unmountMs` | 1.5 [1.4–1.6] | 1.6 [1.5–1.7] | 1.3 [1.2–1.3] | 1.3 [1.1–1.4] † | RHF < forminate 1.15×; Formik < forminate 1.15×; RHF < forminate-npm 1.23×; Formik < forminate-npm 1.23× |
| large (50) | `mountReadyPooledMs` | 8.6 [7.1–9.9] † | 14.3 [11.8–16.4] † | 9.6 [7.5–11.5] † | 7.2 [6.0–8.2] † | – |
| large (200) | `firstMountReadyMs` | 17.6 [14.0–19.5] † | 31.4 [29.7–35.6] | 20.3 [19.2–23.1] † | 15.7 [14.8–16.7] † | forminate < forminate-npm 1.78×; RHF < forminate-npm 1.55×; Formik < forminate-npm 2.01×; Formik < RHF 1.29× |
| large (200) | `firstMountPaintMs` | 24.4 [21.8–26.6] | 37.8 [34.2–42.2] | 21.9 [21.0–25.1] † | 24.6 [23.8–26.2] † | forminate < forminate-npm 1.55×; RHF < forminate-npm 1.72×; Formik < forminate-npm 1.54× |
| large (200) | `mountReadyMs` | 8.7 [8.4–8.9] | 22.6 [21.9–23.0] | 11.9 [11.6–12.4] | 8.4 [8.2–8.6] | forminate < forminate-npm 2.60×; forminate < RHF 1.37×; RHF < forminate-npm 1.90×; Formik < forminate-npm 2.69×; Formik < RHF 1.42× |
| large (200) | `mountPaintMs` | 14.9 [14.6–15.2] | 26.4 [25.6–27.2] | 13.6 [13.2–13.9] | 17.6 [17.2–17.7] | forminate < forminate-npm 1.77×; forminate < Formik 1.17×; RHF < forminate-npm 1.94×; Formik < forminate-npm 1.50×; RHF < Formik 1.29× |
| large (200) | `unmountMs` | 3.0 [2.9–3.2] | 2.1 [2.0–2.5] | 1.9 [1.6–2.3] † | 1.7 [1.4–2.1] † | forminate-npm < forminate 1.42×; RHF < forminate 1.56×; Formik < forminate 1.79× |
| large (200) | `mountReadyPooledMs` | 8.7 [8.1–9.8] | 22.7 [21.0–24.4] | 11.8 [11.1–12.9] | 8.3 [7.7–9.1] | – |

</details>

<details>
<summary>Typing, CPU 1× (14 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `keyLatencyMedianMs` | 4.3 [4.2–4.5] | 5.4 [5.0–5.6] † | 3.0 [2.8–3.0] | 6.4 [6.3–6.6] † | forminate < forminate-npm 1.26×; RHF < forminate 1.44×; forminate < Formik 1.50×; RHF < forminate-npm 1.81×; forminate-npm < Formik 1.19×; RHF < Formik 2.15× |
| login | `keyLatencyP95Ms` | 5.4 [5.2–6.0] | 6.9 [6.3–6.9] † | 3.8 [3.6–4.0] | 8.7 [8.1–9.6] | forminate < forminate-npm 1.27×; RHF < forminate 1.44×; forminate < Formik 1.62×; RHF < forminate-npm 1.83×; forminate-npm < Formik 1.27×; RHF < Formik 2.33× |
| login | `keyInputTaskMedianMs` | 4.2 [4.1–4.4] | 5.4 [5.0–5.6] † | 3.0 [2.8–3.0] | 6.3 [6.3–6.6] † | forminate < forminate-npm 1.28×; RHF < forminate 1.41×; forminate < Formik 1.51×; RHF < forminate-npm 1.81×; forminate-npm < Formik 1.18×; RHF < Formik 2.13× |
| login | `commits` | 19 [19–19] | 19 [19–19] | 0 [0–0] | 38 [38–38] | RHF < forminate 0 vs 19; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 19; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 38 |
| login | `renderMs` | 3.1 [3.0–3.6] | 18.3 [15.8–19.4] † | 0 [0–0] | 11.1 [10.6–11.6] | forminate < forminate-npm 5.89×; RHF < forminate 0 vs 3.1; forminate < Formik 3.58×; RHF < forminate-npm 0 vs 18.3; Formik < forminate-npm 1.64×; RHF < Formik 0 vs 11.1 |
| login | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 16 [4–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| login | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 2.0 [0.50–2.0] † | forminate < Formik 0 vs 2; forminate-npm < Formik 0 vs 2; RHF < Formik 0 vs 2 |
| login | `taskMs` | 108 [90.5–110] | 123 [110–137] † | 86.9 [79.0–91.6] | 147 [141–153] | forminate < forminate-npm 1.14×; forminate < Formik 1.37×; RHF < forminate-npm 1.41×; forminate-npm < Formik 1.20×; RHF < Formik 1.70× |
| login | `scriptMs` | 38.8 [34.2–40.8] | 55.5 [48.8–60.1] † | 14.4 [12.5–14.8] | 76.9 [75.2–80.3] | forminate < forminate-npm 1.43×; RHF < forminate 2.69×; forminate < Formik 1.98×; RHF < forminate-npm 3.85×; forminate-npm < Formik 1.39×; RHF < Formik 5.33× |
| login | `layoutMs` | 3.3 [3.0–3.4] | 3.3 [2.9–3.5] † | 3.4 [3.3–3.5] | 3.3 [3.1–3.4] | all comparable |
| login | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| login | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keyLatencyPooledMs` | 4.3 [3.5–4.8] † | 5.4 [3.3–6.0] † | 3.0 [2.6–3.3] † | 6.4 [5.8–7.1] † | – |
| signup | `keyLatencyMedianMs` | 4.6 [4.5–4.8] | 5.9 [5.7–6.0] | 3.2 [3.1–3.2] | 7.2 [6.9–7.3] | forminate < forminate-npm 1.28×; RHF < forminate 1.45×; forminate < Formik 1.56×; RHF < forminate-npm 1.84×; forminate-npm < Formik 1.23×; RHF < Formik 2.26× |
| signup | `keyLatencyP95Ms` | 5.7 [5.5–5.9] | 7.4 [6.9–7.7] | 3.9 [3.7–4.2] | 9.5 [9.4–9.7] | forminate < forminate-npm 1.29×; RHF < forminate 1.47×; forminate < Formik 1.66×; RHF < forminate-npm 1.90×; forminate-npm < Formik 1.29×; RHF < Formik 2.45× |
| signup | `keyInputTaskMedianMs` | 4.6 [4.5–4.7] | 5.8 [5.7–5.9] | 3.2 [3.1–3.2] | 7.1 [6.9–7.3] | forminate < forminate-npm 1.27×; RHF < forminate 1.44×; forminate < Formik 1.55×; RHF < forminate-npm 1.82×; forminate-npm < Formik 1.22×; RHF < Formik 2.23× |
| signup | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| signup | `renderMs` | 3.2 [2.7–3.6] | 21.9 [20.2–23.1] | 0 [0–0] | 13.5 [13.2–14.1] | forminate < forminate-npm 6.83×; RHF < forminate 0 vs 3.2; forminate < Formik 4.22×; RHF < forminate-npm 0 vs 21.9; Formik < forminate-npm 1.62×; RHF < Formik 0 vs 13.5 |
| signup | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] † | 0 [0–0] | 0 [0–16] † | all comparable |
| signup | `eventTimingOver16` | 0 [0–0] | 0 [0–0] † | 0 [0–0] | 0 [0–2] † | all comparable |
| signup | `taskMs` | 111 [106–120] | 137 [134–141] | 87.2 [82.0–92.0] | 161 [154–163] | forminate < forminate-npm 1.23×; RHF < forminate 1.28×; forminate < Formik 1.44×; RHF < forminate-npm 1.57×; forminate-npm < Formik 1.17×; RHF < Formik 1.84× |
| signup | `scriptMs` | 41.5 [40.1–44.2] | 62.7 [61.5–67.4] | 14.1 [13.6–14.7] | 89.2 [88.2–90.4] | forminate < forminate-npm 1.51×; RHF < forminate 2.94×; forminate < Formik 2.15×; RHF < forminate-npm 4.44×; forminate-npm < Formik 1.42×; RHF < Formik 6.31× |
| signup | `layoutMs` | 3.5 [3.4–3.6] | 3.6 [3.4–3.7] | 3.6 [3.5–3.7] | 3.6 [3.4–3.6] | all comparable |
| signup | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| signup | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keyLatencyPooledMs` | 4.7 [4.1–5.1] † | 5.8 [5.2–6.4] † | 3.2 [2.8–3.4] † | 7.1 [6.4–7.9] † | – |
| contact | `keyLatencyMedianMs` | 4.9 [4.8–4.9] | 6.5 [6.5–6.6] | 3.3 [3.2–3.4] | 7.1 [7.0–7.2] | forminate < forminate-npm 1.34×; RHF < forminate 1.49×; forminate < Formik 1.46×; RHF < forminate-npm 2.00×; RHF < Formik 2.17× |
| contact | `keyLatencyP95Ms` | 5.8 [5.5–6.0] | 7.7 [7.5–8.0] | 4.0 [3.9–4.1] | 8.9 [8.7–9.0] | forminate < forminate-npm 1.32×; RHF < forminate 1.47×; forminate < Formik 1.53×; RHF < forminate-npm 1.94×; forminate-npm < Formik 1.16×; RHF < Formik 2.26× |
| contact | `keyInputTaskMedianMs` | 4.8 [4.8–4.9] | 6.5 [6.4–6.6] | 3.3 [3.2–3.4] | 7.0 [6.9–7.1] | forminate < forminate-npm 1.36×; RHF < forminate 1.47×; forminate < Formik 1.46×; RHF < forminate-npm 1.99×; RHF < Formik 2.15× |
| contact | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| contact | `renderMs` | 3.6 [3.3–3.8] | 29.0 [28.5–29.9] | 0 [0–0] | 13.2 [12.9–13.6] | forminate < forminate-npm 8.06×; RHF < forminate 0 vs 3.6; forminate < Formik 3.67×; RHF < forminate-npm 0 vs 29; Formik < forminate-npm 2.20×; RHF < Formik 0 vs 13.2 |
| contact | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 8 [0–16] † | all comparable |
| contact | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 1 [0–2] † | all comparable |
| contact | `taskMs` | 121 [117–124] | 146 [142–147] | 96.6 [92.8–97.8] | 159 [154–163] | forminate < forminate-npm 1.20×; RHF < forminate 1.26×; forminate < Formik 1.31×; RHF < forminate-npm 1.51×; RHF < Formik 1.64× |
| contact | `scriptMs` | 44.9 [44.1–45.1] | 75.8 [73.5–76.9] | 15.5 [14.8–15.9] | 86.1 [85.3–88.6] | forminate < forminate-npm 1.69×; RHF < forminate 2.89×; forminate < Formik 1.92×; RHF < forminate-npm 4.88×; forminate-npm < Formik 1.14×; RHF < Formik 5.55× |
| contact | `layoutMs` | 4.0 [3.9–4.1] | 4.0 [3.9–4.1] | 3.9 [3.8–4.0] | 3.7 [3.7–3.9] | all comparable |
| contact | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| contact | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keyLatencyPooledMs` | 4.9 [4.6–5.2] | 6.5 [6.1–7.1] † | 3.3 [3.1–3.6] † | 7.1 [6.5–7.8] † | – |
| shipping | `keyLatencyMedianMs` | 5.0 [5.0–5.1] † | 7.1 [7.1–7.2] | 3.5 [3.4–3.5] | 8.2 [8.0–8.4] | forminate < forminate-npm 1.41×; RHF < forminate 1.44×; forminate < Formik 1.62×; RHF < forminate-npm 2.04×; forminate-npm < Formik 1.15×; RHF < Formik 2.34× |
| shipping | `keyLatencyP95Ms` | 5.9 [5.8–6.1] | 8.6 [8.4–9.0] | 4.1 [4.0–4.3] | 10.5 [10.1–10.7] | forminate < forminate-npm 1.45×; RHF < forminate 1.44×; forminate < Formik 1.78×; RHF < forminate-npm 2.09×; forminate-npm < Formik 1.23×; RHF < Formik 2.56× |
| shipping | `keyInputTaskMedianMs` | 5.0 [4.9–5.1] † | 7.1 [7.0–7.2] | 3.5 [3.4–3.5] | 8.2 [8.0–8.3] | forminate < forminate-npm 1.42×; RHF < forminate 1.43×; forminate < Formik 1.63×; RHF < forminate-npm 2.02×; forminate-npm < Formik 1.15×; RHF < Formik 2.33× |
| shipping | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| shipping | `renderMs` | 3.2 [2.9–3.5] † | 31.7 [31.1–32.3] | 0 [0–0] | 16.4 [16.1–16.9] | forminate < forminate-npm 9.91×; RHF < forminate 0 vs 3.2; forminate < Formik 5.13×; RHF < forminate-npm 0 vs 31.7; Formik < forminate-npm 1.93×; RHF < Formik 0 vs 16.4 |
| shipping | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 16 [16–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| shipping | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 2.5 [2.0–3.8] † | forminate < Formik 0 vs 2.5; forminate-npm < Formik 0 vs 2.5; RHF < Formik 0 vs 2.5 |
| shipping | `taskMs` | 124 [116–126] | 158 [156–162] | 99.3 [97.0–101] | 175 [170–185] | forminate < forminate-npm 1.27×; RHF < forminate 1.25×; forminate < Formik 1.42×; RHF < forminate-npm 1.59×; forminate-npm < Formik 1.11×; RHF < Formik 1.77× |
| shipping | `scriptMs` | 45.8 [43.3–46.9] | 83.2 [81.4–85.2] | 14.8 [14.4–15.2] | 105 [103–108] | forminate < forminate-npm 1.82×; RHF < forminate 3.09×; forminate < Formik 2.30×; RHF < forminate-npm 5.62×; forminate-npm < Formik 1.27×; RHF < Formik 7.11× |
| shipping | `layoutMs` | 4.1 [4.1–4.4] | 4.3 [4.1–4.3] | 4.1 [3.9–4.1] | 4.1 [4.0–4.2] | all comparable |
| shipping | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| shipping | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keyLatencyPooledMs` | 5.0 [4.7–5.4] † | 7.1 [6.5–7.7] | 3.5 [3.3–3.7] † | 8.2 [7.5–9.0] † | – |
| profile | `keyLatencyMedianMs` | 5.0 [5.0–5.0] | 8.1 [7.8–8.2] | 3.4 [3.4–3.5] | 7.9 [7.9–8.0] | forminate < forminate-npm 1.61×; RHF < forminate 1.47×; forminate < Formik 1.58×; RHF < forminate-npm 2.37×; RHF < Formik 2.33× |
| profile | `keyLatencyP95Ms` | 5.9 [5.7–6.0] | 9.5 [9.2–9.5] | 4.1 [3.9–4.4] | 10.6 [10.5–11.1] | forminate < forminate-npm 1.60×; RHF < forminate 1.44×; forminate < Formik 1.79×; RHF < forminate-npm 2.31×; forminate-npm < Formik 1.12×; RHF < Formik 2.59× |
| profile | `keyInputTaskMedianMs` | 4.9 [4.9–5.0] | 8.0 [7.8–8.1] | 3.4 [3.4–3.5] | 7.9 [7.8–7.9] | forminate < forminate-npm 1.63×; RHF < forminate 1.44×; forminate < Formik 1.61×; RHF < forminate-npm 2.35×; RHF < Formik 2.32× |
| profile | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| profile | `renderMs` | 3.8 [3.4–4.0] | 46.9 [45.4–48.6] | 0 [0–0] | 19.1 [18.8–19.7] | forminate < forminate-npm 12.5×; RHF < forminate 0 vs 3.8; forminate < Formik 5.09×; RHF < forminate-npm 0 vs 46.9; Formik < forminate-npm 2.45×; RHF < Formik 0 vs 19.1 |
| profile | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 16 [4–16] † | forminate < Formik 0 vs 16; forminate-npm < Formik 0 vs 16; RHF < Formik 0 vs 16 |
| profile | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4.0 [0.50–4.0] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| profile | `taskMs` | 120 [119–126] | 169 [164–177] | 99.1 [93.9–101] | 173 [169–175] | forminate < forminate-npm 1.41×; RHF < forminate 1.21×; forminate < Formik 1.44×; RHF < forminate-npm 1.71×; RHF < Formik 1.75× |
| profile | `scriptMs` | 44.4 [43.1–45.8] | 101 [97.4–103] | 15.2 [15.0–15.5] | 104 [103–104] | forminate < forminate-npm 2.28×; RHF < forminate 2.92×; forminate < Formik 2.33×; RHF < forminate-npm 6.65×; RHF < Formik 6.80× |
| profile | `layoutMs` | 4.0 [3.9–4.2] | 4.2 [4.0–4.2] | 4.1 [4.0–4.3] | 4.0 [4.0–4.0] | all comparable |
| profile | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| profile | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keyLatencyPooledMs` | 5.0 [4.7–5.3] | 8.0 [7.4–8.6] | 3.4 [3.2–3.7] | 7.9 [7.4–8.4] † | – |
| conditional | `keyLatencyMedianMs` | 4.7 [4.6–4.8] | 6.2 [6.1–6.2] | 3.1 [3.1–3.2] | 7.0 [6.8–7.2] † | forminate < forminate-npm 1.31×; RHF < forminate 1.52×; forminate < Formik 1.49×; RHF < forminate-npm 1.98×; forminate-npm < Formik 1.14×; RHF < Formik 2.26× |
| conditional | `keyLatencyP95Ms` | 5.6 [5.4–5.6] | 7.4 [7.3–7.7] | 3.8 [3.7–4.0] | 9.1 [8.9–9.8] | forminate < forminate-npm 1.34×; RHF < forminate 1.46×; forminate < Formik 1.64×; RHF < forminate-npm 1.96×; forminate-npm < Formik 1.23×; RHF < Formik 2.40× |
| conditional | `keyInputTaskMedianMs` | 4.6 [4.5–4.7] | 6.0 [6.0–6.1] | 3.1 [3.0–3.1] | 6.9 [6.8–7.2] † | forminate < forminate-npm 1.31×; RHF < forminate 1.49×; forminate < Formik 1.50×; RHF < forminate-npm 1.95×; forminate-npm < Formik 1.15×; RHF < Formik 2.23× |
| conditional | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| conditional | `renderMs` | 3.3 [2.9–4.0] | 23.3 [23.0–23.7] | 0 [0–0] | 15.9 [14.6–16.8] | forminate < forminate-npm 7.06×; RHF < forminate 0 vs 3.3; forminate < Formik 4.83×; RHF < forminate-npm 0 vs 23.3; Formik < forminate-npm 1.46×; RHF < Formik 0 vs 15.9 |
| conditional | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 8 [0–16] † | all comparable |
| conditional | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 1.0 [0–3.5] † | all comparable |
| conditional | `taskMs` | 112 [109–118] | 138 [133–144] | 91.2 [89.4–94.8] | 153 [150–164] | forminate < forminate-npm 1.23×; RHF < forminate 1.22×; forminate < Formik 1.37×; RHF < forminate-npm 1.51×; forminate-npm < Formik 1.11×; RHF < Formik 1.68× |
| conditional | `scriptMs` | 42.9 [39.8–44.9] | 70.0 [68.3–71.4] | 14.3 [14.1–15.0] | 86.0 [82.7–92.5] | forminate < forminate-npm 1.63×; RHF < forminate 3.00×; forminate < Formik 2.00×; RHF < forminate-npm 4.88×; forminate-npm < Formik 1.23×; RHF < Formik 6.01× |
| conditional | `layoutMs` | 3.5 [3.2–3.6] | 3.5 [3.4–3.5] | 3.5 [3.4–3.6] | 3.5 [3.1–3.6] | all comparable |
| conditional | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| conditional | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keyLatencyPooledMs` | 4.7 [4.4–5.0] † | 6.2 [5.7–6.6] † | 3.1 [2.9–3.4] † | 7.0 [6.4–7.7] † | – |
| dependent | `keyLatencyMedianMs` | 4.8 [4.7–4.9] | 6.3 [6.2–6.4] | 3.2 [3.1–3.2] | 7.1 [7.0–7.2] | forminate < forminate-npm 1.33×; RHF < forminate 1.48×; forminate < Formik 1.49×; RHF < forminate-npm 1.97×; forminate-npm < Formik 1.12×; RHF < Formik 2.21× |
| dependent | `keyLatencyP95Ms` | 6.2 [5.9–6.2] | 7.7 [7.5–7.8] | 4.1 [3.9–4.3] | 9.0 [8.7–9.3] | forminate < forminate-npm 1.25×; RHF < forminate 1.52×; forminate < Formik 1.46×; RHF < forminate-npm 1.91×; forminate-npm < Formik 1.16×; RHF < Formik 2.22× |
| dependent | `keyInputTaskMedianMs` | 4.7 [4.6–4.8] | 6.3 [6.1–6.4] | 3.1 [3.1–3.2] | 7.0 [7.0–7.2] | forminate < forminate-npm 1.34×; RHF < forminate 1.48×; forminate < Formik 1.51×; RHF < forminate-npm 1.98×; forminate-npm < Formik 1.13×; RHF < Formik 2.24× |
| dependent | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| dependent | `renderMs` | 4.3 [4.0–4.4] | 28.2 [27.6–28.9] | 0 [0–0] | 13.4 [12.9–14.1] | forminate < forminate-npm 6.63×; RHF < forminate 0 vs 4.3; forminate < Formik 3.17×; RHF < forminate-npm 0 vs 28.2; Formik < forminate-npm 2.10×; RHF < Formik 0 vs 13.4 |
| dependent | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–16] † | all comparable |
| dependent | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–2.8] † | all comparable |
| dependent | `taskMs` | 116 [112–123] | 140 [136–143] | 92.5 [88.2–95.1] | 151 [148–155] | forminate < forminate-npm 1.20×; RHF < forminate 1.26×; forminate < Formik 1.30×; RHF < forminate-npm 1.51×; RHF < Formik 1.64× |
| dependent | `scriptMs` | 44.3 [42.3–46.2] | 72.8 [70.7–74.6] | 13.9 [13.6–14.8] | 85.8 [82.1–86.4] | forminate < forminate-npm 1.64×; RHF < forminate 3.18×; forminate < Formik 1.94×; RHF < forminate-npm 5.22×; forminate-npm < Formik 1.18×; RHF < Formik 6.15× |
| dependent | `layoutMs` | 3.9 [3.8–3.9] | 3.9 [3.8–4.0] | 3.9 [3.8–3.9] | 3.8 [3.7–3.8] | all comparable |
| dependent | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| dependent | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keyLatencyPooledMs` | 4.8 [4.4–5.2] † | 6.3 [5.7–6.8] † | 3.1 [2.9–3.4] † | 7.0 [6.5–7.6] † | – |
| large (50) | `keyLatencyMedianMs` | 6.0 [5.8–6.2] | 9.7 [9.6–10.0] | 4.5 [4.3–4.6] | 12.3 [12.1–12.5] | forminate < forminate-npm 1.63×; RHF < forminate 1.31×; forminate < Formik 2.06×; RHF < forminate-npm 2.15×; forminate-npm < Formik 1.26×; RHF < Formik 2.71× |
| large (50) | `keyLatencyP95Ms` | 6.9 [6.9–7.3] | 12.2 [11.6–13.3] | 5.7 [5.4–5.7] | 15.8 [14.7–17.1] | forminate < forminate-npm 1.76×; RHF < forminate 1.23×; forminate < Formik 2.28×; RHF < forminate-npm 2.16×; forminate-npm < Formik 1.29×; RHF < Formik 2.79× |
| large (50) | `keyInputTaskMedianMs` | 5.9 [5.8–6.2] | 9.7 [9.6–10.0] | 4.5 [4.3–4.6] | 12.2 [12.0–12.5] | forminate < forminate-npm 1.64×; RHF < forminate 1.32×; forminate < Formik 2.08×; RHF < forminate-npm 2.17×; forminate-npm < Formik 1.26×; RHF < Formik 2.74× |
| large (50) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (50) | `renderMs` | 3.3 [2.9–3.5] | 52.2 [49.0–54.8] | 0 [0–0] | 25.1 [24.0–26.9] | forminate < forminate-npm 16.1×; RHF < forminate 0 vs 3.3; forminate < Formik 7.71×; RHF < forminate-npm 0 vs 52.2; Formik < forminate-npm 2.08×; RHF < Formik 0 vs 25.1 |
| large (50) | `eventTimingMaxMs` | 0 [0–0] | 16 [16–16] † | 0 [0–0] | 16 [16–22] † | forminate < forminate-npm 0 vs 16; forminate < Formik 0 vs 16; RHF < forminate-npm 0 vs 16; RHF < Formik 0 vs 16 |
| large (50) | `eventTimingOver16` | 0 [0–0] | 4.0 [2.0–10.3] † | 0 [0–0] | 35.5 [30.8–40.8] | forminate < forminate-npm 0 vs 4; forminate < Formik 0 vs 35.5; RHF < forminate-npm 0 vs 4; forminate-npm < Formik 8.88×; RHF < Formik 0 vs 35.5 |
| large (50) | `taskMs` | 141 [128–144] | 209 [195–212] | 113 [111–117] | 253 [245–259] | forminate < forminate-npm 1.47×; RHF < forminate 1.25×; forminate < Formik 1.79×; RHF < forminate-npm 1.85×; forminate-npm < Formik 1.22×; RHF < Formik 2.24× |
| large (50) | `scriptMs` | 42.4 [40.3–45.1] | 123 [116–128] | 14.5 [13.9–15.1] | 179 [174–185] | forminate < forminate-npm 2.91×; RHF < forminate 2.93×; forminate < Formik 4.21×; RHF < forminate-npm 8.53×; forminate-npm < Formik 1.45×; RHF < Formik 12.4× |
| large (50) | `layoutMs` | 4.4 [4.0–4.6] | 4.5 [4.2–4.8] | 4.7 [4.6–5.1] | 4.8 [4.6–5.0] | all comparable |
| large (50) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (50) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keyLatencyPooledMs` | 6.1 [5.4–6.4] † | 9.7 [8.3–10.8] † | 4.5 [4.2–4.8] † | 12.3 [11.2–13.3] † | – |
| large (200) | `keyLatencyMedianMs` | 9.5 [5.5–9.7] † | 15.8 [15.6–16.1] | 8.2 [8.0–8.2] † | 19.1 [16.3–21.6] | forminate < forminate-npm 1.67×; forminate < Formik 2.02×; RHF < forminate-npm 1.95×; forminate-npm < Formik 1.21×; RHF < Formik 2.34× |
| large (200) | `keyLatencyP95Ms` | 10.8 [7.1–10.9] † | 19.5 [17.5–21.7] | 9.2 [8.8–9.3] † | 25.4 [24.5–26.5] | forminate < forminate-npm 1.81×; forminate < Formik 2.36×; RHF < forminate-npm 2.13×; forminate-npm < Formik 1.30×; RHF < Formik 2.77× |
| large (200) | `keyInputTaskMedianMs` | 9.4 [5.5–9.7] † | 15.8 [15.6–16.0] | 8.1 [8.0–8.2] † | 19.1 [16.3–21.6] | forminate < forminate-npm 1.67×; forminate < Formik 2.02×; RHF < forminate-npm 1.96×; forminate-npm < Formik 1.21×; RHF < Formik 2.36× |
| large (200) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (200) | `renderMs` | 3.5 [1.7–3.8] † | 129 [118–131] † | 0 [0–0] | 41.0 [40.1–43.8] | forminate < forminate-npm 36.2×; RHF < forminate 0 vs 3.5; forminate < Formik 11.5×; RHF < forminate-npm 0 vs 129; Formik < forminate-npm 3.13×; RHF < Formik 0 vs 41 |
| large (200) | `eventTimingMaxMs` | 0 [0–0] | 20 [16–24] † | 0 [0–0] | 32 [26–32] | forminate < forminate-npm 0 vs 20; forminate < Formik 0 vs 32; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 1.60×; RHF < Formik 0 vs 32 |
| large (200) | `eventTimingOver16` | 0 [0–0] | 63.0 [57.5–65.8] † | 0 [0–0] | 80 [80–80] | forminate < forminate-npm 0 vs 63; forminate < Formik 0 vs 80; RHF < forminate-npm 0 vs 63; forminate-npm < Formik 1.27×; RHF < Formik 0 vs 80 |
| large (200) | `taskMs` | 201 [124–209] † | 335 [311–342] | 185 [177–192] † | 412 [358–442] | forminate < forminate-npm 1.66×; forminate < Formik 2.05×; RHF < forminate-npm 1.81×; forminate-npm < Formik 1.23×; RHF < Formik 2.22× |
| large (200) | `scriptMs` | 50.3 [28.9–53.9] † | 223 [209–228] | 16.9 [16.4–17.6] † | 282 [246–310] | forminate < forminate-npm 4.43×; RHF < forminate 2.99×; forminate < Formik 5.61×; RHF < forminate-npm 13.2×; forminate-npm < Formik 1.27×; RHF < Formik 16.7× |
| large (200) | `layoutMs` | 6.6 [3.8–7.0] † | 7.2 [6.8–7.6] † | 9.5 [9.1–9.6] † | 7.5 [4.0–9.3] † | forminate < RHF 1.44×; forminate-npm < RHF 1.31× |
| large (200) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (200) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keyLatencyPooledMs` | 8.8 [4.5–10.0] † | 15.6 [12.5–16.8] † | 8.0 [6.5–8.4] † | 19.8 [15.8–22.1] † | – |

</details>

<details>
<summary>Typing, CPU 4× (14 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `keyLatencyMedianMs` | 5.6 [5.2–6.2] | 7.0 [6.7–7.8] | 3.5 [3.4–4.0] | 8.0 [7.9–8.1] | forminate < forminate-npm 1.24×; RHF < forminate 1.62×; forminate < Formik 1.43×; RHF < forminate-npm 2.01×; forminate-npm < Formik 1.15×; RHF < Formik 2.32× |
| login | `keyLatencyP95Ms` | 7.6 [6.8–7.9] | 8.8 [8.8–9.7] | 5.0 [4.7–5.0] | 11.8 [11.7–15.0] | forminate < forminate-npm 1.16×; RHF < forminate 1.53×; forminate < Formik 1.55×; RHF < forminate-npm 1.78×; forminate-npm < Formik 1.34×; RHF < Formik 2.37× |
| login | `keyInputTaskMedianMs` | 5.5 [5.2–6.2] | 7.0 [6.7–7.8] | 3.4 [3.4–4.0] | 7.8 [7.8–8.1] | forminate < forminate-npm 1.25×; RHF < forminate 1.63×; forminate < Formik 1.41×; RHF < forminate-npm 2.04×; RHF < Formik 2.31× |
| login | `commits` | 19 [19–19] | 19 [19–19] | 0 [0–0] | 38 [38–38] | RHF < forminate 0 vs 19; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 19; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 38 |
| login | `renderMs` | 5.7 [5.6–6.0] | 24.4 [24.3–27.8] | 0 [0–0] | 17.9 [17.5–18.5] | forminate < forminate-npm 4.28×; RHF < forminate 0 vs 5.7; forminate < Formik 3.14×; RHF < forminate-npm 0 vs 24.4; Formik < forminate-npm 1.36×; RHF < Formik 0 vs 17.9 |
| login | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| login | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4 [4–8] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| login | `taskMs` | 128 [127–160] | 169 [159–185] | 98.8 [98.3–115] | 186 [183–194] | RHF < forminate 1.29×; forminate < Formik 1.45×; RHF < forminate-npm 1.71×; RHF < Formik 1.88× |
| login | `scriptMs` | 44.8 [42.7–50.7] | 70.1 [68.2–80.8] | 14.0 [13.6–17.1] | 95.5 [95.2–96.9] | forminate < forminate-npm 1.56×; RHF < forminate 3.21×; forminate < Formik 2.13×; RHF < forminate-npm 5.02×; forminate-npm < Formik 1.36×; RHF < Formik 6.84× |
| login | `layoutMs` | 4.3 [4.0–6.4] † | 4.9 [4.8–5.0] | 5.9 [3.5–6.1] † | 5.7 [5.2–6.0] | forminate-npm < Formik 1.16× |
| login | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| login | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `keyLatencyPooledMs` | 5.7 [5.1–6.4] † | 7.2 [6.5–8.1] † | 3.8 [3.3–4.2] † | 8.2 [7.4–9.5] † | – |
| signup | `keyLatencyMedianMs` | 5.0 [4.9–5.2] | 6.9 [6.8–6.9] | 3.1 [3.1–3.3] | 8.2 [8.2–8.3] | forminate < forminate-npm 1.37×; RHF < forminate 1.60×; forminate < Formik 1.62×; RHF < forminate-npm 2.19×; forminate-npm < Formik 1.19×; RHF < Formik 2.60× |
| signup | `keyLatencyP95Ms` | 7.9 [6.5–7.9] | 8.5 [8.3–9.9] | 4.9 [4.3–5.1] | 12.5 [12.3–12.7] | RHF < forminate 1.60×; forminate < Formik 1.59×; RHF < forminate-npm 1.73×; forminate-npm < Formik 1.47×; RHF < Formik 2.55× |
| signup | `keyInputTaskMedianMs` | 5.0 [4.8–5.2] | 6.8 [6.6–6.9] | 3.1 [3.1–3.1] | 8.2 [8.1–8.3] | forminate < forminate-npm 1.35×; RHF < forminate 1.61×; forminate < Formik 1.64×; RHF < forminate-npm 2.18×; forminate-npm < Formik 1.22×; RHF < Formik 2.65× |
| signup | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| signup | `renderMs` | 3.4 [3.1–3.8] † | 28.3 [27.1–28.8] | 0 [0–0] | 19.8 [19.7–19.9] | forminate < forminate-npm 8.32×; RHF < forminate 0 vs 3.4; forminate < Formik 5.82×; RHF < forminate-npm 0 vs 28.3; Formik < forminate-npm 1.43×; RHF < Formik 0 vs 19.8 |
| signup | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| signup | `eventTimingOver16` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 4 [4–4] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| signup | `taskMs` | 131 [131–133] | 161 [151–167] | 93.8 [90.5–94.2] | 203 [201–207] | forminate < forminate-npm 1.23×; RHF < forminate 1.40×; forminate < Formik 1.55×; RHF < forminate-npm 1.72×; forminate-npm < Formik 1.26×; RHF < Formik 2.16× |
| signup | `scriptMs` | 41.4 [40.5–41.7] | 71.0 [70.5–72.6] | 12.6 [12.3–13.3] | 108 [107–109] | forminate < forminate-npm 1.71×; RHF < forminate 3.29×; forminate < Formik 2.61×; RHF < forminate-npm 5.63×; forminate-npm < Formik 1.52×; RHF < Formik 8.58× |
| signup | `layoutMs` | 3.5 [3.0–3.6] † | 3.6 [2.8–4.1] † | 2.9 [2.7–3.1] † | 3.6 [2.5–4.3] † | all comparable |
| signup | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| signup | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `keyLatencyPooledMs` | 5.1 [4.8–5.6] † | 6.8 [6.1–7.4] † | 3.1 [2.8–3.5] † | 8.3 [7.7–9.5] † | – |
| contact | `keyLatencyMedianMs` | 5.8 [5.2–5.9] | 8.3 [7.5–8.7] | 3.3 [3.3–4.0] † | 8.5 [8.0–8.9] | forminate < forminate-npm 1.44×; RHF < forminate 1.74×; forminate < Formik 1.48×; RHF < forminate-npm 2.52×; RHF < Formik 2.58× |
| contact | `keyLatencyP95Ms` | 8.0 [7.1–8.0] | 10.8 [10.6–11.4] | 5.6 [4.8–5.6] | 12.7 [11.5–12.9] | forminate < forminate-npm 1.34×; RHF < forminate 1.45×; forminate < Formik 1.59×; RHF < forminate-npm 1.94×; forminate-npm < Formik 1.18×; RHF < Formik 2.29× |
| contact | `keyInputTaskMedianMs` | 5.6 [4.9–5.9] | 8.2 [7.5–8.6] | 3.3 [3.3–3.9] | 8.4 [7.8–8.8] | forminate < forminate-npm 1.46×; RHF < forminate 1.70×; forminate < Formik 1.51×; RHF < forminate-npm 2.47×; RHF < Formik 2.56× |
| contact | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| contact | `renderMs` | 3.6 [3.5–3.6] | 38.8 [37.7–39.9] | 0 [0–0] | 16.9 [16.8–20.1] | forminate < forminate-npm 10.8×; RHF < forminate 0 vs 3.6; forminate < Formik 4.69×; RHF < forminate-npm 0 vs 38.8; Formik < forminate-npm 2.30×; RHF < Formik 0 vs 16.9 |
| contact | `eventTimingMaxMs` | 0 [0–0] | 16 [0–16] † | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 1.50×; RHF < Formik 0 vs 24 |
| contact | `eventTimingOver16` | 0 [0–0] | 2 [0–2] † | 0 [0–0] | 4 [4–4] † | forminate < Formik 0 vs 4; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 4 |
| contact | `taskMs` | 131 [130–148] | 198 [181–204] | 95.8 [95.6–119] | 192 [190–207] | forminate < forminate-npm 1.51×; RHF < forminate 1.37×; forminate < Formik 1.47×; RHF < forminate-npm 2.06×; RHF < Formik 2.00× |
| contact | `scriptMs` | 47.2 [43.2–50.0] | 93.2 [89.0–93.5] | 15.9 [11.3–16.0] † | 108 [102–114] | forminate < forminate-npm 1.98×; RHF < forminate 2.98×; forminate < Formik 2.29×; RHF < forminate-npm 5.88×; forminate-npm < Formik 1.16×; RHF < Formik 6.81× |
| contact | `layoutMs` | 4.5 [3.0–6.2] † | 5.2 [3.9–7.2] † | 5.2 [3.2–6.1] † | 3.7 [3.6–6.0] † | all comparable |
| contact | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| contact | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `keyLatencyPooledMs` | 5.5 [5.1–6.2] | 8.3 [7.5–9.4] † | 3.5 [2.9–4.1] † | 8.7 [7.8–10.2] † | – |
| shipping | `keyLatencyMedianMs` | 6.0 [5.4–6.9] | 9.1 [8.8–9.4] | 4.3 [3.9–4.3] | 10.3 [10.2–11.4] | forminate < forminate-npm 1.52×; RHF < forminate 1.41×; forminate < Formik 1.72×; RHF < forminate-npm 2.14×; forminate-npm < Formik 1.13×; RHF < Formik 2.42× |
| shipping | `keyLatencyP95Ms` | 8.0 [7.2–8.1] | 12.0 [11.8–13.6] | 5.3 [4.8–5.4] | 15.7 [13.8–15.9] | forminate < forminate-npm 1.51×; RHF < forminate 1.49×; forminate < Formik 1.97×; RHF < forminate-npm 2.25×; forminate-npm < Formik 1.31×; RHF < Formik 2.94× |
| shipping | `keyInputTaskMedianMs` | 5.8 [5.4–6.8] | 9.1 [8.5–9.3] | 4.2 [3.6–4.3] | 10.3 [9.8–11.3] | forminate < forminate-npm 1.56×; RHF < forminate 1.41×; forminate < Formik 1.75×; RHF < forminate-npm 2.19×; forminate-npm < Formik 1.13×; RHF < Formik 2.47× |
| shipping | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| shipping | `renderMs` | 4.5 [4.2–5.1] | 42.6 [39.9–44.8] | 0 [0–0] | 25.7 [24.5–26.2] | forminate < forminate-npm 9.47×; RHF < forminate 0 vs 4.5; forminate < Formik 5.71×; RHF < forminate-npm 0 vs 42.6; Formik < forminate-npm 1.66×; RHF < Formik 0 vs 25.7 |
| shipping | `eventTimingMaxMs` | 0 [0–0] | 16 [16–16] † | 0 [0–0] | 32 [24–32] | forminate < forminate-npm 0 vs 16; forminate < Formik 0 vs 32; RHF < forminate-npm 0 vs 16; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 32 |
| shipping | `eventTimingOver16` | 0 [0–0] | 4 [4–8] † | 0 [0–0] | 11 [6–15] † | forminate < forminate-npm 0 vs 4; forminate < Formik 0 vs 11; RHF < forminate-npm 0 vs 4; RHF < Formik 0 vs 11 |
| shipping | `taskMs` | 140 [133–162] | 211 [208–217] | 118 [104–126] | 246 [238–253] | forminate < forminate-npm 1.50×; RHF < forminate 1.20×; forminate < Formik 1.75×; RHF < forminate-npm 1.79×; forminate-npm < Formik 1.17×; RHF < Formik 2.09× |
| shipping | `scriptMs` | 45.0 [42.4–54.4] | 100 [99.3–101] | 13.4 [13.4–15.3] | 144 [133–149] | forminate < forminate-npm 2.23×; RHF < forminate 3.35×; forminate < Formik 3.20×; RHF < forminate-npm 7.47×; forminate-npm < Formik 1.44×; RHF < Formik 10.7× |
| shipping | `layoutMs` | 6.0 [5.4–7.0] † | 6.7 [6.6–7.5] † | 5.3 [4.9–5.5] | 5.3 [4.1–6.0] † | RHF < forminate-npm 1.28×; Formik < forminate-npm 1.27× |
| shipping | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| shipping | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `keyLatencyPooledMs` | 6.3 [5.4–7.1] | 9.1 [8.4–10.1] † | 4.0 [3.7–4.6] † | 10.6 [9.7–12.2] † | – |
| profile | `keyLatencyMedianMs` | 6.7 [6.0–7.0] | 11.3 [11.3–11.4] | 4.2 [4.1–4.3] | 10.8 [10.7–11.2] | forminate < forminate-npm 1.70×; RHF < forminate 1.60×; forminate < Formik 1.62×; RHF < forminate-npm 2.72×; RHF < Formik 2.59× |
| profile | `keyLatencyP95Ms` | 8.2 [7.6–8.5] † | 14.3 [14.2–15.5] | 5.9 [5.2–6.0] | 14.3 [14.0–16.2] | forminate < forminate-npm 1.74×; RHF < forminate 1.40×; forminate < Formik 1.75×; RHF < forminate-npm 2.44×; RHF < Formik 2.44× |
| profile | `keyInputTaskMedianMs` | 6.5 [6.0–6.8] | 11.3 [11.3–11.4] | 4.1 [4.1–4.3] | 10.7 [10.6–11.2] | forminate < forminate-npm 1.74×; RHF < forminate 1.58×; forminate < Formik 1.65×; RHF < forminate-npm 2.76×; RHF < Formik 2.61× |
| profile | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| profile | `renderMs` | 5.4 [3.6–5.5] † | 67.2 [65.3–69.1] | 0 [0–0] | 32.3 [31.2–32.4] | forminate < forminate-npm 12.4×; RHF < forminate 0 vs 5.4; forminate < Formik 5.98×; RHF < forminate-npm 0 vs 67.2; Formik < forminate-npm 2.08×; RHF < Formik 0 vs 32.3 |
| profile | `eventTimingMaxMs` | 0 [0–0] † | 16 [16–16] | 0 [0–0] | 32 [24–32] | forminate < forminate-npm 0 vs 16; forminate < Formik 0 vs 32; RHF < forminate-npm 0 vs 16; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 32 |
| profile | `eventTimingOver16` | 0 [0–0] † | 12 [8–14] † | 0 [0–0] | 10 [8–11] † | forminate < forminate-npm 0 vs 12; forminate < Formik 0 vs 10; RHF < forminate-npm 0 vs 12; RHF < Formik 0 vs 10 |
| profile | `taskMs` | 142 [138–166] | 247 [236–254] | 119 [118–120] | 249 [246–252] | forminate < forminate-npm 1.73×; RHF < forminate 1.20×; forminate < Formik 1.75×; RHF < forminate-npm 2.08×; RHF < Formik 2.10× |
| profile | `scriptMs` | 55.4 [46.8–55.8] † | 141 [137–142] | 17.2 [14.7–17.2] | 143 [141–147] | forminate < forminate-npm 2.55×; RHF < forminate 3.23×; forminate < Formik 2.58×; RHF < forminate-npm 8.22×; RHF < Formik 8.34× |
| profile | `layoutMs` | 7.8 [5.5–9.3] † | 6.0 [5.8–7.5] † | 6.2 [5.6–8.2] † | 5.2 [5.1–5.6] | Formik < forminate-npm 1.16×; Formik < RHF 1.19× |
| profile | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| profile | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `keyLatencyPooledMs` | 6.5 [5.9–7.1] † | 11.3 [10.3–12.5] | 4.2 [3.8–4.6] † | 10.8 [10.0–12.2] † | – |
| conditional | `keyLatencyMedianMs` | 5.8 [5.2–5.8] | 7.3 [7.2–7.4] | 3.4 [3.3–3.7] | 8.6 [8.5–9.1] | forminate < forminate-npm 1.25×; RHF < forminate 1.73×; forminate < Formik 1.48×; RHF < forminate-npm 2.16×; forminate-npm < Formik 1.19×; RHF < Formik 2.57× |
| conditional | `keyLatencyP95Ms` | 7.4 [6.9–9.3] | 9.4 [9.4–9.8] | 4.4 [4.2–5.2] | 12.6 [11.9–13.1] | forminate < forminate-npm 1.27×; RHF < forminate 1.68×; forminate < Formik 1.70×; RHF < forminate-npm 2.14×; forminate-npm < Formik 1.33×; RHF < Formik 2.85× |
| conditional | `keyInputTaskMedianMs` | 5.8 [5.2–5.8] | 7.2 [7.2–7.3] | 3.4 [3.3–3.6] | 8.4 [8.3–8.8] | forminate < forminate-npm 1.24×; RHF < forminate 1.73×; forminate < Formik 1.45×; RHF < forminate-npm 2.15×; forminate-npm < Formik 1.17×; RHF < Formik 2.51× |
| conditional | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| conditional | `renderMs` | 5.2 [4.3–5.7] † | 28.4 [27.6–29.2] | 0 [0–0] | 21.8 [21.7–25.9] | forminate < forminate-npm 5.46×; RHF < forminate 0 vs 5.2; forminate < Formik 4.19×; RHF < forminate-npm 0 vs 28.4; Formik < forminate-npm 1.30×; RHF < Formik 0 vs 21.8 |
| conditional | `eventTimingMaxMs` | 0 [0–0] | 0 [0–16] † | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| conditional | `eventTimingOver16` | 0 [0–0] | 0 [0–2] † | 0 [0–0] | 4 [4–4] † | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| conditional | `taskMs` | 132 [123–150] | 164 [156–173] | 94.2 [94.1–117] | 212 [211–220] | forminate < forminate-npm 1.24×; RHF < forminate 1.41×; forminate < Formik 1.60×; RHF < forminate-npm 1.74×; forminate-npm < Formik 1.29×; RHF < Formik 2.25× |
| conditional | `scriptMs` | 49.6 [45.4–54.2] | 77.2 [74.6–79.9] | 15.5 [15.3–17.4] | 112 [110–117] | forminate < forminate-npm 1.56×; RHF < forminate 3.20×; forminate < Formik 2.27×; RHF < forminate-npm 4.99×; forminate-npm < Formik 1.46×; RHF < Formik 7.25× |
| conditional | `layoutMs` | 4.9 [4.8–6.2] † | 4.5 [3.9–5.5] † | 3.5 [2.5–6.1] † | 4.8 [4.6–5.0] | all comparable |
| conditional | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| conditional | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `keyLatencyPooledMs` | 5.6 [5.1–6.1] † | 7.2 [6.6–8.1] † | 3.6 [2.9–4.0] † | 8.6 [7.9–9.8] † | – |
| dependent | `keyLatencyMedianMs` | 5.4 [5.2–5.4] | 7.5 [7.5–7.6] | 3.2 [3.2–3.2] | 7.8 [7.6–7.8] | forminate < forminate-npm 1.39×; RHF < forminate 1.69×; forminate < Formik 1.44×; RHF < forminate-npm 2.34×; RHF < Formik 2.44× |
| dependent | `keyLatencyP95Ms` | 7.6 [7.0–8.1] | 9.2 [8.8–10.2] | 4.7 [4.6–5.0] | 11.5 [11.2–11.9] | forminate < forminate-npm 1.21×; RHF < forminate 1.61×; forminate < Formik 1.50×; RHF < forminate-npm 1.95×; forminate-npm < Formik 1.25×; RHF < Formik 2.43× |
| dependent | `keyInputTaskMedianMs` | 5.3 [5.2–5.4] | 7.5 [7.3–7.5] | 3.2 [3.1–3.2] | 7.8 [7.6–7.8] | forminate < forminate-npm 1.39×; RHF < forminate 1.67×; forminate < Formik 1.45×; RHF < forminate-npm 2.33×; RHF < Formik 2.42× |
| dependent | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| dependent | `renderMs` | 5.5 [4.7–6.4] | 35.3 [35.2–35.9] | 0 [0–0] | 17.5 [17.0–18.3] | forminate < forminate-npm 6.42×; RHF < forminate 0 vs 5.5; forminate < Formik 3.18×; RHF < forminate-npm 0 vs 35.3; Formik < forminate-npm 2.02×; RHF < Formik 0 vs 17.5 |
| dependent | `eventTimingMaxMs` | 0 [0–0] | 0 [0–0] † | 0 [0–0] | 24 [24–24] | forminate < Formik 0 vs 24; forminate-npm < Formik 0 vs 24; RHF < Formik 0 vs 24 |
| dependent | `eventTimingOver16` | 0 [0–0] | 0 [0–0] † | 0 [0–0] | 4 [4–4] | forminate < Formik 0 vs 4; forminate-npm < Formik 0 vs 4; RHF < Formik 0 vs 4 |
| dependent | `taskMs` | 129 [128–135] | 164 [156–169] | 94.6 [92.1–96.5] | 185 [183–186] | forminate < forminate-npm 1.27×; RHF < forminate 1.36×; forminate < Formik 1.44×; RHF < forminate-npm 1.74×; forminate-npm < Formik 1.13×; RHF < Formik 1.96× |
| dependent | `scriptMs` | 48.2 [44.6–48.4] | 80.9 [79.2–81.5] | 12.7 [12.6–12.8] | 99.3 [99.3–100] | forminate < forminate-npm 1.68×; RHF < forminate 3.79×; forminate < Formik 2.06×; RHF < forminate-npm 6.36×; forminate-npm < Formik 1.23×; RHF < Formik 7.80× |
| dependent | `layoutMs` | 4.5 [4.1–4.6] | 4.4 [3.8–5.0] † | 4.8 [4.5–5.3] † | 4.7 [4.6–5.0] | all comparable |
| dependent | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| dependent | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `keyLatencyPooledMs` | 5.4 [4.8–6.0] † | 7.5 [7.0–8.1] | 3.2 [2.9–3.5] † | 7.8 [7.1–8.7] † | – |
| large (50) | `keyLatencyMedianMs` | 7.3 [7.3–7.8] | 13.8 [13.8–13.9] | 5.2 [5.1–5.5] | 18.9 [18.9–20.1] | forminate < forminate-npm 1.88×; RHF < forminate 1.41×; forminate < Formik 2.58×; RHF < forminate-npm 2.65×; forminate-npm < Formik 1.37×; RHF < Formik 3.64× |
| large (50) | `keyLatencyP95Ms` | 9.7 [8.4–10.5] | 16.6 [16.1–19.5] | 7.3 [6.9–7.3] | 27.0 [25.8–27.4] | forminate < forminate-npm 1.71×; RHF < forminate 1.33×; forminate < Formik 2.77×; RHF < forminate-npm 2.27×; forminate-npm < Formik 1.62×; RHF < Formik 3.68× |
| large (50) | `keyInputTaskMedianMs` | 7.3 [7.3–7.5] | 13.7 [13.6–13.7] | 5.2 [5.0–5.5] | 18.9 [18.7–19.6] | forminate < forminate-npm 1.86×; RHF < forminate 1.41×; forminate < Formik 2.56×; RHF < forminate-npm 2.63×; forminate-npm < Formik 1.38×; RHF < Formik 3.63× |
| large (50) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (50) | `renderMs` | 3.1 [2.9–3.3] † | 72.5 [71.6–75.0] | 0 [0–0] | 52.9 [52.9–53.4] | forminate < forminate-npm 23.4×; RHF < forminate 0 vs 3.1; forminate < Formik 17.1×; RHF < forminate-npm 0 vs 72.5; Formik < forminate-npm 1.37×; RHF < Formik 0 vs 52.9 |
| large (50) | `eventTimingMaxMs` | 0 [0–0] | 16 [16–24] † | 0 [0–0] | 40 [40–40] | forminate < forminate-npm 0 vs 16; forminate < Formik 0 vs 40; RHF < forminate-npm 0 vs 16; forminate-npm < Formik 2.50×; RHF < Formik 0 vs 40 |
| large (50) | `eventTimingOver16` | 0 [0–0] | 32 [28–39] † | 0 [0–0] | 80 [80–80] | forminate < forminate-npm 0 vs 32; forminate < Formik 0 vs 80; RHF < forminate-npm 0 vs 32; forminate-npm < Formik 2.50×; RHF < Formik 0 vs 80 |
| large (50) | `taskMs` | 154 [143–174] | 299 [285–302] | 140 [133–141] | 423 [407–427] | forminate < forminate-npm 1.94×; RHF < forminate 1.10×; forminate < Formik 2.75×; RHF < forminate-npm 2.13×; forminate-npm < Formik 1.42×; RHF < Formik 3.02× |
| large (50) | `scriptMs` | 46.2 [45.0–48.7] | 155 [146–155] | 13.0 [12.7–15.0] | 284 [281–289] | forminate < forminate-npm 3.36×; RHF < forminate 3.56×; forminate < Formik 6.15×; RHF < forminate-npm 12.0×; forminate-npm < Formik 1.83×; RHF < Formik 21.9× |
| large (50) | `layoutMs` | 5.4 [3.8–5.9] † | 6.7 [6.1–7.0] | 5.4 [4.7–6.4] † | 6.2 [5.3–6.8] | forminate < forminate-npm 1.25× |
| large (50) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (50) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `keyLatencyPooledMs` | 7.5 [6.8–8.0] | 13.8 [12.2–15.3] | 5.2 [4.9–5.8] † | 19.3 [18.0–22.1] † | – |
| large (200) | `keyLatencyMedianMs` | 15.8 [15.7–15.9] | 35.1 [33.8–36.0] | 11.1 [11.1–11.3] | 61.6 [61.1–63.1] | forminate < forminate-npm 2.23×; RHF < forminate 1.42×; forminate < Formik 3.91×; RHF < forminate-npm 3.16×; forminate-npm < Formik 1.76×; RHF < Formik 5.55× |
| large (200) | `keyLatencyP95Ms` | 18.3 [18.0–19.3] | 43.3 [42.6–43.3] | 13.3 [12.9–15.0] | 81.0 [78.2–82.4] | forminate < forminate-npm 2.37×; RHF < forminate 1.37×; forminate < Formik 4.43×; RHF < forminate-npm 3.25×; forminate-npm < Formik 1.87×; RHF < Formik 6.08× |
| large (200) | `keyInputTaskMedianMs` | 15.6 [15.1–15.6] | 35.0 [33.7–35.8] | 11.0 [10.9–11.2] | 61.0 [60.6–62.7] | forminate < forminate-npm 2.24×; RHF < forminate 1.42×; forminate < Formik 3.91×; RHF < forminate-npm 3.18×; forminate-npm < Formik 1.74×; RHF < Formik 5.54× |
| large (200) | `commits` | 20 [20–20] | 20 [20–20] | 0 [0–0] | 40 [40–40] | RHF < forminate 0 vs 20; forminate < Formik 2.00×; RHF < forminate-npm 0 vs 20; forminate-npm < Formik 2.00×; RHF < Formik 0 vs 40 |
| large (200) | `renderMs` | 5.6 [5.4–6.4] † | 222 [221–229] | 0 [0–0] | 166 [166–166] | forminate < forminate-npm 39.7×; RHF < forminate 0 vs 5.6; forminate < Formik 29.6×; RHF < forminate-npm 0 vs 222; Formik < forminate-npm 1.34×; RHF < Formik 0 vs 166 |
| large (200) | `eventTimingMaxMs` | 16 [16–16] | 40 [40–40] | 0 [0–0] | 104 [104–104] | forminate < forminate-npm 2.50×; RHF < forminate 0 vs 16; forminate < Formik 6.50×; RHF < forminate-npm 0 vs 40; forminate-npm < Formik 2.60×; RHF < Formik 0 vs 104 |
| large (200) | `eventTimingOver16` | 3 [2–4] † | 80 [80–80] | 0 [0–0] | 80 [80–80] | forminate < forminate-npm 26.7×; RHF < forminate 0 vs 3; forminate < Formik 26.7×; RHF < forminate-npm 0 vs 80; RHF < Formik 0 vs 80 |
| large (200) | `taskMs` | 355 [342–355] | 717 [715–753] | 266 [261–276] | 1,303 [1,299–1,327] | forminate < forminate-npm 2.02×; RHF < forminate 1.33×; forminate < Formik 3.67×; RHF < forminate-npm 2.69×; forminate-npm < Formik 1.82×; RHF < Formik 4.89× |
| large (200) | `scriptMs` | 73.9 [70.4–76.7] | 423 [419–440] | 18.4 [17.4–18.7] | 890 [877–896] | forminate < forminate-npm 5.72×; RHF < forminate 4.02×; forminate < Formik 12.0×; RHF < forminate-npm 23.0×; forminate-npm < Formik 2.10×; RHF < Formik 48.5× |
| large (200) | `layoutMs` | 10.4 [9.9–10.7] | 10.0 [9.4–10.9] | 12.9 [12.1–13.3] | 13.5 [13.5–14.2] | forminate < RHF 1.24×; forminate < Formik 1.30×; forminate-npm < RHF 1.29×; forminate-npm < Formik 1.36× |
| large (200) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keysMeasured` | 20 [20–20] | 20 [20–20] | 20 [20–20] | 20 [20–20] | – |
| large (200) | `deferredFrames` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `keyLatencyPooledMs` | 15.6 [14.5–16.6] | 35.2 [33.1–37.9] | 11.2 [10.8–12.1] | 62.2 [59.7–66.6] | – |

</details>

<details>
<summary>Empty submit (8 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `clickToErrorsMs` | 6.1 [5.7–6.3] † | 6.5 [6.2–8.7] † | 7.7 [7.4–10.0] † | 9.6 [8.1–12.4] † | forminate < RHF 1.26×; forminate < Formik 1.57× |
| login | `clickToErrorsPaintMs` | 13.7 [12.3–14.5] | 12.0 [10.0–14.2] † | 12.9 [9.8–14.1] † | 13.4 [11.6–13.8] | all comparable |
| login | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| login | `renderMs` | 0.80 [0.70–0.80] † | 0.90 [0.90–1.3] † | 0.20 [0.20–0.30] † | 1.1 [1.0–1.3] † | forminate < forminate-npm 1.13×; RHF < forminate 4.00×; forminate < Formik 1.38×; RHF < forminate-npm 4.50×; RHF < Formik 5.50× |
| login | `taskMs` | 45.5 [45.4–46.6] | 45.9 [40.8–50.6] | 30.9 [30.2–32.5] | 38.8 [34.2–38.8] | RHF < forminate 1.47×; Formik < forminate 1.17×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.18×; RHF < Formik 1.26× |
| login | `scriptMs` | 6.0 [5.9–6.1] | 5.5 [5.4–6.9] † | 7.2 [6.5–8.7] † | 9.9 [8.3–12.3] † | forminate < RHF 1.20×; forminate < Formik 1.65×; forminate-npm < Formik 1.78× |
| login | `layoutMs` | 4.8 [4.8–4.9] † | 4.4 [4.4–4.8] | 0.85 [0.80–0.94] | 0.76 [0.67–0.82] | RHF < forminate 5.62×; Formik < forminate 6.32×; RHF < forminate-npm 5.23×; Formik < forminate-npm 5.88× |
| login | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `clickToErrorsMs` | 9.6 [6.8–12.1] † | 6.9 [6.4–7.5] † | 6.0 [5.8–6.4] | 10.0 [8.9–10.5] † | RHF < forminate 1.60×; forminate-npm < Formik 1.45×; RHF < Formik 1.67× |
| signup | `clickToErrorsPaintMs` | 13.8 [11.0–14.4] † | 10.6 [10.0–13.3] | 13.1 [13.0–13.3] | 13.7 [11.4–14.1] | all comparable |
| signup | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| signup | `renderMs` | 1.3 [1.0–1.8] † | 1.1 [1.0–1.4] † | 0.10 [0.10–0.20] † | 1.2 [1.2–1.3] | RHF < forminate 13.0×; RHF < forminate-npm 11.0×; RHF < Formik 12.0× |
| signup | `taskMs` | 61.7 [44.4–61.9] | 47.8 [46.7–51.2] | 29.5 [25.1–32.2] | 34.3 [33.6–36.1] | RHF < forminate 2.09×; Formik < forminate 1.79×; RHF < forminate-npm 1.62×; Formik < forminate-npm 1.39×; RHF < Formik 1.17× |
| signup | `scriptMs` | 8.7 [6.5–10.7] † | 6.1 [5.8–6.7] | 5.7 [5.4–6.2] | 9.9 [8.9–10.8] | RHF < forminate 1.54×; forminate-npm < Formik 1.62×; RHF < Formik 1.75× |
| signup | `layoutMs` | 6.5 [6.5–6.9] | 6.2 [5.9–6.2] | 0.79 [0.75–0.85] | 0.84 [0.72–0.95] † | RHF < forminate 8.32×; Formik < forminate 7.80×; RHF < forminate-npm 7.84×; Formik < forminate-npm 7.35× |
| signup | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `clickToErrorsMs` | 6.7 [6.5–8.6] | 5.3 [5.3–5.9] | 7.2 [6.1–8.1] | 7.3 [7.3–8.3] † | forminate-npm < forminate 1.26×; forminate-npm < RHF 1.36×; forminate-npm < Formik 1.38× |
| contact | `clickToErrorsPaintMs` | 14.8 [13.9–15.1] | 13.7 [12.2–13.9] | 14.7 [12.8–14.9] | 14.0 [14.0–14.3] | all comparable |
| contact | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| contact | `renderMs` | 1.0 [1.0–1.1] | 0.90 [0.90–1.0] † | 0.20 [0.20–0.20] † | 1.2 [1.0–1.3] | RHF < forminate 5.00×; RHF < forminate-npm 4.50×; RHF < Formik 6.00× |
| contact | `taskMs` | 32.5 [29.7–51.7] † | 41.1 [29.9–50.3] † | 25.4 [22.2–28.7] † | 29.3 [28.1–36.8] † | RHF < forminate 1.28×; RHF < forminate-npm 1.61× |
| contact | `scriptMs` | 6.2 [6.0–7.1] | 4.6 [4.2–5.3] † | 6.0 [5.2–6.6] | 8.2 [7.4–8.3] | forminate-npm < forminate 1.35×; forminate < Formik 1.32×; forminate-npm < Formik 1.79×; RHF < Formik 1.37× |
| contact | `layoutMs` | 3.5 [3.4–7.9] † | 5.2 [3.5–7.4] † | 0.88 [0.71–0.90] | 0.63 [0.59–0.77] † | RHF < forminate 3.98×; Formik < forminate 5.54×; RHF < forminate-npm 5.88×; Formik < forminate-npm 8.19× |
| contact | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `clickToErrorsMs` | 11.8 [8.7–13.4] † | 7.5 [6.9–7.8] † | 7.8 [6.2–8.0] † | 8.7 [8.6–9.6] | forminate-npm < forminate 1.57×; RHF < forminate 1.51×; forminate-npm < Formik 1.16×; RHF < Formik 1.11× |
| shipping | `clickToErrorsPaintMs` | 15.8 [13.9–16.5] | 12.9 [11.2–15.5] | 13.6 [10.9–13.8] | 12.9 [12.8–12.9] | RHF < forminate 1.16×; Formik < forminate 1.23× |
| shipping | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| shipping | `renderMs` | 1.5 [1.5–1.7] | 1.4 [1.4–1.6] † | 0.20 [0.20–0.20] † | 1.4 [1.4–1.5] | RHF < forminate 7.50×; RHF < forminate-npm 7.00×; RHF < Formik 7.00× |
| shipping | `taskMs` | 57.8 [55.4–66.0] | 46.9 [38.6–59.0] † | 29.7 [28.4–32.5] | 31.8 [29.6–32.3] | RHF < forminate 1.94×; Formik < forminate 1.81×; RHF < forminate-npm 1.58×; Formik < forminate-npm 1.48× |
| shipping | `scriptMs` | 9.4 [8.2–12.1] † | 5.9 [5.9–7.0] † | 6.6 [5.8–7.2] † | 9.2 [8.9–9.3] | forminate-npm < forminate 1.60×; RHF < forminate 1.43×; forminate-npm < Formik 1.57×; RHF < Formik 1.39× |
| shipping | `layoutMs` | 8.2 [8.1–8.4] | 8.0 [4.4–8.7] † | 0.77 [0.67–0.90] † | 0.78 [0.73–0.85] | RHF < forminate 10.7×; Formik < forminate 10.6×; RHF < forminate-npm 10.5×; Formik < forminate-npm 10.4× |
| shipping | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `clickToErrorsMs` | 8.4 [7.1–10.4] † | 8.8 [8.3–9.9] † | 6.5 [5.9–8.0] † | 9.5 [8.7–11.4] | RHF < forminate-npm 1.35×; RHF < Formik 1.46× |
| profile | `clickToErrorsPaintMs` | 13.3 [11.9–13.6] | 12.5 [12.5–12.5] | 12.0 [11.6–14.2] | 13.6 [11.8–14.0] | all comparable |
| profile | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| profile | `renderMs` | 1.1 [1.1–1.7] † | 2.0 [1.9–2.8] † | 0.20 [0.20–0.20] | 1.5 [1.4–1.8] | forminate < forminate-npm 1.82×; RHF < forminate 5.50×; RHF < forminate-npm 10.0×; Formik < forminate-npm 1.33×; RHF < Formik 7.50× |
| profile | `taskMs` | 54.1 [52.1–56.8] | 49.6 [32.9–50.7] † | 34.0 [29.4–34.4] | 36.6 [29.3–37.6] | RHF < forminate 1.59×; Formik < forminate 1.48× |
| profile | `scriptMs` | 8.0 [6.9–9.1] | 7.6 [6.9–9.3] † | 6.1 [5.8–7.3] † | 9.7 [9.4–10.9] | forminate < Formik 1.22×; forminate-npm < Formik 1.27×; RHF < Formik 1.59× |
| profile | `layoutMs` | 5.8 [5.3–5.9] | 4.6 [3.3–5.6] † | 0.88 [0.88–0.95] | 0.70 [0.66–0.81] | RHF < forminate 6.58×; Formik < forminate 8.29×; RHF < forminate-npm 5.22×; Formik < forminate-npm 6.58×; Formik < RHF 1.26× |
| profile | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `clickToErrorsMs` | 6.5 [6.3–6.6] | 4.6 [4.6–4.8] † | 6.2 [5.6–6.7] † | 9.5 [8.7–9.5] | forminate-npm < forminate 1.41×; forminate < Formik 1.46×; forminate-npm < RHF 1.35×; forminate-npm < Formik 2.06×; RHF < Formik 1.53× |
| conditional | `clickToErrorsPaintMs` | 12.9 [12.7–14.6] | 13.0 [12.5–13.5] | 15.1 [11.3–15.2] | 11.3 [11.0–13.3] | all comparable |
| conditional | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| conditional | `renderMs` | 0.90 [0.80–1.0] † | 0.70 [0.70–0.80] † | 0.20 [0.20–0.30] † | 1.3 [1.2–1.3] | RHF < forminate 4.50×; forminate < Formik 1.44×; RHF < forminate-npm 3.50×; forminate-npm < Formik 1.86×; RHF < Formik 6.50× |
| conditional | `taskMs` | 43.5 [42.1–47.1] † | 38.9 [29.7–41.2] † | 29.7 [28.6–31.7] | 31.2 [30.2–33.5] | forminate-npm < forminate 1.12×; RHF < forminate 1.47×; Formik < forminate 1.40× |
| conditional | `scriptMs` | 6.4 [6.2–6.5] | 4.0 [3.8–4.1] | 5.6 [5.5–6.2] † | 9.1 [9.0–9.3] | forminate-npm < forminate 1.61×; RHF < forminate 1.15×; forminate < Formik 1.41×; forminate-npm < RHF 1.40×; forminate-npm < Formik 2.27×; RHF < Formik 1.62× |
| conditional | `layoutMs` | 4.5 [4.0–4.6] † | 3.5 [3.2–3.8] † | 0.87 [0.82–0.99] † | 0.62 [0.57–0.77] † | forminate-npm < forminate 1.28×; RHF < forminate 5.16×; Formik < forminate 7.30×; RHF < forminate-npm 4.02×; Formik < forminate-npm 5.70×; Formik < RHF 1.42× |
| conditional | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `clickToErrorsMs` | 8.4 [6.1–10.3] † | 5.7 [5.7–7.6] † | 5.9 [5.4–7.9] † | 7.7 [7.7–9.8] † | forminate-npm < Formik 1.35× |
| dependent | `clickToErrorsPaintMs` | 13.1 [11.8–14.1] | 13.1 [12.1–14.4] | 12.6 [9.4–13.3] † | 13.5 [11.4–13.8] | all comparable |
| dependent | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| dependent | `renderMs` | 1.2 [1.1–1.3] | 1.1 [1.1–1.6] † | 0.10 [0.10–0.10] † | 1.1 [1.1–1.2] | RHF < forminate 12.0×; RHF < forminate-npm 11.0×; RHF < Formik 11.0× |
| dependent | `taskMs` | 52.8 [31.0–54.1] † | 45.3 [38.9–51.0] † | 29.7 [27.4–32.7] | 28.1 [26.1–37.4] † | RHF < forminate-npm 1.52×; Formik < forminate-npm 1.61× |
| dependent | `scriptMs` | 7.5 [6.0–9.1] † | 5.0 [4.9–6.8] † | 5.6 [5.2–7.0] † | 8.2 [7.9–10.0] † | forminate-npm < Formik 1.66×; RHF < Formik 1.47× |
| dependent | `layoutMs` | 6.6 [3.1–7.0] † | 6.8 [5.2–7.0] † | 0.72 [0.71–0.84] | 0.84 [0.83–0.85] † | RHF < forminate 9.10×; Formik < forminate 7.83×; RHF < forminate-npm 9.34×; Formik < forminate-npm 8.04× |
| dependent | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `clickToErrorsMs` | 13.3 [12.1–14.7] | 14.5 [14.2–14.6] | 9.6 [9.3–11.0] | 12.6 [12.3–13.0] | RHF < forminate 1.39×; RHF < forminate-npm 1.51×; Formik < forminate-npm 1.15×; RHF < Formik 1.31× |
| large (50) | `clickToErrorsPaintMs` | 17.7 [17.4–18.6] | 19.7 [19.3–20.6] | 12.5 [11.6–13.4] | 15.6 [15.6–16.1] | forminate < forminate-npm 1.11×; RHF < forminate 1.42×; Formik < forminate 1.14×; RHF < forminate-npm 1.58×; Formik < forminate-npm 1.26×; RHF < Formik 1.25× |
| large (50) | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| large (50) | `renderMs` | 2.2 [2.0–2.4] † | 4.7 [4.4–4.7] | 1.1 [1.1–1.1] | 2.5 [2.3–2.7] | forminate < forminate-npm 2.14×; RHF < forminate 2.00×; RHF < forminate-npm 4.27×; Formik < forminate-npm 1.88×; RHF < Formik 2.27× |
| large (50) | `taskMs` | 93.2 [89.9–98.3] | 99.4 [83.8–100] | 35.5 [32.2–37.9] | 37.5 [35.8–40.6] | RHF < forminate 2.62×; Formik < forminate 2.49×; RHF < forminate-npm 2.80×; Formik < forminate-npm 2.65× |
| large (50) | `scriptMs` | 13.5 [12.4–14.3] | 14.2 [14.0–15.5] | 8.2 [7.8–8.5] | 13.3 [13.1–13.4] | RHF < forminate 1.64×; RHF < forminate-npm 1.73×; RHF < Formik 1.62× |
| large (50) | `layoutMs` | 18.7 [17.9–20.2] | 19.9 [16.7–20.0] † | 1.0 [1.0–1.3] | 0.95 [0.94–0.99] | RHF < forminate 17.9×; Formik < forminate 19.6×; RHF < forminate-npm 19.0×; Formik < forminate-npm 20.8× |
| large (50) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `clickToErrorsMs` | 27.2 [26.6–27.2] | 37.7 [37.4–37.9] | 17.5 [16.7–17.8] | 31.6 [29.1–32.2] | forminate < forminate-npm 1.39×; RHF < forminate 1.55×; forminate < Formik 1.16×; RHF < forminate-npm 2.15×; Formik < forminate-npm 1.19×; RHF < Formik 1.81× |
| large (200) | `clickToErrorsPaintMs` | 38.9 [38.8–40.9] | 49.8 [48.9–49.9] | 19.7 [19.0–20.3] | 38.4 [38.0–39.9] | forminate < forminate-npm 1.28×; RHF < forminate 1.98×; RHF < forminate-npm 2.53×; Formik < forminate-npm 1.30×; RHF < Formik 1.95× |
| large (200) | `commits` | 3 [3–3] | 3 [3–3] | 1 [1–1] | 3 [3–3] | RHF < forminate 3.00×; RHF < forminate-npm 3.00×; RHF < Formik 3.00× |
| large (200) | `renderMs` | 5.7 [5.6–5.7] | 15.1 [14.9–15.5] | 3.0 [2.9–3.0] | 6.2 [5.7–6.5] | forminate < forminate-npm 2.65×; RHF < forminate 1.90×; RHF < forminate-npm 5.03×; Formik < forminate-npm 2.44×; RHF < Formik 2.07× |
| large (200) | `taskMs` | 157 [131–159] | 164 [164–165] | 45.0 [40.9–49.0] | 60.0 [57.6–61.2] | RHF < forminate 3.50×; Formik < forminate 2.62×; RHF < forminate-npm 3.65×; Formik < forminate-npm 2.74×; RHF < Formik 1.33× |
| large (200) | `scriptMs` | 25.3 [25.2–25.9] | 34.1 [33.6–34.6] | 12.8 [12.3–13.5] | 27.7 [26.5–28.4] | forminate < forminate-npm 1.35×; RHF < forminate 1.98×; RHF < forminate-npm 2.66×; Formik < forminate-npm 1.23×; RHF < Formik 2.16× |
| large (200) | `layoutMs` | 45.9 [37.3–46.2] | 44.3 [43.0–45.2] | 2.0 [1.9–2.1] | 2.0 [2.0–2.1] | RHF < forminate 23.2×; Formik < forminate 22.6×; RHF < forminate-npm 22.3×; Formik < forminate-npm 21.8× |
| large (200) | `consoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |

</details>

<details>
<summary>Fill and submit (9 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `clickToSubmitMs` | 4.7 [4.5–4.8] † | 7.1 [7.0–7.8] † | 4.4 [3.0–5.0] † | 5.8 [5.0–5.9] † | forminate < forminate-npm 1.51×; forminate < Formik 1.23×; RHF < forminate-npm 1.61×; Formik < forminate-npm 1.22× |
| login | `fillCommits` | 39 [39–39] | 42 [42–42] | 2 [2–2] | 70 [70–70] | RHF < forminate 19.5×; forminate < Formik 1.79×; RHF < forminate-npm 21.0×; forminate-npm < Formik 1.67×; RHF < Formik 35.0× |
| login | `fillRenderMs` | 5.1 [5.1–5.8] | 28.8 [26.4–29.9] † | 0.20 [0.20–0.40] † | 13.4 [12.6–13.9] | forminate < forminate-npm 5.65×; RHF < forminate 25.5×; forminate < Formik 2.63×; RHF < forminate-npm 144.0×; Formik < forminate-npm 2.15×; RHF < Formik 67.0× |
| login | `fillTaskMs` | 186 [179–194] | 212 [199–213] † | 121 [118–135] † | 176 [172–181] | forminate < forminate-npm 1.14×; RHF < forminate 1.53×; RHF < forminate-npm 1.75×; Formik < forminate-npm 1.20×; RHF < Formik 1.45× |
| login | `fillScriptMs` | 65.4 [60.2–65.9] | 88.1 [79.3–88.9] † | 23.3 [20.4–27.2] † | 89.8 [84.0–90.2] | forminate < forminate-npm 1.35×; RHF < forminate 2.81×; forminate < Formik 1.37×; RHF < forminate-npm 3.78×; RHF < Formik 3.85× |
| login | `fillLayoutMs` | 14.7 [14.1–15.5] | 14.5 [14.4–15.1] | 4.7 [4.7–4.9] † | 4.4 [4.2–4.5] | RHF < forminate 3.14×; Formik < forminate 3.37×; RHF < forminate-npm 3.09×; Formik < forminate-npm 3.32× |
| login | `fillWallMs` | 956 [930–986] | 957 [956–974] | 884 [879–931] | 945 [940–946] | – |
| login | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| login | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| signup | `clickToSubmitMs` | 2.6 [2.5–3.1] | 4.1 [3.9–4.2] | 2.6 [2.4–2.7] | 2.7 [2.5–3.5] † | forminate < forminate-npm 1.58×; RHF < forminate-npm 1.58×; Formik < forminate-npm 1.52× |
| signup | `fillCommits` | 70 [70–70] | 76 [76–76] | 2 [2–2] | 128 [128–128] | RHF < forminate 35.0×; forminate < Formik 1.83×; RHF < forminate-npm 38.0×; forminate-npm < Formik 1.68×; RHF < Formik 64.0× |
| signup | `fillRenderMs` | 4.5 [4.4–4.9] | 30.2 [30.1–30.2] | 0.10 [0.10–0.20] † | 13.8 [13.3–14.7] | forminate < forminate-npm 6.71×; RHF < forminate 45.0×; forminate < Formik 3.07×; RHF < forminate-npm 302.0×; Formik < forminate-npm 2.19×; RHF < Formik 138.0× |
| signup | `fillTaskMs` | 156 [153–157] | 197 [193–198] | 108 [98.3–109] | 183 [182–184] | forminate < forminate-npm 1.27×; RHF < forminate 1.44×; forminate < Formik 1.17×; RHF < forminate-npm 1.83×; RHF < Formik 1.69× |
| signup | `fillScriptMs` | 51.2 [51.1–51.2] | 86.5 [84.7–88.5] | 20.3 [18.2–20.9] | 93.0 [92.6–93.1] | forminate < forminate-npm 1.69×; RHF < forminate 2.52×; forminate < Formik 1.82×; RHF < forminate-npm 4.27×; RHF < Formik 4.59× |
| signup | `fillLayoutMs` | 12.3 [12.2–12.3] | 12.6 [12.4–12.6] | 5.4 [4.9–5.5] | 5.2 [5.2–5.2] | RHF < forminate 2.28×; Formik < forminate 2.37×; RHF < forminate-npm 2.33×; Formik < forminate-npm 2.43× |
| signup | `fillWallMs` | 1,205 [1,202–1,205] | 1,221 [1,219–1,225] | 1,138 [1,134–1,145] | 1,219 [1,217–1,233] | – |
| signup | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| signup | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| contact | `clickToSubmitMs` | 2.9 [2.8–3.4] | 4.4 [4.2–4.6] † | 3.0 [2.4–3.2] † | 3.4 [2.5–3.8] † | forminate < forminate-npm 1.52×; RHF < forminate-npm 1.47×; Formik < forminate-npm 1.29× |
| contact | `fillCommits` | 79 [79–79] | 84 [83–84] | 2 [2–2] | 150 [150–150] | RHF < forminate 39.5×; forminate < Formik 1.90×; RHF < forminate-npm 42.0×; forminate-npm < Formik 1.79×; RHF < Formik 75.0× |
| contact | `fillRenderMs` | 7.1 [6.3–7.6] † | 39.5 [39.3–40.9] | 0.20 [0.20–0.30] † | 15.4 [15.4–16.3] | forminate < forminate-npm 5.56×; RHF < forminate 35.5×; forminate < Formik 2.17×; RHF < forminate-npm 197.5×; Formik < forminate-npm 2.56×; RHF < Formik 77.0× |
| contact | `fillTaskMs` | 181 [174–182] † | 220 [218–223] | 116 [116–123] † | 204 [200–204] | forminate < forminate-npm 1.22×; RHF < forminate 1.56×; forminate < Formik 1.13×; RHF < forminate-npm 1.90×; RHF < Formik 1.76× |
| contact | `fillScriptMs` | 59.9 [59.6–61.9] † | 102 [102–104] | 21.9 [21.0–22.1] † | 97.9 [94.3–98.8] | forminate < forminate-npm 1.71×; RHF < forminate 2.73×; forminate < Formik 1.63×; RHF < forminate-npm 4.67×; RHF < Formik 4.46× |
| contact | `fillLayoutMs` | 12.5 [12.4–13.3] † | 12.5 [12.3–12.7] | 6.5 [6.1–6.7] † | 6.4 [6.1–6.6] | RHF < forminate 1.91×; Formik < forminate 1.97×; RHF < forminate-npm 1.90×; Formik < forminate-npm 1.96× |
| contact | `fillWallMs` | 1,268 [1,268–1,284] | 1,323 [1,322–1,331] | 1,240 [1,235–1,240] | 1,321 [1,319–1,323] | – |
| contact | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| contact | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| shipping | `clickToSubmitMs` | 4.4 [3.6–4.5] † | 5.5 [5.4–8.5] † | 2.4 [2.2–2.5] | 6.4 [4.4–6.8] † | forminate < forminate-npm 1.25×; RHF < forminate 1.83×; RHF < forminate-npm 2.29×; RHF < Formik 2.67× |
| shipping | `fillCommits` | 107 [107–107] | 116 [116–116] | 2 [2–2] | 196 [196–196] | RHF < forminate 53.5×; forminate < Formik 1.83×; RHF < forminate-npm 58.0×; forminate-npm < Formik 1.69×; RHF < Formik 98.0× |
| shipping | `fillRenderMs` | 6.5 [6.5–9.9] † | 70.2 [67.0–111] † | 0.30 [0.20–0.30] † | 40.4 [25.9–42.3] † | forminate < forminate-npm 10.8×; RHF < forminate 21.7×; forminate < Formik 6.21×; RHF < forminate-npm 234.0×; Formik < forminate-npm 1.74×; RHF < Formik 134.7× |
| shipping | `fillTaskMs` | 268 [241–340] † | 356 [336–571] † | 244 [180–266] † | 519 [313–519] † | RHF < forminate-npm 1.46×; RHF < Formik 2.13× |
| shipping | `fillScriptMs` | 86.1 [76.5–104] † | 171 [161–268] † | 37.5 [28.9–39.0] | 269 [158–270] † | forminate < forminate-npm 1.99×; RHF < forminate 2.30×; forminate < Formik 3.13×; RHF < forminate-npm 4.57×; RHF < Formik 7.18× |
| shipping | `fillLayoutMs` | 21.0 [18.9–26.0] † | 20.5 [20.3–32.0] † | 10.6 [9.1–12.3] † | 12.9 [8.8–13.0] † | RHF < forminate 1.97×; Formik < forminate 1.63×; RHF < forminate-npm 1.93×; Formik < forminate-npm 1.59× |
| shipping | `fillWallMs` | 1,676 [1,640–1,892] | 1,787 [1,765–2,159] | 1,728 [1,622–1,819] | 2,060 [1,753–2,090] | – |
| shipping | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| shipping | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| profile | `clickToSubmitMs` | 5.6 [3.6–6.0] † | 8.4 [8.3–10.0] † | 4.0 [2.1–4.9] † | 6.3 [5.1–6.6] † | forminate < forminate-npm 1.50×; RHF < forminate-npm 2.10×; Formik < forminate-npm 1.33×; RHF < Formik 1.57× |
| profile | `fillCommits` | 41 [41–41] | 48 [47–48] | 2 [2–2] | 69 [69–70] | forminate < forminate-npm 1.17×; RHF < forminate 20.5×; forminate < Formik 1.68×; RHF < forminate-npm 24.0×; forminate-npm < Formik 1.44×; RHF < Formik 34.5× |
| profile | `fillRenderMs` | 6.3 [5.5–6.7] † | 43.5 [42.3–64.2] † | 0.50 [0.40–0.60] † | 17.6 [17.0–18.3] | forminate < forminate-npm 6.91×; RHF < forminate 12.6×; forminate < Formik 2.79×; RHF < forminate-npm 87.0×; Formik < forminate-npm 2.47×; RHF < Formik 35.2× |
| profile | `fillTaskMs` | 218 [168–223] † | 204 [184–264] | 130 [74.6–130] † | 173 [151–185] | RHF < forminate 1.68×; RHF < forminate-npm 1.57×; RHF < Formik 1.33× |
| profile | `fillScriptMs` | 64.5 [51.7–68.2] † | 94.3 [91.2–135] † | 25.0 [15.1–25.0] † | 82.7 [74.2–91.9] | forminate < forminate-npm 1.46×; RHF < forminate 2.59×; forminate < Formik 1.28×; RHF < forminate-npm 3.78×; RHF < Formik 3.31× |
| profile | `fillLayoutMs` | 21.5 [16.8–23.1] † | 14.8 [13.1–18.4] | 6.5 [4.6–7.9] † | 6.4 [4.9–6.7] † | RHF < forminate 3.31×; Formik < forminate 3.38×; RHF < forminate-npm 2.28×; Formik < forminate-npm 2.33× |
| profile | `fillWallMs` | 1,014 [931–1,016] | 969 [926–1,036] | 928 [823–943] | 971 [933–987] | – |
| profile | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| profile | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| conditional | `clickToSubmitMs` | 5.9 [4.6–8.8] † | 4.8 [4.7–9.9] † | 5.2 [3.4–5.2] † | 6.5 [5.9–6.7] † | RHF < Formik 1.25× |
| conditional | `fillCommits` | 80 [80–80] | 86 [86–86] | 3 [3–3] | 148 [148–148] | RHF < forminate 26.7×; forminate < Formik 1.85×; RHF < forminate-npm 28.7×; forminate-npm < Formik 1.72×; RHF < Formik 49.3× |
| conditional | `fillRenderMs` | 13.6 [9.0–15.0] † | 50.5 [39.3–60.9] † | 0.80 [0.60–0.90] † | 36.3 [20.1–37.8] † | forminate < forminate-npm 3.71×; RHF < forminate 17.0×; forminate < Formik 2.67×; RHF < forminate-npm 63.1×; Formik < forminate-npm 1.39×; RHF < Formik 45.4× |
| conditional | `fillTaskMs` | 290 [214–359] † | 319 [256–379] † | 173 [128–197] † | 380 [223–399] † | RHF < forminate 1.67×; RHF < forminate-npm 1.84×; RHF < Formik 2.19× |
| conditional | `fillScriptMs` | 98.7 [71.9–119] † | 140 [113–170] † | 33.7 [23.7–34.1] | 206 [110–215] † | RHF < forminate 2.93×; RHF < forminate-npm 4.14×; RHF < Formik 6.12× |
| conditional | `fillLayoutMs` | 20.7 [17.4–27.2] † | 20.0 [16.6–25.1] † | 7.0 [6.1–8.2] | 9.2 [5.7–9.4] † | RHF < forminate 2.96×; Formik < forminate 2.23×; RHF < forminate-npm 2.87×; Formik < forminate-npm 2.17× |
| conditional | `fillWallMs` | 1,499 [1,325–1,561] | 1,541 [1,391–1,564] | 1,370 [1,271–1,398] | 1,612 [1,345–1,641] | – |
| conditional | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| conditional | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| dependent | `clickToSubmitMs` | 6.1 [5.6–6.7] † | 5.3 [5.2–5.9] † | 2.1 [2.0–4.6] † | 6.4 [5.9–6.7] | RHF < forminate 2.90×; RHF < forminate-npm 2.52×; RHF < Formik 3.05× |
| dependent | `fillCommits` | 19 [19–19] | 26 [26–26] | 4 [4–4] | 30 [30–30] | forminate < forminate-npm 1.37×; RHF < forminate 4.75×; forminate < Formik 1.58×; RHF < forminate-npm 6.50×; forminate-npm < Formik 1.15×; RHF < Formik 7.50× |
| dependent | `fillRenderMs` | 2.7 [2.6–2.8] | 12.8 [12.7–13.4] | 0.90 [0.80–0.90] † | 6.0 [5.5–6.3] | forminate < forminate-npm 4.74×; RHF < forminate 3.00×; forminate < Formik 2.22×; RHF < forminate-npm 14.2×; Formik < forminate-npm 2.13×; RHF < Formik 6.67× |
| dependent | `fillTaskMs` | 82.1 [62.6–82.6] | 74.2 [74.1–92.4] | 48.2 [40.9–60.4] † | 72.6 [66.9–74.0] | RHF < forminate 1.70×; RHF < forminate-npm 1.54×; RHF < Formik 1.51× |
| dependent | `fillScriptMs` | 22.5 [18.9–23.6] | 31.9 [31.8–35.0] | 10.8 [9.3–14.0] † | 30.9 [30.9–32.8] | forminate < forminate-npm 1.42×; RHF < forminate 2.08×; forminate < Formik 1.37×; RHF < forminate-npm 2.95×; RHF < Formik 2.85× |
| dependent | `fillLayoutMs` | 6.2 [5.1–6.6] | 4.2 [4.1–5.5] | 1.8 [1.7–1.9] | 2.1 [2.0–2.2] | RHF < forminate 3.56×; Formik < forminate 2.91×; RHF < forminate-npm 2.42×; Formik < forminate-npm 1.98×; RHF < Formik 1.22× |
| dependent | `fillWallMs` | 525 [495–527] | 495 [491–530] | 490 [469–515] | 506 [498–515] | – |
| dependent | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| dependent | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| large (50) | `clickToSubmitMs` | 5.8 [4.1–7.5] † | 13.7 [10.5–14.4] | 3.3 [2.7–4.9] † | 8.4 [7.5–8.9] † | forminate < forminate-npm 2.36×; RHF < forminate-npm 4.15×; Formik < forminate-npm 1.63×; RHF < Formik 2.54× |
| large (50) | `fillCommits` | 243 [243–243] | 294 [294–294] | 2 [2–2] | 384 [384–384] | forminate < forminate-npm 1.21×; RHF < forminate 121.5×; forminate < Formik 1.58×; RHF < forminate-npm 147.0×; forminate-npm < Formik 1.31×; RHF < Formik 192.0× |
| large (50) | `fillRenderMs` | 14.7 [14.5–19.1] † | 542 [509–564] | 2.3 [2.0–3.3] † | 144 [141–155] | forminate < forminate-npm 36.9×; RHF < forminate 6.39×; forminate < Formik 9.82×; RHF < forminate-npm 235.7×; Formik < forminate-npm 3.76×; RHF < Formik 62.7× |
| large (50) | `fillTaskMs` | 718 [689–1,118] † | 1,539 [1,425–1,570] | 450 [416–589] † | 1,217 [1,212–1,284] | forminate < forminate-npm 2.14×; RHF < forminate 1.60×; forminate < Formik 1.70×; RHF < forminate-npm 3.42×; Formik < forminate-npm 1.26×; RHF < Formik 2.71× |
| large (50) | `fillScriptMs` | 185 [180–279] † | 905 [879–954] | 53.6 [49.9–65.0] † | 686 [677–715] | forminate < forminate-npm 4.89×; RHF < forminate 3.45×; forminate < Formik 3.71×; RHF < forminate-npm 16.9×; Formik < forminate-npm 1.32×; RHF < Formik 12.8× |
| large (50) | `fillLayoutMs` | 46.3 [43.8–70.3] † | 47.7 [46.9–48.6] | 20.4 [18.5–23.4] † | 20.8 [20.1–21.8] | RHF < forminate 2.27×; Formik < forminate 2.23×; RHF < forminate-npm 2.33×; Formik < forminate-npm 2.29× |
| large (50) | `fillWallMs` | 3,685 [3,674–4,516] | 4,947 [4,686–4,984] | 3,558 [3,541–3,846] | 4,628 [4,585–4,686] | – |
| large (50) | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (50) | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |
| large (200) | `clickToSubmitMs` | 8.5 [7.5–15.4] † | 32.0 [30.4–36.0] | 8.8 [6.3–9.6] † | 11.2 [11.0–11.3] | forminate < forminate-npm 3.77×; RHF < forminate-npm 3.64×; Formik < forminate-npm 2.86×; RHF < Formik 1.27× |
| large (200) | `fillCommits` | 1,094 [1,094–1,094] | 1,295 [1,295–1,295] | 2 [2–2] | 1,786 [1,786–1,786] | forminate < forminate-npm 1.18×; RHF < forminate 547.0×; forminate < Formik 1.63×; RHF < forminate-npm 647.5×; forminate-npm < Formik 1.38×; RHF < Formik 893.0× |
| large (200) | `fillRenderMs` | 67.9 [63.1–70.2] | 6,890 [6,857–7,117] | 5.9 [4.9–8.7] † | 1,636 [1,594–1,652] | forminate < forminate-npm 101.5×; RHF < forminate 11.5×; forminate < Formik 24.1×; RHF < forminate-npm 1167.7×; Formik < forminate-npm 4.21×; RHF < Formik 277.3× |
| large (200) | `fillTaskMs` | 5,480 [4,869–5,655] | 15,302 [15,182–16,123] | 3,910 [3,221–5,254] † | 9,991 [9,619–10,124] | forminate < forminate-npm 2.79×; forminate < Formik 1.82×; RHF < forminate-npm 3.91×; Formik < forminate-npm 1.53×; RHF < Formik 2.56× |
| large (200) | `fillScriptMs` | 1,107 [998–1,115] | 10,646 [10,577–11,352] | 249 [219–305] † | 6,223 [6,051–6,302] | forminate < forminate-npm 9.62×; RHF < forminate 4.45×; forminate < Formik 5.62×; RHF < forminate-npm 42.8×; Formik < forminate-npm 1.71×; RHF < Formik 25.0× |
| large (200) | `fillLayoutMs` | 239 [217–245] | 249 [236–275] | 168 [141–216] † | 129 [122–140] | RHF < forminate 1.42×; Formik < forminate 1.86×; RHF < forminate-npm 1.49×; Formik < forminate-npm 1.94×; Formik < RHF 1.30× |
| large (200) | `fillWallMs` | 17,330 [15,904–17,920] | 29,473 [29,380–29,507] | 16,403 [15,394–18,258] | 20,585 [20,196–20,620] | – |
| large (200) | `fillConsoleLogs` | 0 [0–0] | 0 [0–0] | 0 [0–0] | 0 [0–0] | – |
| large (200) | `valuesPass` | 1 [1–1] | 1 [1–1] | 1 [1–1] | 1 [1–1] | – |

</details>

<details>
<summary>Memory (4 metrics × 9 forms)</summary>

| Form | Metric | forminate | forminate-npm | RHF | Formik | Meaningful differences |
|---|---|---:|---:|---:|---:|---|
| login | `heapUsedKB` | 2,193 [2,193–2,193] | 2,582 [2,582–2,582] | 2,495 [2,495–2,498] | 2,209 [2,209–2,209] | – |
| login | `heapAboveBlankKB` | 510 [510–510] | 900 [900–900] | 813 [813–815] | 527 [527–527] | forminate < forminate-npm 1.76×; forminate < RHF 1.59×; RHF < forminate-npm 1.11×; Formik < forminate-npm 1.71×; Formik < RHF 1.54× |
| login | `domNodes` | 59 [59–59] | 63 [63–63] | 44 [44–44] | 44 [44–44] | RHF < forminate 1.34×; Formik < forminate 1.34×; RHF < forminate-npm 1.43×; Formik < forminate-npm 1.43× |
| login | `jsEventListeners` | 173 [173–173] | 173 [173–173] | 170 [170–170] | 170 [170–170] | all comparable |
| signup | `heapUsedKB` | 2,220 [2,220–2,220] | 2,632 [2,632–2,632] | 2,557 [2,557–2,557] | 2,251 [2,251–2,251] | – |
| signup | `heapAboveBlankKB` | 538 [538–538] | 950 [949–950] | 875 [874–875] | 568 [568–569] | forminate < forminate-npm 1.77×; forminate < RHF 1.63×; Formik < forminate-npm 1.67×; Formik < RHF 1.54× |
| signup | `domNodes` | 81 [81–81] | 85 [85–85] | 56 [56–56] | 56 [56–56] | RHF < forminate 1.45×; Formik < forminate 1.45×; RHF < forminate-npm 1.52×; Formik < forminate-npm 1.52× |
| signup | `jsEventListeners` | 177 [177–177] | 177 [177–177] | 172 [172–172] | 172 [172–172] | all comparable |
| contact | `heapUsedKB` | 2,229 [2,229–2,229] | 2,620 [2,620–2,620] | 2,525 [2,525–2,525] | 2,244 [2,244–2,244] | – |
| contact | `heapAboveBlankKB` | 547 [547–547] | 938 [937–938] | 842 [842–843] | 562 [561–562] | forminate < forminate-npm 1.72×; forminate < RHF 1.54×; RHF < forminate-npm 1.11×; Formik < forminate-npm 1.67×; Formik < RHF 1.50× |
| contact | `domNodes` | 111 [111–111] | 116 [116–116] | 89 [89–89] | 89 [89–89] | RHF < forminate 1.25×; Formik < forminate 1.25×; RHF < forminate-npm 1.30×; Formik < forminate-npm 1.30× |
| contact | `jsEventListeners` | 175 [175–175] | 175 [175–175] | 171 [171–171] | 171 [171–171] | all comparable |
| shipping | `heapUsedKB` | 2,350 [2,350–2,350] | 2,816 [2,816–2,816] | 2,597 [2,592–2,598] | 2,333 [2,333–2,333] | – |
| shipping | `heapAboveBlankKB` | 668 [668–668] | 1,133 [1,133–1,134] | 915 [910–916] | 650 [650–650] | forminate < forminate-npm 1.70×; forminate < RHF 1.37×; RHF < forminate-npm 1.24×; Formik < forminate-npm 1.74×; Formik < RHF 1.41× |
| shipping | `domNodes` | 204 [204–204] | 208 [208–208] | 160 [160–160] | 160 [160–160] | RHF < forminate 1.27×; Formik < forminate 1.27×; RHF < forminate-npm 1.30×; Formik < forminate-npm 1.30× |
| shipping | `jsEventListeners` | 187 [187–187] | 187 [187–187] | 177 [177–177] | 177 [177–177] | all comparable |
| profile | `heapUsedKB` | 2,205 [2,205–2,205] | 2,650 [2,650–2,650] | 2,531 [2,531–2,531] | 2,226 [2,226–2,226] | – |
| profile | `heapAboveBlankKB` | 523 [523–523] | 967 [967–968] | 849 [849–849] | 544 [544–544] | forminate < forminate-npm 1.85×; forminate < RHF 1.62×; RHF < forminate-npm 1.14×; Formik < forminate-npm 1.78×; Formik < RHF 1.56× |
| profile | `domNodes` | 174 [174–174] | 182 [182–182] | 132 [132–132] | 132 [132–132] | RHF < forminate 1.32×; Formik < forminate 1.32×; RHF < forminate-npm 1.38×; Formik < forminate-npm 1.38× |
| profile | `jsEventListeners` | 195 [195–195] | 195 [195–195] | 181 [181–181] | 181 [181–181] | all comparable |
| conditional | `heapUsedKB` | 2,139 [2,139–2,139] | 2,745 [2,745–2,745] | 2,484 [2,481–2,484] | 2,174 [2,174–2,174] | – |
| conditional | `heapAboveBlankKB` | 457 [457–457] | 1,062 [1,062–1,062] | 801 [799–801] | 492 [491–492] | forminate < forminate-npm 2.33×; forminate < RHF 1.75×; RHF < forminate-npm 1.32×; Formik < forminate-npm 2.16×; Formik < RHF 1.63× |
| conditional | `domNodes` | 73 [73–73] | 77 [77–77] | 56 [56–56] | 56 [56–56] | RHF < forminate 1.30×; Formik < forminate 1.30×; RHF < forminate-npm 1.38×; Formik < forminate-npm 1.38× |
| conditional | `jsEventListeners` | 179 [179–179] | 179 [179–179] | 173 [173–173] | 173 [173–173] | all comparable |
| dependent | `heapUsedKB` | 2,144 [2,144–2,144] | 2,515 [2,515–2,515] | 2,424 [2,424–2,424] | 2,147 [2,147–2,147] | – |
| dependent | `heapAboveBlankKB` | 462 [462–462] | 833 [833–833] | 742 [742–742] | 465 [465–465] | forminate < forminate-npm 1.80×; forminate < RHF 1.61×; RHF < forminate-npm 1.12×; Formik < forminate-npm 1.79×; Formik < RHF 1.60× |
| dependent | `domNodes` | 119 [119–119] | 123 [123–123] | 101 [101–101] | 101 [101–101] | RHF < forminate 1.18×; Formik < forminate 1.18×; RHF < forminate-npm 1.22×; Formik < forminate-npm 1.22× |
| dependent | `jsEventListeners` | 173 [173–173] | 173 [173–173] | 170 [170–170] | 170 [170–170] | all comparable |
| large (50) | `heapUsedKB` | 2,608 [2,608–2,608] | 3,234 [3,234–3,234] | 2,919 [2,919–2,919] | 2,514 [2,514–2,514] | – |
| large (50) | `heapAboveBlankKB` | 926 [926–926] | 1,552 [1,551–1,552] | 1,237 [1,237–1,237] | 832 [832–832] | forminate < forminate-npm 1.68×; forminate < RHF 1.34×; Formik < forminate 1.11×; RHF < forminate-npm 1.25×; Formik < forminate-npm 1.86×; Formik < RHF 1.49× |
| large (50) | `domNodes` | 531 [531–531] | 534 [534–534] | 378 [378–378] | 378 [378–378] | RHF < forminate 1.41×; Formik < forminate 1.41×; RHF < forminate-npm 1.41×; Formik < forminate-npm 1.41× |
| large (50) | `jsEventListeners` | 267 [267–267] | 267 [267–267] | 217 [217–217] | 217 [217–217] | RHF < forminate 1.23×; Formik < forminate 1.23×; RHF < forminate-npm 1.23×; Formik < forminate-npm 1.23× |
| large (200) | `heapUsedKB` | 3,994 [3,994–4,000] | 4,928 [4,894–4,935] | 4,378 [4,374–4,379] | 3,449 [3,448–3,449] | – |
| large (200) | `heapAboveBlankKB` | 2,311 [2,311–2,318] | 3,246 [3,211–3,252] | 2,695 [2,691–2,697] | 1,766 [1,766–1,766] | forminate < forminate-npm 1.40×; forminate < RHF 1.17×; Formik < forminate 1.31×; RHF < forminate-npm 1.20×; Formik < forminate-npm 1.84×; Formik < RHF 1.53× |
| large (200) | `domNodes` | 2,031 [2,031–2,031] | 2,034 [2,034–2,034] | 1,428 [1,428–1,428] | 1,428 [1,428–1,428] | RHF < forminate 1.42×; Formik < forminate 1.42×; RHF < forminate-npm 1.42×; Formik < forminate-npm 1.42× |
| large (200) | `jsEventListeners` | 567 [567–567] | 567 [567–567] | 367 [367–367] | 367 [367–367] | RHF < forminate 1.54×; Formik < forminate 1.54×; RHF < forminate-npm 1.54×; Formik < forminate-npm 1.54× |

</details>

## Functional results

Every variant must submit the spec's values after a valid fill (after normalisation, listed below), show exactly the spec's error texts on an empty submit, and pass the spec's behaviour checks (`conditional` and `dependent` only). 9 form × variant rows have a finding.

| Form | Variant | Fill: values submitted | Spec checks | Empty submit: error texts | Other findings |
|---|---|---|---|---|---|
| login | forminate | pass 6/6 | – | match | none |
| login | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "Email is required", "Password is required"; shown instead "This field is required." ×2 | none |
| login | RHF | pass 6/6 | – | match | none |
| login | Formik | pass 6/6 | – | match | none |
| signup | forminate | pass 6/6 | – | match | none |
| signup | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "Full name is required", "Email is required", "Password is required" and 2 more; shown instead "This field is required." ×5 | none |
| signup | RHF | pass 6/6 | – | match | none |
| signup | Formik | pass 6/6 | – | match | none |
| contact | forminate | pass 6/6 | – | match | none |
| contact | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "Name is required", "Email is required", "Please choose a subject", "Message is required"; shown instead "This field is required." ×4 | none |
| contact | RHF | pass 6/6 | – | match | none |
| contact | Formik | pass 6/6 | – | match | none |
| shipping | forminate | pass 6/6 | – | match | none |
| shipping | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "First name is required", "Last name is required", "Email is required" and 6 more; shown instead "This field is required." ×9 | none |
| shipping | RHF | pass 6/6 | – | match | none |
| shipping | Formik | pass 6/6 | – | match | none |
| profile | forminate | pass 6/6 | – | match | none |
| profile | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "Username is required", "Date of birth is required", "Please select an option", "Pick at least one interest"; shown instead "This field is required." ×4 | none |
| profile | RHF | pass 6/6 | – | match | none |
| profile | Formik | pass 6/6 | – | match | none |
| conditional | forminate | pass 6/6 | pass 1/1 | match | none |
| conditional | forminate-npm | pass 6/6 | FAIL 0/1: "employed shows 2 more fields; empty submit then shows 3 errors" (errors shown: "This field is required.", "This field is required.", "This field is required."; onSubmit called: no; same number of errors as expected, different text) | differs in 6/6 runs: missing "Full name is required", "Please select your employment status"; shown instead "This field is required." ×2 | none |
| conditional | RHF | pass 6/6 | pass 1/1 | match | none |
| conditional | Formik | pass 6/6 | pass 1/1 | match | none |
| dependent | forminate | pass 6/6 | pass 2/2 | match | none |
| dependent | forminate-npm | pass 6/6 | FAIL 1/2: "changing the country resets the chosen city in the form state (submit then shows only the city error, onSubmit not called)" (errors shown: "This field is required."; onSubmit called: no; same number of errors as expected, different text) | differs in 6/6 runs: missing "Please choose a country", "Please choose a city", "Postal code is required"; shown instead "This field is required." ×3 | none |
| dependent | RHF | pass 6/6 | pass 2/2 | match | none |
| dependent | Formik | pass 6/6 | pass 2/2 | match | none |
| large (50) | forminate | pass 6/6 | – | match | none |
| large (50) | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "Field 1 is required", "Field 2 is required", "Field 3 is required" and 47 more; shown instead "This field is required." ×50 | none |
| large (50) | RHF | pass 6/6 | – | match | none |
| large (50) | Formik | pass 6/6 | – | match | none |
| large (200) | forminate | pass 6/6 | – | match | none |
| large (200) | forminate-npm | pass 6/6 | – | differs in 6/6 runs: missing "Field 1 is required", "Field 2 is required", "Field 3 is required" and 197 more; shown instead "This field is required." ×200 | none |
| large (200) | RHF | pass 6/6 | – | match | none |
| large (200) | Formik | pass 6/6 | – | match | none |

<details>
<summary>Normalisation notes (13)</summary>

- login · forminate: rememberMe: "true" read as true
- login · forminate-npm: rememberMe: "true" read as true
- signup · forminate: acceptTerms: "true" read as true
- signup · forminate-npm: acceptTerms: "true" read as true
- shipping · forminate: address2: absent/undefined read as ""
- shipping · forminate-npm: address2: absent/undefined read as ""
- conditional · forminate: university: absent/undefined read as ""
- conditional · forminate-npm: university: absent/undefined read as ""
- conditional · RHF: university: absent/undefined read as ""
- dependent · forminate: expectValue city="": DOM value matched after 1–2 ms
- dependent · forminate-npm: expectValue city="": DOM value matched after 1–3 ms
- dependent · RHF: expectValue city="": DOM value matched after 1–2 ms
- dependent · Formik: expectValue city="": DOM value matched after 1–2 ms

</details>

## Lines of code

Non-blank, non-comment lines of each implementation file (the same counter as the benchmark UI). Both react-forminate variants run the same form files; they differ only in the library build underneath (this branch or the published 1.1.0-beta.15). Shared files (`form.css`, `dependent/data.ts`) are not counted for anyone. Fewer lines is not automatically better: react-forminate's forms are mostly a configuration object, the others are JSX plus a schema.

| Form | react-forminate (one file for both builds) | React Hook Form + zod | Formik + Yup |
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

gzip -9 of the same-origin JS and CSS files each cold load (no throttling) requested, read from the build output, minus the files the blank page of the same build requested (React, the harness). "Before ready" counts the files requested before the form was ready; "all" adds what arrived within 500 ms after the first paint (react-forminate 1.1.0-beta.15 preloads its other field types when idle; this branch imports the field types a form needs before its first render and preloads nothing else). Sizes are in KB (1024 bytes) and do not depend on the run.

| Form | forminate: before ready (all) | forminate-npm: before ready (all) | RHF: before ready (all) | Formik: before ready (all) |
|---|---:|---:|---:|---:|
| login | 20.8 (20.8) | 18.1 (18.1) | 39.2 (39.2) | 25.7 (25.7) |
| signup | 20.9 (20.9) | 18.2 (18.2) | 39.4 (39.4) | 25.9 (25.9) |
| contact | 20.9 (20.9) | 18.1 (18.1) | 39.3 (39.3) | 25.9 (25.9) |
| shipping | 21.0 (21.0) | 18.0 (18.0) | 39.6 (39.6) | 26.2 (26.2) |
| profile | 21.0 (21.0) | 20.1 (20.1) | 39.6 (39.6) | 26.2 (26.2) |
| conditional | 20.9 (20.9) | 18.1 (18.1) | 39.5 (39.5) | 26.0 (26.0) |
| dependent | 21.3 (21.3) | 18.3 (18.3) | 39.6 (39.6) | 26.2 (26.2) |
| large (50) | 20.8 (20.8) | 17.2 (17.2) | 39.1 (39.1) | 25.7 (25.7) |
| large (200) | 20.8 (20.8) | 17.2 (17.2) | 39.1 (39.1) | 25.7 (25.7) |

**Library-only code**: files a variant requested on any form that no other variant and no blank page requested, minus the form implementations themselves. For RHF this includes zod and the resolver, for Formik Yup.

| Variant | gzip KB | Files | Built from |
|---|---:|---:|---|
| react-forminate (this branch) | 20.4 | 2 | `_index-BVj9Jxql-CKBsl-5O.js`, `../dist/react-forminate.css` |
| react-forminate 1.1.0-beta.15 (npm) | 19.5 | 9 | `_FieldComponents-Yydvd5n1-B8-q71DM.js`, `node_modules/react-forminate-npm/dist/index-BDeavnq3.js`, `node_modules/react-forminate-npm/dist/index-B_F-3WpV.js`, `node_modules/react-forminate-npm/dist/index-BdFm4rpX.js`, `node_modules/react-forminate-npm/dist/index-BwgH9kdB.js`, `node_modules/react-forminate-npm/dist/index-CPrB8sCJ.js`, … |
| React Hook Form + zod | 38.2 | 1 | `_schemas-Dt6949Nz.js` |
| Formik + Yup | 24.8 | 1 | `_index.esm-BLr4g3jq.js` |

| Baseline | Size |
|---|---|
| blank page (this branch's build) | 80.6 KB in 1 file |
| blank page (npm build) | 80.6 KB in 1 file |

## Root-cause analysis (react-forminate)



The 14 December report found four causes for react-forminate's runtime cost, in this branch before the performance
work. Sections 1–4 below say what each cause was, what the branch changed, and what this run measured. Section 5 is
about what still separates react-forminate from React Hook Form and Formik.

Line references are to this branch's source in `../src` (the build measured as "react-forminate (this branch)").
1.1.0-beta.15 still has causes 1, 2 and 4. Cause 3 came in after beta.15: the 14 December run points the same way, with a re-mount at 200 fields of 33.2 ms on that branch against 22.9 ms on beta.15. That makes beta.15 the in-session
reference for "before". The performance commit changed all of this at once, so this run cannot split an improvement
between the changes that went into it. Measured numbers below come from the run in this report.

### 1. Every change re-rendered every field: fixed

**What it was.** `FormProvider` kept `values`, `errors`, `touched` and `blurred` as whole objects in `useState`
and published them through React context, which has no selectors. The actions closed over `values`, so the
actions context changed on every keystroke too. The legacy `FormContext` value was a new object literal on every
provider render. Every field read whole-form state through these contexts, so any change to any field re-rendered
every field, about five components per field (from reading the code, not measured), and `React.memo` could not stop it because context bypasses `memo`.

**What changed.**

- Form state lives in a store created once per form (`createFormStore`, `src/context/formStore.ts:52-84`). An
  update replaces only the slice it changes and is dropped when nothing changed (`:68-81`).
- Components subscribe with `useFormWatch` (`src/hooks/formStoreHooks.ts:138-151`), built on
  `useSyncExternalStore`. Its `FormWatcher` (`:79-134`) gives React a new snapshot only when an entry the component
  read changed. A field reads its own value, error, touched and blurred flags (`src/hooks/useOptimizedField.ts:17-20`,
  `src/hooks/useField.ts:32-36`) and the values its computed props and visibility depend on
  (`useProcessedField`, `formStoreHooks.ts:156-185`). The whole-form `formContext` a field passes on is built only
  when something reads it (`useOptimizedField.ts:63`).
- The actions are created once per form (`createFormController`, `src/context/FormProvider.tsx:94`) and read the
  current state from the store when called, so they never change after mount.
- The public contexts are still provided for code that reads them directly (`LegacyContexts`,
  `FormProvider.tsx:325`, with a memoised legacy value). The built-in fields no longer read them.

**Measured.** While typing 20 characters at CPU 1×, React renders for
3.1 ms on `login` and 3.5 ms on
`large@200`: the cost no longer grows with the number of fields. beta.15 renders for
18.3 and 129 ms, and Formik
for 11.1 and 41 ms. Filling `large@200`
costs 67.9 ms of render time against
6,890 ms for beta.15. A keystroke on `large@200` at CPU 4× takes
15.8 ms to the next frame, against
35.1 ms for beta.15. The number of commits did not change
(20 for 20 keystrokes in both builds); what each commit re-renders did.

### 2. Cold load waited for React's Suspense throttle: fixed

**What it was.** Every field type was a separate `React.lazy` chunk, each field had its own `Suspense` boundary,
and the form stayed hidden (`opacity: 0`, no submit button) until every field had signalled that it loaded.
React 19 reveals resolved Suspense content no sooner than 300 ms after a fallback was last shown or hidden
(`FALLBACK_THROTTLE_MS`), so the first load waited about 300 ms, and twice that when a chunk arrived after the
first reveal. beta.15 still shows it: ready after 360 ms on `login` and
653 ms on `conditional` with no throttling, in
3 and 6 commits.

**What changed.**

- The field types most forms use (the text-like inputs, date, select, radio, checkbox and textarea) are bundled
  (`src/components/DynamicFormField/fieldRegistry.ts:21-34`). The others (group, container, gridview, spacer, file,
  content, multiSelect, button) are imported on demand, once per type, without `React.lazy` (`:36-71`), because a
  lazy component suspends on its first render even when its module is already loaded.
- `FormContent` collects the types a schema uses (`extractFieldTypes`, `src/components/DynamicForm/FormContent.tsx:81`).
  `useFieldComponents` (`fieldRegistry.ts:102-122`) starts any missing imports during render and reports when they
  have all arrived (`FormContent.tsx:84`). A form made of bundled types renders completely in its first commit.
- Only a type added with `registerField` keeps a `Suspense` boundary (`DynamicFormField.tsx:138-139`), since such a
  component may be lazy itself. None of these forms uses one. `LoadSignal` and the per-field load gate are gone.

**Measured.** With no throttling, react-forminate is ready after 47.0 ms on `login`,
47.0 ms on `conditional` and 62.5 ms on
`large@200`, in 1 commit. Formik takes 50.3,
49.5 and 62.6 ms, and RHF
53.5, 53.5 and 73.1 ms.
From mount to ready takes 10.9 ms on `login`, against
323 ms for beta.15, and the page requests
4 JS and CSS files before ready instead of
7. At CPU 4× the 200-field form is ready after
201 ms, against 199 ms for Formik and
573 ms for beta.15. With CPU 4× and the slow network it is
1,075 ms on `login`, against 1,098 ms for Formik
and 1,167 ms for RHF.

### 3. This branch mounted large forms more slowly than beta.15: fixed

**What it was.** After beta.15, a field reported that it had loaded from a `LoadSignal` child's `useEffect` instead
of its ref callback, so the opacity gate opened a task later and the hidden form was laid out and painted twice.
On 14 December the branch re-mounted `large@200` in 33.2 ms against 22.9 ms for beta.15. The cause was suspected
then but not isolated.

**What changed.** `LoadSignal` is gone with the load gate (section 2). The DOM-attribute whitelist that
`getValidJSXProps` built for every field on every render is now built once per tag (`src/utils/fieldUtils.ts:39-53`).

**Measured.** A warm re-mount of `large@200` takes 8.7 ms, against
22.6 ms for beta.15, 8.4 ms for Formik
and 11.9 ms for RHF. At 50 fields it takes 8.2 ms,
against 14.3 ms for beta.15. Whether the effect or the attribute cache
contributed more was not measured.

### 4. Smaller observations: fixed

- The `console.log` that `useField` made on every observer notification is removed from the source. It was not
  triggered by these forms in either build: both logged 0 lines in every scenario, so this run measures no
  effect from it.
- `FormContent` used to read all values and errors, so it re-rendered on every keystroke. Now it subscribes to
  the errors only (`FormContent.tsx:33-35`) and reads values when the form submits.

### 5. What still separates react-forminate from the others

**Typing and filling: controlled inputs.** react-forminate's inputs are controlled: each keystroke stores the
value, and React commits once (20 commits for 20 keystrokes). RHF's inputs
are uncontrolled, so React does not commit while typing (0). Formik commits twice per
keystroke (40). On `login` the counts are
19 and 38. Its field is `type="email"`, the
browser strips the trailing space from an email input's value, so the space keystroke changes nothing.

Each commit is cheap now, but it is not free. At CPU 4× a keystroke takes
5.0 ms on `signup` against 3.1 ms
for RHF, and 15.8 against
11.1 ms on `large@200`. Over the 20 keystrokes on `signup` at CPU 1×, the
main thread runs 41.5 ms of script, against
14.1 ms for RHF. React's render phase is only
3.2 ms of that. Most of the difference is therefore script outside the
render phase. The candidates are React's commit and scheduling work, react-forminate's change handler and store
update, and the debounced validation. The benchmark does not split script time further, so which of these dominates was not
measured.

Filling `large@200` makes 1,094 commits, about as many as beta.15
(1,295). That is one per changed keystroke, plus the store updates each
field makes on focus (`setTouched`) and blur (`setBlurred`, then validation;
`src/helpers/buildFieldEventHandlers.ts:121-138`). The split between them was not measured. RHF makes
2 commits and Formik 1,786. The fill's main-thread
time is 5,480 ms, against 3,910 ms for RHF and
9,991 ms for Formik. In that time react-forminate runs
1,107 ms of script, against 249 ms for RHF,
and 239 ms of layout, against 168 ms. Only
67.9 ms of it is React render time. RHF avoids the commits altogether with
uncontrolled inputs. Matching it would mean a different input model, not a fix.

**Empty submit.** These are 5 runs per cell of a few milliseconds each, and several have a CV above 20 %, so
read them as rough. By the runner's rule, this branch shows the errors more slowly than beta.15 on three small forms:
`contact` 6.7 against 5.3 ms,
`shipping` 11.8 against 7.5 ms
and `conditional` 6.5 against
4.6 ms. On `signup` (9.6
against 6.9 ms) and `dependent` the median is higher too, but within
the noise. On `large@200` it is faster:
27.2 against 37.7 ms. Both builds
make 3 commits with about the same render time
(1.5 against 1.4 ms on `shipping`). The extra
time is script outside the render phase (9.4 against
5.9 ms). The difference predates the performance work: on 14 December the branch
was already slower than beta.15 on four forms, and this run's branch ÷ that run's branch is 0.97× for the empty
submit, with beta.15 at 1.03× (see "What changed"). The two builds also show different error texts, because beta.15 ignores
`requiredMessage`. The cause was not isolated.

RHF is faster on the larger forms: 17.5 ms on `large@200`, in
1 commit. After the click, the main thread is busy for
157 ms with react-forminate and 45.0 ms with RHF.
Layout accounts for 45.9 ms of that, against 2.0 ms
for RHF and 2.0 ms for Formik. beta.15 spends
44.3 ms, so this predates the performance work too. Where the layout comes
from was not measured.

**Memory and mounting on large forms: Formik is leaner.** Above the blank page, react-forminate's heap is
510 KB on `login`, against 527 KB for
Formik and 813 KB for RHF. At 200 fields it is
2,311 KB, against 1,766 KB for
Formik and 2,695 KB for RHF. Comparing the medians at 50 and 200 fields, each
extra field adds about 9.2 KB of heap with react-forminate, 6.2 KB with Formik and 9.7 KB with RHF. On the seven
smaller forms react-forminate's median is the lowest on six, but within the noise of Formik's by the runner's
rule. The same forms also give react-forminate more DOM:
2,031 DOM nodes and 567 JS event
listeners at 200 fields, against 1,428 and
367 for Formik and RHF. That is about 10 nodes and 2 listeners per field
against 7 and 1. beta.15 has the same markup (2,034 nodes,
567 listeners), so the performance work did not change it.
Whether the extra markup, the store or the per-field subscriptions account for the extra heap per field was not
measured.

A warm re-mount is still slower than Formik's on `login`, `signup`, `shipping` and `large@50`:
4.1 against 3.5 ms on `login`. React's render
work up to ready (cold load, no throttling) is also larger on the small forms:
4.8 against 3.5 ms on `login`. At
200 fields it is the same: 14.8 against
14.6 ms.

**Download: every form pays for the bundled types.** Before ready, a form requests
20.8 KB gzip on `login` and 20.8 KB on `large@200`. That
is against 18.1 and 17.2 KB for beta.15. Since
the common field types are in the main chunk, the size no longer depends on which types a form uses. The 200-field
form, which has only text inputs, now also downloads the date, select, radio, checkbox and textarea components, and
pays the most: 3.6 KB more than with beta.15. `profile` uses all six bundled types and pays 0.9 KB more. The
library's own code is 20.4 KB in 2 files, against 21.2 KB in 9 files on 14 December, so the branch did not grow
overall: forms that used few types now pay for the others. react-forminate still downloads less than Formik + Yup
(25.7 KB) and RHF + zod (39.2 KB).


## Pros and cons

### react-forminate

**Pros**
- **Least code:** 541 lines in total against 642 (Formik) and 683 (RHF), and the shortest in 7 of 8 forms. Forms
  are a data schema, not JSX.
- **Smallest download of the three:** about 21 KB gzip per form above the shared React baseline, with no separate
  validation library. Formik + Yup needs about 26 KB and RHF + zod about 39 KB.
- **Fast first load (this branch):** as fast as Formik and never slower than RHF; faster than RHF on 8 of the 27
  form × condition combinations. There is no Suspense delay for the built-in field types.
- **Built in:**
  - labels, error rendering with `role="alert"`, ARIA attributes;
  - conditional `visibility`;
  - computed props;
  - API-driven options;
  - grid layout;
  - skeletons.

  RHF and Formik leave all of these to you.
- **Large forms against Formik:** about 4× faster per keystroke at 200 fields with 4× CPU (15.8 against 61.6 ms),
  and about half the main-thread time to fill them (5.5 against 10.0 s).
- **Memory:** less than RHF on every form, and about the same as Formik on ordinary forms.

**Cons**
- **Slower than RHF at runtime:**
  - typing takes 5.0–6.7 ms per keystroke on small forms at 4× CPU, against 3.1–4.3 ms;
  - filling 200 fields takes 1.4× RHF's main-thread time;
  - the empty submit at 200 fields takes 27 ms against 17.5 ms.

  The inputs are controlled, so every keystroke is a React commit. That is now cheap, but it is not free.
- **Heavier than Formik on large forms:** 2.3 MB against 1.8 MB above a blank page at 200 fields, and about 10 DOM
  nodes and 2 event listeners per field against 7 and 1. A re-mount is up to about 1.7 ms slower on small forms.
- **Larger download than beta.15:** 0.9–3.6 KB more per form. A form of text inputs also downloads the select,
  radio, checkbox, textarea and date components.
- **Gaps found while building the forms** (on 14 December; the forms did not change, and only the checkbox value
  was re-checked in this run):
  - The dependent-select reset needs a provider wrapper and a sync component. Without it, the select shows "Berlin"
    but submits "Osaka".
  - Computed `options` aren't typed.
  - A single checkbox submits the string `"true"`. This run still normalises it.
  - Radio and checkbox options have no `name` attribute; radios share duplicate ids and are announced by the group
    label instead of their own label.
  - The default `url` rule accepts relative input.
  - Every form needs an `if (isValid)` wrapper in `onSubmit`.
- **Maturity:**
  - It is still in beta. npm `latest` is 1.1.0-beta.15, last published 2025-08-26. On 14 December it had about 127
    downloads a week and one maintainer.
  - The performance work and the `requiredMessage` fix are on this branch and not released. The published beta.15
    still shows the generic "This field is required." on every form. In this run that fails the `conditional`
    check and one of the two `dependent` checks, both only on the error text.

### React Hook Form + zod

**Pros**
- **Fastest at runtime:**
  - 0 React commits while typing;
  - about 3–4 ms per keystroke on the small forms;
  - 2–6 ms of render to fill a 50- or 200-field form;
  - the best scaling to 200 fields.
- **Mature and active** (on 14 December): about 70 M downloads a week, and version 7.93.0 released 2026-12-05, the
  version measured here. v8 is in beta. Excellent TypeScript inference from the zod schema.
- **Close to native HTML:** uncontrolled inputs with `register`, so it works with any markup or design system.

**Cons**
- **Biggest download:** about 39 KB gzip. RHF, the resolver and zod 4 ship as one chunk, so the split wasn't
  measured; zod is probably a large share. RHF's built-in rules, or a smaller validator, would cut it.
- **Most memory** of the three on ordinary forms: 0.74–0.91 MB above a blank page.
- **Slowest first load** of the three: the highest median on every form and condition, though often within the
  noise. The gap is a few ms on small forms with a fast CPU, about 10–30 ms on the 200-field form, and 80–120 ms
  behind the fastest on the slow network.
- **Most code:** the longest in 6 of 8 forms, because every field's label, input and error are written by hand.
- **More patterns to learn for some cases:**
  - Conditional fields need `shouldUnregister` plus `.optional()`.
  - Cross-field re-validation needs `deps`.
  - zod checks must be ordered carefully, because only the first error is shown.

### Formik + Yup

**Pros**
- **Fast first load:** as fast as react-forminate, and ahead of RHF on the 200-field form.
- **Fastest re-mount** (2.9–8.4 ms) and **the least memory on large forms**: 1.8 MB above a blank page at 200 fields.
- A simple mental model: `<Formik>`, `<Field>`, `<ErrorMessage>`, and the whole state in one place.
- Mid-sized download: about 26 KB gzip with Yup.

**Cons**
- **Re-renders the whole form twice per keystroke** (40 commits for 20 keys, 38 on login) and validates the whole schema on every
  change. On the 200-field form that is 61.6 ms per keystroke at 4× CPU, the slowest typing of the three and well
  over a 16 ms frame. Filling that form takes 10 s of main-thread time.
- **Maintenance** (on 14 December):
  - The last release, 2.4.9, came on 2025-11-10, after an 18-month gap.
  - v3 has been stalled since 2020.
  - npm lists a single maintainer.
- Small papercuts: `<ErrorMessage>` can't take `role` without a wrapper component, and hidden fields keep their
  values.

## Recommendations

**For react-forminate, in order of payoff:**
1. **Release this branch.** The faster first load, the per-field re-rendering and the `requiredMessage` fix reach
   users only then.
   - Before releasing, look at the empty-submit difference against beta.15 on the small forms. It is a few ms, it
     predates the performance work, and its cause is not known.
   - Re-run `npm run bench -- --forms large` on the release build.
2. **Decide whether the bundled field types are the right trade.** Every form now pays 0.9–3.6 KB more than with
   beta.15, in exchange for the 300 ms. If the extra bytes matter, measure splitting off the less common bundled
   types before doing it. `npm run budget` keeps the size from growing unnoticed.
3. **If runtime against RHF matters,** profile a single keystroke and a fill on `large@200`.
   - Most of the remaining script time is outside React's render phase, and this benchmark does not split it.
   - The layout during an empty submit is about 22× RHF's at 200 fields (45.9 and 44.3 ms against 2.0 ms) in both builds. `scrollToFirstError` is a
     candidate to test.
   - So are the 3 extra DOM nodes and 1 extra listener per field.

   Matching RHF fully would need uncontrolled inputs, which is a different design.
4. Fix the gaps listed in the cons: dependent reset, typed computed options, boolean checkbox values, option-group
   accessibility.
5. **Change the marketing.**
   - Claim "less code" and "small bundle", which these numbers support, but at the measured size. The blog says
     about 43% less code (83 against 146/149 lines). Here it is 16–21% less overall, and only 7% less than Formik on
     the sign-up form. Line counts also depend on formatting.
   - After the release, "Performance" is supported for first load, and against Formik on large forms. It is not
     supported as "faster than React Hook Form".
6. Keep this benchmark as a release check. `npm run build && npm run bench -- --quick` takes a few minutes, and
   `npm run budget` checks the bundle. The full run behind this report took about 85 minutes.

**Choosing a library today:**
- **Runtime performance on large forms, or a long-lived project:** React Hook Form. It is fastest at runtime and the
  most mature; its costs are more code, more memory and a bigger bundle with zod.
- **Schema-driven forms where less code matters:** react-forminate, once this branch is released. Its load time is
  then as good as the others', and its runtime cost is invisible on small and medium forms. It is still a beta with
  one maintainer. With the published beta.15 the 0.3–0.6 s delay before the form appears remains.
- **Formik:** only for existing codebases. It loads, mounts and uses memory well, but its large-form typing cost and
  its maintenance status make it a weak choice for new projects.

## Methodology and limitations

**Procedure.** 2768 page loads in 86 minutes of measuring. Every measurement opens a fresh browser context (cold cache, no shared state) on a production build served by `vite preview` on 127.0.0.1: `dist/` for this branch, `dist-npm/` for the npm build, the same React in both. Variants are interleaved round by round in a seeded random order, so drift in machine state (temperature, background load) spreads over all variants instead of landing on one. React render time comes from `<Profiler>` with `react-dom/profiling` for every variant; main-thread time from CDP `Performance.getMetrics`; readiness from a `MutationObserver` that waits until every control of the spec is visible and the submit button exists. The README in the benchmark folder defines every metric.

**Statistics.** Per variant, form and metric: median, p25, p75 (R type 7), p95, min, max, mean, sd and CV over the measured runs. Meaningful = medians differ by more than 10 % and the IQRs do not overlap; fewer than 5 runs on either side gives no verdict. The report applies the rule to all 6 pairs of variants (the runner's console summary covers four). With 5–10 runs, quartiles are coarse: a "meaningful" verdict is strong evidence of a real difference on this machine; "comparable" means no difference was demonstrated, not that there is none.

**Noisy results.** 88 of 396 charted medians have a coefficient of variation above 20 % (marked †). Treat them as rough. The CV uses the mean and standard deviation, so a single outlier run inflates it: a high CV next to a tight IQR means a stable median with an occasional outlier, while a wide IQR means the whole distribution is spread. Most of these are metrics of a few milliseconds (warm re-mounts, keystrokes at CPU 1×, empty submit), where scheduling jitter of 1–3 ms is a large fraction.

<details>
<summary>Charted results with CV above 20 % (88)</summary>

| Scenario | Form | Variant | Metric | Median [p25–p75] | CV | n |
|---|---|---|---|---:|---:|---:|
| fill | dependent | RHF | `clickToSubmitMs` | 2.1 [2.0–4.6] | 51 % | 5 |
| fill | conditional | forminate-npm | `clickToSubmitMs` | 4.8 [4.7–9.9] | 44 % | 5 |
| fill | large (50) | forminate | `clickToSubmitMs` | 5.8 [4.1–7.5] | 42 % | 5 |
| fill | large (200) | forminate | `clickToSubmitMs` | 8.5 [7.5–15.4] | 41 % | 5 |
| fill | profile | RHF | `clickToSubmitMs` | 4.0 [2.1–4.9] | 41 % | 5 |
| fill | large (50) | RHF | `clickToSubmitMs` | 3.3 [2.7–4.9] | 41 % | 5 |
| fill | login | RHF | `fillRenderMs` | 0.20 [0.20–0.40] | 39 % | 5 |
| fill | signup | RHF | `fillRenderMs` | 0.10 [0.10–0.20] | 39 % | 5 |
| fill | dependent | forminate-npm | `clickToSubmitMs` | 5.3 [5.2–5.9] | 38 % | 5 |
| submit | signup | forminate | `clickToErrorsMs` | 9.6 [6.8–12.1] | 38 % | 5 |
| fill | profile | forminate | `clickToSubmitMs` | 5.6 [3.6–6.0] | 38 % | 5 |
| fill | large (50) | RHF | `fillRenderMs` | 2.3 [2.0–3.3] | 36 % | 5 |
| submit | shipping | forminate-npm | `clickToErrorsMs` | 7.5 [6.9–7.8] | 36 % | 5 |
| fill | conditional | RHF | `fillRenderMs` | 0.80 [0.60–0.90] | 36 % | 5 |
| warm | profile | RHF | `mountReadyMs` | 6.1 [4.2–6.6] | 35 % | 10 |
| fill | conditional | RHF | `clickToSubmitMs` | 5.2 [3.4–5.2] | 35 % | 5 |
| submit | login | forminate-npm | `clickToErrorsMs` | 6.5 [6.2–8.7] | 34 % | 5 |
| fill | profile | forminate-npm | `clickToSubmitMs` | 8.4 [8.3–10.0] | 34 % | 5 |
| fill | conditional | forminate | `clickToSubmitMs` | 5.9 [4.6–8.8] | 34 % | 5 |
| fill | contact | RHF | `clickToSubmitMs` | 3.0 [2.4–3.2] | 34 % | 5 |
| fill | shipping | Formik | `clickToSubmitMs` | 6.4 [4.4–6.8] | 34 % | 5 |
| fill | conditional | Formik | `fillRenderMs` | 36.3 [20.1–37.8] | 34 % | 5 |
| fill | login | Formik | `clickToSubmitMs` | 5.8 [5.0–5.9] | 33 % | 5 |
| warm | shipping | Formik | `mountReadyMs` | 3.5 [2.6–4.3] | 33 % | 10 |
| typing:cpu1 | large (200) | forminate | `keyLatencyMedianMs` | 9.5 [5.5–9.7] | 33 % | 10 |
| fill | login | forminate | `clickToSubmitMs` | 4.7 [4.5–4.8] | 32 % | 5 |
| fill | login | RHF | `clickToSubmitMs` | 4.4 [3.0–5.0] | 32 % | 5 |
| fill | shipping | forminate-npm | `fillRenderMs` | 70.2 [67.0–111] | 32 % | 5 |
| fill | profile | RHF | `fillRenderMs` | 0.50 [0.40–0.60] | 32 % | 5 |
| fill | conditional | forminate | `fillRenderMs` | 13.6 [9.0–15.0] | 32 % | 5 |
| warm | contact | RHF | `mountReadyMs` | 5.5 [4.2–5.7] | 31 % | 10 |
| submit | dependent | forminate-npm | `clickToErrorsMs` | 5.7 [5.7–7.6] | 30 % | 5 |
| submit | login | RHF | `clickToErrorsMs` | 7.7 [7.4–10.0] | 30 % | 5 |
| submit | dependent | forminate | `clickToErrorsMs` | 8.4 [6.1–10.3] | 30 % | 5 |
| fill | conditional | forminate-npm | `fillRenderMs` | 50.5 [39.3–60.9] | 30 % | 5 |
| fill | profile | Formik | `clickToSubmitMs` | 6.3 [5.1–6.6] | 30 % | 5 |
| fill | large (200) | RHF | `fillRenderMs` | 5.9 [4.9–8.7] | 30 % | 5 |
| warm | conditional | forminate | `mountReadyMs` | 3.6 [2.6–4.5] | 30 % | 10 |
| warm | signup | Formik | `mountReadyMs` | 2.9 [2.6–3.3] | 30 % | 10 |
| typing:cpu1 | large (200) | RHF | `keyLatencyMedianMs` | 8.2 [8.0–8.2] | 30 % | 10 |
| fill | dependent | forminate | `clickToSubmitMs` | 6.1 [5.6–6.7] | 30 % | 5 |
| warm | shipping | RHF | `mountReadyMs` | 5.9 [5.1–6.1] | 29 % | 10 |
| submit | login | Formik | `clickToErrorsMs` | 9.6 [8.1–12.4] | 29 % | 5 |
| fill | shipping | forminate-npm | `clickToSubmitMs` | 5.5 [5.4–8.5] | 28 % | 5 |
| fill | shipping | forminate | `fillRenderMs` | 6.5 [6.5–9.9] | 28 % | 5 |
| fill | shipping | Formik | `fillRenderMs` | 40.4 [25.9–42.3] | 28 % | 5 |
| submit | profile | RHF | `clickToErrorsMs` | 6.5 [5.9–8.0] | 27 % | 5 |
| warm | conditional | RHF | `mountReadyMs` | 4.3 [3.4–5.0] | 27 % | 10 |
| fill | large (50) | Formik | `clickToSubmitMs` | 8.4 [7.5–8.9] | 27 % | 5 |
| submit | shipping | forminate | `clickToErrorsMs` | 11.8 [8.7–13.4] | 26 % | 5 |
| warm | contact | Formik | `mountReadyMs` | 3.9 [3.5–4.1] | 26 % | 10 |
| submit | conditional | RHF | `clickToErrorsMs` | 6.2 [5.6–6.7] | 26 % | 5 |
| submit | dependent | Formik | `clickToErrorsMs` | 7.7 [7.7–9.8] | 26 % | 5 |
| warm | profile | Formik | `mountReadyMs` | 5.5 [4.7–5.8] | 26 % | 10 |
| fill | profile | forminate-npm | `fillRenderMs` | 43.5 [42.3–64.2] | 25 % | 5 |
| warm | contact | forminate | `mountReadyMs` | 4.5 [3.8–4.9] | 25 % | 10 |
| fill | login | forminate-npm | `clickToSubmitMs` | 7.1 [7.0–7.8] | 25 % | 5 |
| fill | shipping | forminate | `clickToSubmitMs` | 4.4 [3.6–4.5] | 25 % | 5 |
| fill | login | forminate-npm | `fillRenderMs` | 28.8 [26.4–29.9] | 25 % | 5 |
| fill | contact | forminate | `fillRenderMs` | 7.1 [6.3–7.6] | 25 % | 5 |
| fill | contact | Formik | `clickToSubmitMs` | 3.4 [2.5–3.8] | 24 % | 5 |
| cold:cpu4 | conditional | forminate-npm | `readyMs` | 750 [459–751] | 24 % | 10 |
| submit | contact | Formik | `clickToErrorsMs` | 7.3 [7.3–8.3] | 24 % | 5 |
| submit | dependent | RHF | `clickToErrorsMs` | 5.9 [5.4–7.9] | 24 % | 5 |
| fill | contact | forminate-npm | `clickToSubmitMs` | 4.4 [4.2–4.6] | 23 % | 5 |
| fill | contact | RHF | `fillRenderMs` | 0.20 [0.20–0.30] | 23 % | 5 |
| submit | signup | forminate-npm | `clickToErrorsMs` | 6.9 [6.4–7.5] | 23 % | 5 |
| submit | profile | forminate-npm | `clickToErrorsMs` | 8.8 [8.3–9.9] | 23 % | 5 |
| warm | profile | forminate | `mountReadyMs` | 6.3 [5.5–6.4] | 23 % | 10 |
| typing:cpu1 | login | forminate-npm | `keyLatencyMedianMs` | 5.4 [5.0–5.6] | 23 % | 10 |
| typing:cpu1 | conditional | Formik | `keyLatencyMedianMs` | 7.0 [6.8–7.2] | 22 % | 10 |
| fill | large (50) | forminate | `fillRenderMs` | 14.7 [14.5–19.1] | 22 % | 5 |
| fill | conditional | Formik | `clickToSubmitMs` | 6.5 [5.9–6.7] | 22 % | 5 |
| submit | conditional | forminate-npm | `clickToErrorsMs` | 4.6 [4.6–4.8] | 22 % | 5 |
| warm | large (50) | Formik | `mountReadyMs` | 7.2 [7.0–7.5] | 22 % | 10 |
| fill | profile | forminate | `fillRenderMs` | 6.3 [5.5–6.7] | 22 % | 5 |
| typing:cpu1 | login | Formik | `keyLatencyMedianMs` | 6.4 [6.3–6.6] | 22 % | 10 |
| submit | signup | Formik | `clickToErrorsMs` | 10.0 [8.9–10.5] | 22 % | 5 |
| submit | profile | forminate | `clickToErrorsMs` | 8.4 [7.1–10.4] | 21 % | 5 |
| warm | shipping | forminate | `mountReadyMs` | 5.2 [4.6–5.8] | 21 % | 10 |
| submit | shipping | RHF | `clickToErrorsMs` | 7.8 [6.2–8.0] | 21 % | 5 |
| fill | large (200) | RHF | `clickToSubmitMs` | 8.8 [6.3–9.6] | 21 % | 5 |
| fill | shipping | RHF | `fillRenderMs` | 0.30 [0.20–0.30] | 21 % | 5 |
| typing:cpu1 | shipping | forminate | `keyLatencyMedianMs` | 5.0 [5.0–5.1] | 21 % | 10 |
| fill | dependent | RHF | `fillRenderMs` | 0.90 [0.80–0.90] | 21 % | 5 |
| submit | login | forminate | `clickToErrorsMs` | 6.1 [5.7–6.3] | 21 % | 5 |
| typing:cpu4 | contact | RHF | `keyLatencyMedianMs` | 3.3 [3.3–4.0] | 20 % | 5 |
| fill | signup | Formik | `clickToSubmitMs` | 2.7 [2.5–3.5] | 20 % | 5 |

</details>

**Samples that were not ok.** None: every measurement in every cell completed.

**Limitations.**

- **One machine, headless Chrome.** Absolute numbers do not transfer to other hardware; ratios travel better, not perfectly. CPU throttling is Chrome's emulation of a slower main thread, not a slow phone.
- **CPU frequency was not pinned** (governor `powersave`; changing it needs root). Turbo and thermal state move absolute numbers; interleaving spreads that over all variants, and the IQRs show it.
- **No vsync wait in headless Chrome.** A frame is produced right after the input task, so keystroke latency here is processing latency. On a real display every library pays an extra 0–16.7 ms (60 Hz) per keystroke, and differences of a few milliseconds can disappear into, or be rounded up to, one frame.
- **Network emulation** is DevTools request-level throttling over HTTP/1.1 from `vite preview`; no TCP/TLS handshakes or slow start. A CDN with HTTP/2 and Brotli would shorten request waterfalls for every variant, most for react-forminate 1.1.0-beta.15, which requests one chunk per field type after the form renders (this branch bundles the common field types and requests the others together, before the first render).
- **React's Suspense reveal throttle** (300 ms after a fallback is shown, restarted when one is hidden) dominates react-forminate 1.1.0-beta.15's cold load on a fast machine and makes its cold numbers move in ~300 ms steps; see the root-cause analysis. It is real for users of that version. This branch renders its field types without Suspense (only a type added with `registerField` keeps a boundary, and none of these forms uses one).
- **Default validation timing differs by design** and was not tuned: RHF validates on submit and then on change, Formik on every change and blur, react-forminate on blur with a 500 ms debounce. Typing, empty submit and fill exercise different code paths per library; that is the default experience, which is what was measured.
- **The forms were written for this benchmark**, one implementation per library, following each library's documentation; another author could write faster or slower ones. The source is shown in the benchmark UI.
- **Profiler render time excludes** DOM mutation, layout, paint and work outside React (Formik's Yup promises, react-forminate's debounced validation); the CDP task times cover that.
- **A DevTools client is attached**, which makes `console.*` calls more expensive than for a real user; react-forminate 1.1.0-beta.15's `useField` logs on every dependency notification (this branch no longer does), and it is not suppressed. Calls inside measured windows are counted (`consoleLogs`, `fillConsoleLogs` in the full table).
- **The profiling build of react-dom** is used for every variant (needed for `<Profiler>` timings in production); it is slower than the normal production build, and its overhead grows with the number of component renders, so it inflates the gaps for variants that render more (Formik and both react-forminate builds; see the commit counts) somewhat more than for React Hook Form (almost no renders). It cannot reverse the direction of the results, but treat the size of the render-heavy gaps as an upper bound.
- **Styling is not equalised.** Each variant loads its own stylesheet, as a real app would: react-forminate its default `react-forminate.css` (10.1 KB raw in this branch, 8.6 KB raw in 1.1.0-beta.15), React Hook Form and Formik a shared 0.74 KB raw `form.css`. The extra CSS probably costs react-forminate some style and layout work in every timing (not measured separately).
- **Memory** is the V8 heap after forced GC and includes loaded code; differences of tens of KB are noise.
- **Five runs is a small sample.** Where a cell has 5 or fewer measured runs (`cold:cpu4-net`, `typing:cpu4`, `submit`, `fill`, `memory`), p25 and p75 are the 2nd and 4th values, so one outlier moves a quartile and the IQR test is coarser: it misses smaller real differences, and a "meaningful" verdict rests on very few points. The rule is unchanged (medians more than 10 % apart and IQRs not overlapping); read "comparable" in these cells as "not shown to differ".

## How to reproduce

From the `benchmark/` folder, at git `33a2f29`:

```sh
npm ci --prefix ..        # the library itself; its dist/ is the "this branch" variant
npm ci
npm run build             # library dist, typecheck, dist/ and dist-npm/
node scripts/bench.mjs --runs 10 --runs-for cold:cpu4-net=5,fill/large@200=5,typing:cpu4=5,submit=5,fill=5,memory=5 --variants forminate,forminate-npm,rhf,formik   # 86 min here
npm run report            # this report, from results/latest.json
```

Each session writes `results/<timestamp>.json` and `results/latest.json`. Only `latest.json` and `results/2026-12-14-before-perf.json`, the run "What changed" compares with, are committed; `--before <file>` picks another one and `--before none` leaves the section out. Passing a session's `--seed` repeats its variant order; `--quick` is a 2-run smoke test that never claims a winner; `--help` lists the other options (forms, variants, scenarios, profiles, run counts). Close other programs and keep the machine on AC power while it runs. `report/narrative.md` holds the hand-written sections; `report/root-cause.md` the analysis (its numbers are filled in from the results).
