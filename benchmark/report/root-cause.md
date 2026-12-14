## Root-cause analysis (react-forminate)

<!-- `{{scenario|cell|variant|metric}}` tokens are replaced with that median from results/latest.json by
     `npm run report` (a fifth part, e.g. `|min`, `|max`, `|p25`, picks another statistic), so the numbers always
     match the run the report shows. -->

Line references are to this branch's source in `../src` (the build measured as "react-forminate (this branch)").
The npm beta.15 build has the same architecture for everything discussed in sections 1, 2 and 4, and its cold-load and
typing numbers are close to this branch's; section 3 is where this branch is measurably slower. Measured numbers
below come from the run in this report.

### 1. Every change re-renders every field

**Symptom.** Filling `large@50` costs react-forminate {{fill|large@50|forminate|fillRenderMs}} ms of React render time
across {{fill|large@50|forminate|fillCommits}} commits; React Hook Form spends {{fill|large@50|rhf|fillRenderMs}} ms
({{fill|large@50|rhf|fillCommits}} commits) and Formik {{fill|large@50|formik|fillRenderMs}} ms
({{fill|large@50|formik|fillCommits}} commits). While typing 20 characters into one field of `large@50`, forminate
renders for {{typing:cpu1|large@50|forminate|renderMs}} ms, against {{typing:cpu1|large@50|formik|renderMs}} ms for Formik
and {{typing:cpu1|large@50|rhf|renderMs}} ms for RHF. Per commit, forminate's cost grows with the number of fields on the form; RHF's does not render at
all while typing, and Formik's grows much more slowly.

Keystroke latency hides part of this: on `large@50` a keystroke reaches the next frame in
{{typing:cpu1|large@50|forminate|keyLatencyMedianMs}} ms with forminate, {{typing:cpu1|large@50|formik|keyLatencyMedianMs}} ms with
Formik and {{typing:cpu1|large@50|rhf|keyLatencyMedianMs}} ms with RHF (CPU 1×, headless, so no vsync wait). Formik renders less but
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
{{fill|large@50|forminate|fillCommits}} commits for about 140 keystrokes. The 500 ms debounced validation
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

**Symptom.** With no throttling, react-forminate becomes ready {{cold-gap}} ms later than the faster of the other
two (per-form medians). On most forms the gap is about 300 ms and barely depends on form size; `conditional` is
ready only at {{cold:none|conditional|forminate|readyMs}} ms, a second 300 ms wave even on a fast CPU. Under CPU 4× more forms pay the
second wave ({{forminate-cpu4-ready-by-form}}). Which forms do is a race between chunk arrival and the throttle
window, not a function of size: at CPU 4× `conditional` ranged from {{cold:cpu4|conditional|forminate|readyMs|min}} to
{{cold:cpu4|conditional|forminate|readyMs|max}} ms between runs, one wave in some and two in others.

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

**Symptom.** Warm re-mount of `large@200` takes {{warm|large@200|forminate|mountReadyMs}} ms on this branch and
{{warm|large@200|forminate-npm|mountReadyMs}} ms on beta.15 ({{warm|large@50|forminate|mountReadyMs}} vs
{{warm|large@50|forminate-npm|mountReadyMs}} ms at 50 fields). The cold load at CPU 4× shows the same:
{{cold:cpu4|large@200|forminate|readyMs}} vs {{cold:cpu4|large@200|forminate-npm|readyMs}} ms. React's render work up to ready is
the same in both builds ({{cold:cpu4|large@200|forminate|renderMsToReady}} vs {{cold:cpu4|large@200|forminate-npm|renderMsToReady}} ms in
{{cold:cpu4|large@200|forminate|commitsToReady}} commits each), so the extra time is not in the render phase.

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
