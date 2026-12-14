<!--
  Hand-written part of the benchmark report. `npm run report` copies each section below into the report:
  "Verdict" near the top, "Pros and cons" and "Recommendations" after the root-cause analysis.
  Keep the three headings exactly as they are. Plain Markdown: paragraphs, lists, **bold**, `code`, links, tables.
  A section that still contains only this kind of comment is shown as "(not written yet)".
-->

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
