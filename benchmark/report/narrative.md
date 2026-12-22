<!--
  Hand-written part of the benchmark report. `npm run report` copies each section below into the report:
  "Verdict" near the top, "Pros and cons" and "Recommendations" after the root-cause analysis.
  Keep the three headings exactly as they are. Plain Markdown: paragraphs, lists, **bold**, `code`, links, tables.
  A section that still contains only this kind of comment is shown as "(not written yet)".
-->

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
