## Root-cause analysis (react-forminate)

<!-- `{{scenario|cell|variant|metric}}` tokens are replaced with that median from results/latest.json by
     `npm run report` (a fifth part, e.g. `|min`, `|max`, `|p25`, picks another statistic), so the numbers always
     match the run the report shows. -->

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
{{typing:cpu1|login|forminate|renderMs}} ms on `login` and {{typing:cpu1|large@200|forminate|renderMs}} ms on
`large@200`: the cost no longer grows with the number of fields. beta.15 renders for
{{typing:cpu1|login|forminate-npm|renderMs}} and {{typing:cpu1|large@200|forminate-npm|renderMs}} ms, and Formik
for {{typing:cpu1|login|formik|renderMs}} and {{typing:cpu1|large@200|formik|renderMs}} ms. Filling `large@200`
costs {{fill|large@200|forminate|fillRenderMs}} ms of render time against
{{fill|large@200|forminate-npm|fillRenderMs}} ms for beta.15. A keystroke on `large@200` at CPU 4× takes
{{typing:cpu4|large@200|forminate|keyLatencyMedianMs}} ms to the next frame, against
{{typing:cpu4|large@200|forminate-npm|keyLatencyMedianMs}} ms for beta.15. The number of commits did not change
({{typing:cpu1|signup|forminate|commits}} for 20 keystrokes in both builds); what each commit re-renders did.

### 2. Cold load waited for React's Suspense throttle: fixed

**What it was.** Every field type was a separate `React.lazy` chunk, each field had its own `Suspense` boundary,
and the form stayed hidden (`opacity: 0`, no submit button) until every field had signalled that it loaded.
React 19 reveals resolved Suspense content no sooner than 300 ms after a fallback was last shown or hidden
(`FALLBACK_THROTTLE_MS`), so the first load waited about 300 ms, and twice that when a chunk arrived after the
first reveal. beta.15 still shows it: ready after {{cold:none|login|forminate-npm|readyMs}} ms on `login` and
{{cold:none|conditional|forminate-npm|readyMs}} ms on `conditional` with no throttling, in
{{cold:none|login|forminate-npm|commitsToReady}} and {{cold:none|conditional|forminate-npm|commitsToReady}} commits.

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

**Measured.** With no throttling, react-forminate is ready after {{cold:none|login|forminate|readyMs}} ms on `login`,
{{cold:none|conditional|forminate|readyMs}} ms on `conditional` and {{cold:none|large@200|forminate|readyMs}} ms on
`large@200`, in {{cold:none|login|forminate|commitsToReady}} commit. Formik takes {{cold:none|login|formik|readyMs}},
{{cold:none|conditional|formik|readyMs}} and {{cold:none|large@200|formik|readyMs}} ms, and RHF
{{cold:none|login|rhf|readyMs}}, {{cold:none|conditional|rhf|readyMs}} and {{cold:none|large@200|rhf|readyMs}} ms.
From mount to ready takes {{cold:none|login|forminate|mountToReadyMs}} ms on `login`, against
{{cold:none|login|forminate-npm|mountToReadyMs}} ms for beta.15, and the page requests
{{cold:none|login|forminate|jsCssRequestsBeforeReady}} JS and CSS files before ready instead of
{{cold:none|login|forminate-npm|jsCssRequestsBeforeReady}}. At CPU 4× the 200-field form is ready after
{{cold:cpu4|large@200|forminate|readyMs}} ms, against {{cold:cpu4|large@200|formik|readyMs}} ms for Formik and
{{cold:cpu4|large@200|forminate-npm|readyMs}} ms for beta.15. With CPU 4× and the slow network it is
{{cold:cpu4-net|login|forminate|readyMs}} ms on `login`, against {{cold:cpu4-net|login|formik|readyMs}} ms for Formik
and {{cold:cpu4-net|login|rhf|readyMs}} ms for RHF.

### 3. This branch mounted large forms more slowly than beta.15: fixed

**What it was.** After beta.15, a field reported that it had loaded from a `LoadSignal` child's `useEffect` instead
of its ref callback, so the opacity gate opened a task later and the hidden form was laid out and painted twice.
On 14 December the branch re-mounted `large@200` in 33.2 ms against 22.9 ms for beta.15. The cause was suspected
then but not isolated.

**What changed.** `LoadSignal` is gone with the load gate (section 2). The DOM-attribute whitelist that
`getValidJSXProps` built for every field on every render is now built once per tag (`src/utils/fieldUtils.ts:39-53`).

**Measured.** A warm re-mount of `large@200` takes {{warm|large@200|forminate|mountReadyMs}} ms, against
{{warm|large@200|forminate-npm|mountReadyMs}} ms for beta.15, {{warm|large@200|formik|mountReadyMs}} ms for Formik
and {{warm|large@200|rhf|mountReadyMs}} ms for RHF. At 50 fields it takes {{warm|large@50|forminate|mountReadyMs}} ms,
against {{warm|large@50|forminate-npm|mountReadyMs}} ms for beta.15. Whether the effect or the attribute cache
contributed more was not measured.

### 4. Smaller observations: fixed

- The `console.log` that `useField` made on every observer notification is removed from the source. It was not
  triggered by these forms in either build: both logged 0 lines in every scenario, so this run measures no
  effect from it.
- `FormContent` used to read all values and errors, so it re-rendered on every keystroke. Now it subscribes to
  the errors only (`FormContent.tsx:33-35`) and reads values when the form submits.

### 5. What still separates react-forminate from the others

**Typing and filling: controlled inputs.** react-forminate's inputs are controlled: each keystroke stores the
value, and React commits once ({{typing:cpu1|signup|forminate|commits}} commits for 20 keystrokes). RHF's inputs
are uncontrolled, so React does not commit while typing ({{typing:cpu1|signup|rhf|commits}}). Formik commits twice per
keystroke ({{typing:cpu1|signup|formik|commits}}). On `login` the counts are
{{typing:cpu1|login|forminate|commits}} and {{typing:cpu1|login|formik|commits}}. Its field is `type="email"`, the
browser strips the trailing space from an email input's value, so the space keystroke changes nothing.

Each commit is cheap now, but it is not free. At CPU 4× a keystroke takes
{{typing:cpu4|signup|forminate|keyLatencyMedianMs}} ms on `signup` against {{typing:cpu4|signup|rhf|keyLatencyMedianMs}} ms
for RHF, and {{typing:cpu4|large@200|forminate|keyLatencyMedianMs}} against
{{typing:cpu4|large@200|rhf|keyLatencyMedianMs}} ms on `large@200`. Over the 20 keystrokes on `signup` at CPU 1×, the
main thread runs {{typing:cpu1|signup|forminate|scriptMs}} ms of script, against
{{typing:cpu1|signup|rhf|scriptMs}} ms for RHF. React's render phase is only
{{typing:cpu1|signup|forminate|renderMs}} ms of that. Most of the difference is therefore script outside the
render phase. The candidates are React's commit and scheduling work, react-forminate's change handler and store
update, and the debounced validation. The benchmark does not split script time further, so which of these dominates was not
measured.

Filling `large@200` makes {{fill|large@200|forminate|fillCommits}} commits, about as many as beta.15
({{fill|large@200|forminate-npm|fillCommits}}). That is one per changed keystroke, plus the store updates each
field makes on focus (`setTouched`) and blur (`setBlurred`, then validation;
`src/helpers/buildFieldEventHandlers.ts:121-138`). The split between them was not measured. RHF makes
{{fill|large@200|rhf|fillCommits}} commits and Formik {{fill|large@200|formik|fillCommits}}. The fill's main-thread
time is {{fill|large@200|forminate|fillTaskMs}} ms, against {{fill|large@200|rhf|fillTaskMs}} ms for RHF and
{{fill|large@200|formik|fillTaskMs}} ms for Formik. In that time react-forminate runs
{{fill|large@200|forminate|fillScriptMs}} ms of script, against {{fill|large@200|rhf|fillScriptMs}} ms for RHF,
and {{fill|large@200|forminate|fillLayoutMs}} ms of layout, against {{fill|large@200|rhf|fillLayoutMs}} ms. Only
{{fill|large@200|forminate|fillRenderMs}} ms of it is React render time. RHF avoids the commits altogether with
uncontrolled inputs. Matching it would mean a different input model, not a fix.

**Empty submit.** These are 5 runs per cell of a few milliseconds each, and several have a CV above 20 %, so
read them as rough. By the runner's rule, this branch shows the errors more slowly than beta.15 on three small forms:
`contact` {{submit|contact|forminate|clickToErrorsMs}} against {{submit|contact|forminate-npm|clickToErrorsMs}} ms,
`shipping` {{submit|shipping|forminate|clickToErrorsMs}} against {{submit|shipping|forminate-npm|clickToErrorsMs}} ms
and `conditional` {{submit|conditional|forminate|clickToErrorsMs}} against
{{submit|conditional|forminate-npm|clickToErrorsMs}} ms. On `signup` ({{submit|signup|forminate|clickToErrorsMs}}
against {{submit|signup|forminate-npm|clickToErrorsMs}} ms) and `dependent` the median is higher too, but within
the noise. On `large@200` it is faster:
{{submit|large@200|forminate|clickToErrorsMs}} against {{submit|large@200|forminate-npm|clickToErrorsMs}} ms. Both builds
make {{submit|shipping|forminate|commits}} commits with about the same render time
({{submit|shipping|forminate|renderMs}} against {{submit|shipping|forminate-npm|renderMs}} ms on `shipping`). The extra
time is script outside the render phase ({{submit|shipping|forminate|scriptMs}} against
{{submit|shipping|forminate-npm|scriptMs}} ms). The difference predates the performance work: on 14 December the branch
was already slower than beta.15 on four forms, and this run's branch ÷ that run's branch is 0.97× for the empty
submit, with beta.15 at 1.03× (see "What changed"). The two builds also show different error texts, because beta.15 ignores
`requiredMessage`. The cause was not isolated.

RHF is faster on the larger forms: {{submit|large@200|rhf|clickToErrorsMs}} ms on `large@200`, in
{{submit|large@200|rhf|commits}} commit. After the click, the main thread is busy for
{{submit|large@200|forminate|taskMs}} ms with react-forminate and {{submit|large@200|rhf|taskMs}} ms with RHF.
Layout accounts for {{submit|large@200|forminate|layoutMs}} ms of that, against {{submit|large@200|rhf|layoutMs}} ms
for RHF and {{submit|large@200|formik|layoutMs}} ms for Formik. beta.15 spends
{{submit|large@200|forminate-npm|layoutMs}} ms, so this predates the performance work too. Where the layout comes
from was not measured.

**Memory and mounting on large forms: Formik is leaner.** Above the blank page, react-forminate's heap is
{{memory|login|forminate|heapAboveBlankKB}} KB on `login`, against {{memory|login|formik|heapAboveBlankKB}} KB for
Formik and {{memory|login|rhf|heapAboveBlankKB}} KB for RHF. At 200 fields it is
{{memory|large@200|forminate|heapAboveBlankKB}} KB, against {{memory|large@200|formik|heapAboveBlankKB}} KB for
Formik and {{memory|large@200|rhf|heapAboveBlankKB}} KB for RHF. Comparing the medians at 50 and 200 fields, each
extra field adds about 9.2 KB of heap with react-forminate, 6.2 KB with Formik and 9.7 KB with RHF. On the seven
smaller forms react-forminate's median is the lowest on six, but within the noise of Formik's by the runner's
rule. The same forms also give react-forminate more DOM:
{{memory|large@200|forminate|domNodes}} DOM nodes and {{memory|large@200|forminate|jsEventListeners}} JS event
listeners at 200 fields, against {{memory|large@200|formik|domNodes}} and
{{memory|large@200|formik|jsEventListeners}} for Formik and RHF. That is about 10 nodes and 2 listeners per field
against 7 and 1. beta.15 has the same markup ({{memory|large@200|forminate-npm|domNodes}} nodes,
{{memory|large@200|forminate-npm|jsEventListeners}} listeners), so the performance work did not change it.
Whether the extra markup, the store or the per-field subscriptions account for the extra heap per field was not
measured.

A warm re-mount is still slower than Formik's on `login`, `signup`, `shipping` and `large@50`:
{{warm|login|forminate|mountReadyMs}} against {{warm|login|formik|mountReadyMs}} ms on `login`. React's render
work up to ready (cold load, no throttling) is also larger on the small forms:
{{cold:none|login|forminate|renderMsToReady}} against {{cold:none|login|formik|renderMsToReady}} ms on `login`. At
200 fields it is the same: {{cold:none|large@200|forminate|renderMsToReady}} against
{{cold:none|large@200|formik|renderMsToReady}} ms.

**Download: every form pays for the bundled types.** Before ready, a form requests
{{bundle|login|forminate|gzipKB}} KB gzip on `login` and {{bundle|large@200|forminate|gzipKB}} KB on `large@200`. That
is against {{bundle|login|forminate-npm|gzipKB}} and {{bundle|large@200|forminate-npm|gzipKB}} KB for beta.15. Since
the common field types are in the main chunk, the size no longer depends on which types a form uses. The 200-field
form, which has only text inputs, now also downloads the date, select, radio, checkbox and textarea components, and
pays the most: 3.6 KB more than with beta.15. `profile` uses all six bundled types and pays 0.9 KB more. The
library's own code is 20.4 KB in 2 files, against 21.2 KB in 9 files on 14 December, so the branch did not grow
overall: forms that used few types now pay for the others. react-forminate still downloads less than Formik + Yup
({{bundle|login|formik|gzipKB}} KB) and RHF + zod ({{bundle|login|rhf|gzipKB}} KB).
