# Project Context — react-forminate

> Auto-generated onboarding map for Claude. Human edits welcome — they're preserved on refresh.
> Basis: npm · react-forminate@1.2.1 · react 19.0.0 (peer `>=18`) · vite ^6.2 · typescript ^5.8 · vitest ^3.0 · storybook ^8.6 · generated 2026-12-14 · refreshed 2026-12-27 for 1.4.0-beta.1

## What this is

A published npm **library** (not an app): a schema-driven form engine for React. Consumers pass a JSON-ish schema (`formData`) to `<DynamicForm>` and get rendered fields, validation, conditional visibility, API-driven select options, file uploads and grid/flex layout. MIT, author Saeed Panahi. Docs site: https://react-forminate.netlify.app/ (separate repo/branch `docs`).

## Stack

- TypeScript (strict, `noUnusedLocals/Parameters`) · React function components + hooks · no runtime dependencies.
- Build: Vite library mode → `dist/index.es.js` + `dist/index.cjs` (both start with `"use client"`), `.d.ts` via `vite-plugin-dts`, CSS bundled to `dist/react-forminate.css` plus `dist/layered.css` (the same rules inside `@layer react-forminate`, written by the `layeredCss` plugin in `vite.config.ts`), gzip+brotli copies. `package.json` `exports` maps `./styles.css` and `./layered.css`; `./dist/*` stays open for old imports. `react` is external (from `peerDependencies`).
- Tooling: ESLint 9 flat config + Prettier (double quotes, semis, es5 trailing commas, 80 cols), Husky + lint-staged, Vitest + Testing Library (jsdom), Storybook 8 (react-vite).

## Architecture & structure

- Shape: single package. Public API = [src/index.ts](src/index.ts) → re-exports `context`, `components`, `hooks`, `types`, plus `DynamicForm`, `validationEngine` and `validateSchema`. Anything not reachable from there is internal.
- Render pipeline:
  1. `DynamicForm` ([src/components/DynamicForm/DynamicForm.tsx](src/components/DynamicForm/DynamicForm.tsx)) wraps in `FormProvider` (or `customProvider`) unless already inside a `FormContext`.
  2. `FormProvider` ([src/context/FormProvider.tsx](src/context/FormProvider.tsx)) keeps `values`, `errors`, `touched`, `blurred` and dynamic options in an **internal store** ([formStore.ts](src/context/formStore.ts), not exported) behind `FormStoreContext`. Actions are created once and read the store when called. A `LegacyContexts` child subscribes to the whole store and keeps the public **split contexts** (`FormActionsContext`, `FormValuesContext`, `FormErrorsContext`, `FormMetaContext`) and the legacy all-in-one `FormContext` current. `setValue` → immediate store update + a timer **per field** (`debounce` of the field or of `options`, default 500 ms, looked up once per schema) for validation, `equalTo` re-checks, dependent-field notification (Observer) and dependent `dynamicOptions` refetch. The public contexts get new action objects whenever the values change, so code that compares them re-runs; fields use the stable ones. Each change also registers the form's current state in the form registry.
  3. `FormContent` renders the `<form>`, layout container, loading overlay and submit button. It collects every field type in the schema (nested and hidden fields included) and shows the overlay and holds the submit button back only while an on-demand type is being imported. The button is a component of its own ([SubmitButton.tsx](src/components/DynamicForm/SubmitButton.tsx)), so that a value `options.submit.disabled` depends on re-renders only the button.
  4. `DynamicFormField` ([src/components/DynamicFormField/DynamicFormField.tsx](src/components/DynamicFormField/DynamicFormField.tsx)) resolves computed props via `useDynamicField`, checks visibility, takes its component from the **field registry** ([fieldRegistry.ts](src/components/DynamicFormField/fieldRegistry.ts)) and wraps it in `FieldWrapper` (label/error/description/aria/grid placement). While its type loads it renders the skeleton as ordinary output. Only `registerField` types get a `Suspense` boundary.
  5. Field components in `src/components/Fields/<Name>Field/` read/write state via `useOptimizedField` / `useField`. Built-in fields and `DynamicFormField` subscribe through `useFormWatch` ([src/hooks/formStoreHooks.ts](src/hooks/formStoreHooks.ts), internal): `useSyncExternalStore` plus a per-component list of watched entries, so a component re-renders only when an entry it read changes.
- Key directories:
  - `src/components/Fields/` — one folder per field type, each with `index.ts` default export (what the registry imports). Some have `__docs__/` (stories + MDX).
  - `src/components/StyledElements/` — `Control.tsx` renders every native control (or the theme's component for it) with the classes of its slot; default look in `FieldStyles.css`, built on `--rf-*` variables.
  - `src/components/FieldWrapper/` — label/error/description wrapper (CSS module).
  - `src/context/` — `FormProvider`, `FormRegistryProvider` (multi-form registry keyed by `formId`).
  - `src/hooks/` — public hooks (`formHooks.ts`) + field-level hooks.
  - `src/helpers/` — validation engine, `Observer`, `PropertyProcessor`, defaults, dynamic-options cache.
  - `src/utils/` — field lookup, dependency collection, visibility, scroll-to-error, `FieldProcessor` (computed props, cached).
  - `src/types/` — all public types (`formTypes`, `fieldTypes`, `primitiveTypes`, `validationsTypes`, `apiTypes`, `functionTypes`).
  - `src/constants/` — whitelist of DOM attributes passed through, array field types, labelless field types.
  - `__test__/` — Vitest tests (root level, **not** under `src`; vitest excludes `src/**`).
  - `docs/` — internal implementation notes.
  - `playground/` — Vite + React 19 demo app (own `package.json`, not published) with one page per field family/feature and a mock `/api/*` middleware. Imports the library from `../src` by default, `../dist` with `npm run dev:dist`; the styling pages (`src/styling/`) always use `dist`, so `npm run playground` builds first. See [playground/README.md](playground/README.md).
- Path alias: `@/*` → `src/*` (tsconfig + vite).

## Front-end specifics

- Routing: n/a (library).
- State: an internal store per form read with `useSyncExternalStore` (no dependency), mirrored into the public contexts. Cross-form access via `FormRegistryProvider` + `formId` arguments on hooks. `FormRegistryProvider` keeps the forms in a store of its own behind the internal `FormRegistryStoreContext`, whose value never changes; `FormProvider` and the `formId` hooks use that one. The public `FormRegistryContext` changes with every form's state, so only components that read it directly re-render.
- Public hooks: `useFormValues/useFormValue`, `useFormErrors/useFormError`, `useFormActions` (`setValue`, `validateField`, `validateForm`, `resetForm`, `getFieldSchema`, `shouldShowField`, `fetchDynamicOptions`, `observer`…), `useFormMeta` + convenience getters, legacy `useForm`.
- Data/API: field-level `dynamicOptions` (`endpoint` with `{{fieldId}}` placeholders, `method`, `dependsOn`, `params`, `headers`, `resultPath`, `transformResponse`, `fetchOnInit`, `pagination`, `forceRefresh`, `status`) on `select`, `multiSelect`, `radio`, `checkbox` (`isChoiceField`) and `gridview`, fetched with `fetch` in `useDynamicOptions`; schema-level `baseUrl`.
- Validation: singleton `validationEngine` (strategy pattern) in [src/helpers/validation/validationStrategies.ts](src/helpers/validation/validationStrategies.ts). Built-ins: `password, equalTo, email, url, pattern, length, number, date, array, custom, required, file`. Extend with `validationEngine.registerStrategy(name, strategy)`. Validation is skipped for untouched (when validate-on-blur), hidden, disabled, or empty non-required fields.
- Styling: plain global CSS + one CSS module (`FieldWrapper.module.css`). A **theme** (`options.theme` or `FormThemeProvider`, types in [themeTypes.ts](src/types/themeTypes.ts)) gives each part (slot) its classes and can replace native controls. All classes are resolved in one place, `useClassNames`: default class (dropped by `unstyled`) → the theme's most specific part (`fields[type]` over `classNames`, form theme over provider theme) → the field's own classes, added. `disableDefaultStyling` keeps its older, narrower meaning: controls only, and the grid and multi select ignore it.
- Layout: `options.layout.layoutType` `grid|flex|block` (grid defaults to 12 columns); per-field `gridColumn`, `gridRow`, `offsetColumnStart/End`.
- i18n/RTL: none. The texts of the submit button and of the `dynamicOptions` status can be set in the schema. Still hard-coded in English: "Loading form fields..." and the page buttons of `gridview`.

## Conventions

- Each field: `src/components/Fields/XField/XField.tsx` + `index.ts` (`export default`), component wrapped in `React.memo`, typed with its `XFieldType` from `@/types`.
- Imports appear grouped by comment headers (external → `@/` global → relative) in newer files; `@/` alias for cross-folder imports.
- New field type checklist: add component folder → add it to `components` (bundled) or `loaders` (imported on demand) in `fieldRegistry.ts` → add type to `src/types/fieldTypes.ts` (`FieldTypes`, field interface, `FormFieldType` union) → export from `src/components/Fields/index.ts` if public → story in `__docs__/`. Bundling a type costs every consumer its size; check `npm --prefix benchmark run budget`.
- Computed props: schema props `label, labelClassName, description, required, disabled, visibility, className, options, placeholder, validation, requiredMessage, content`, and `options.submit.disabled`, may be `{ fn: (ctx) => value, dependsOn?: [...] }` (`ComputedValue`); bare functions are the legacy form and auto-converted.
- Commits: Conventional-ish (`feat(Issue: #N): …`, `chore: …`, `refactor(Component): …`). Release flow appears to be `release/<version>` branch → PR into `main`; version bump commit `chore: update package.json version: X`.
- Branches on origin: `main`, `develop`, `docs`, `performance`, `feature/multi-step-field`, `release/*`.

## How to run

- Playground: `npm run playground` (after `npm install` in `playground/`) → http://localhost:5180.
- Install `npm ci` · Build `npm run build` (tsc typecheck of `src` + vite) · Test `npm test` · Watch `npm run test-watch` · Storybook `npm run storybook` (port 6006) · Lint `npm run lint` (auto-fixes) · Format `npm run format` (writes) · Bundle analysis `npm run analyze`.
- `prepare` runs the build, so `npm install` / `npm ci` builds `dist/`.
- Env vars: `NODE_AUTH_TOKEN` — npm publish token, referenced by `.npmrc` and set from the `NPM_TOKEN` GitHub secret in CI. No runtime env vars.

## Domain vocabulary

- `formData` / form schema — `FormDataCollectionType`: `{ formId, title?, description?, baseUrl?, fields, options? }`.
- `fieldId` — unique key of a field; also the key in `values`/`errors`.
- `Condition` — `{ dependsOn, condition, value }`, `{ and }`, `{ or }` or `{ not }`, for `visibility`, `disabled`, `required` and `options.submit.disabled`; operators: `equals, not_equals, greater_than(_or_equal), less_than(_or_equal), contains, not_contains, in, not_in`.
- `touched` / `blurred` — per-field interaction maps that gate validation (`options.validateFieldsOnBlur`).
- `Observer` — tiny pub/sub; `setValue` notifies fields that depend on the changed field.
- `registerField(type, Component)` — public plugin hook to add/override a field type.
- `customProvider` — swap in a custom provider component for `DynamicForm`.
- Structural types: `group` (nested `fields`, legend), `container` (wrapper, `as` can be any React component), `spacer`, `content`, `button`, `gridview` (paginated API table), `multiStep` (shows its `fields` as steps).

## Integration points

- npm registry: [.github/workflows/publish.yml](.github/workflows/publish.yml) runs only for **version tags** (`1.2.1`, `1.4.0-beta.1`; no `v`). It runs all checks, waits for the owner's approval in the GitHub environment `npm`, and [release-tag.mjs](.github/scripts/release-tag.mjs) refuses a tag that differs from `package.json`, a stable version that isn't on `main`, or one not newer than npm's latest. Betas go out under the dist-tag `beta`. Keep the file name: npm trusted publishing is tied to it.
- Checks: [.github/workflows/checks.yml](.github/workflows/checks.yml) runs tsc, eslint, tests, build and the size budget on every push and pull request. Changes reach `main` only through a pull request.
- Docs site on Netlify: source is the sibling repo `../doc-project/react-forminate-docs` (Docusaurus 3.7, has its own PROJECT_CONTEXT.md). Its live demos run the published npm package (`^1.1.1`), not this source, so library fixes appear there only after a release.

## Gotchas & house rules

- **Owner's standing rule: every change a user of the library could notice goes into the docs repo (`../doc-project/react-forminate-docs`) in the same task, always including its AI cheat sheet `src/pages/ai.md`** (served at `/ai` and as `/llms-full.txt`) and the Persian copies under `i18n/fa/`. Props, field types, defaults, validation rules and messages, hooks, exports, styling parts and tokens, fixed bugs and known limits all count. Pure refactors, tests and benchmarks need no docs change.
- **The test suite is green**; a failing test is caused by your change. `schemaSafety.test.tsx` covers untrusted and malformed schemas, `release110.test.tsx` and `hotfix111/` hold one test per bug fixed in 1.1.0 and 1.1.1 (list: [docs/HOTFIX-1.1.1-PLAN.md](docs/HOTFIX-1.1.1-PLAN.md)), `release121/` those of 1.2.1, `release130/`, `release131/` and `release140/` those of 1.3.0, 1.3.1 and 1.4.0, `theme.test.tsx` the styling rules.
- `__test__/renderCount.test.tsx` counts re-renders per field with a `Profiler` per field and asserts that typing or focusing one field re-renders no other. `__test__/formState.test.tsx` covers what the per-field subscriptions must not miss (visibility, computed props, `equalTo`, dependent options, `formId` hooks, per-field debounce) at nesting depth 2.
- `FieldProcessor` caches per field **object** in a `WeakMap`. A computed prop with `dependsOn` depends on exactly those values; one without it depends on the values it reads, recorded with a Proxy. A mounted field calls `refresh`, which keeps the old result when nothing changed, so inline schemas don't re-render everything but still use their latest functions.
- No git hook is active in a fresh clone, so run eslint, prettier, `tsc` and vitest yourself before committing.
- `tsc` only covers `src/`; `__test__/` is never typechecked.
- `DynamicFormField` is `React.memo` with the default shallow compare. Nested fields arrive with their computed props already resolved by the parent, and nothing else re-renders them, so a comparator that skips a prop leaves it stale. When changing nested-field behaviour, test at nesting depth ≥2.
- `FormProvider` renders its children directly when nested in another `FormContext`. The public contexts can be **overridden** by an app, in a `customProvider`, around `DynamicForm` or around nested fields, and every consumer must then read the context it always read: `usePublicFormStore` builds that view (events go through `FormContext`, the rest through the split contexts). Two things detect an override. (1) `overridable` in `formStore.ts` replaces the public contexts' `.Provider`, so that one rendered by an app sets the internal context to `null` below it; the library renders its own values through `ownProvider`. (2) `OverridableStore` in `DynamicForm` compares the context values with the ones `FormProvider` created, because React 19's `<FormContext value>` bypasses `.Provider`. `__test__/contextOverrides.test.tsx` holds the behaviour of each context, recorded before the store existed. `formHooks` call `useContext` inside `if (formId)`. These rely on their conditions never changing for a mounted component.
- A disabled `group` or `container` reaches its fields through `ParentDisabledContext`, set in `DynamicFormField` around the whole `FieldWrapper`: the wrapper clones aria props onto its direct child, so nothing may sit between them.
- Which context a field takes `setValue` from is pinned by the override tests: `GridViewField` uses `useForm` (`FormContext`), `multiSelect` and `file` use `useField` (`FormActionsContext`).
- `customHandlers.onValueChange` in `buildFieldEventHandlers` only fires `onCustomChange`; the component calls its own `setValue`.
- **A schema is untrusted input.** Use allowlists, never denylists: an element named by `as` goes through `safeElement` ([safeElement.ts](src/components/Fields/safeElement.ts)), a schema's theme through `schemaTheme` ([schemaTheme.ts](src/components/DynamicForm/schemaTheme.ts); the app's `FormThemeProvider` is trusted), and any spread of schema data onto an element through `elementProps` ([withoutSchemaProps.ts](src/components/Fields/withoutSchemaProps.ts)), `getValidJSXProps` or an own list, as in `RadioField`. Only a component in `as` gets unknown props. React 18 sets lower-case `onclick` text as a handler on custom elements and on elements with `is`, so test such changes with React 18 too. `safeElement.ts` has a chunk of its own (`manualChunks` in `vite.config.ts`), because `validateSchema` would otherwise pull it into the entry that every form loads; it must not import anything, or that moves into the chunk as well.
- `allowedOrigins` travels from `DynamicForm` to `FormProvider` in the internal `AllowedOriginsContext`, so a `customProvider` need not forward it. It must never be read from the schema.
- `withValidFields` replaces malformed `fields` at the two entry points, `DynamicForm` and `FormProvider`, and returns the same object for a valid schema. The built-in fields read `options` through `asChoices` and render labels and content through `asNode`; they do it themselves because a registered type may use these properties its own way.
- [validateSchema.ts](src/validateSchema.ts) takes the property names from the types (`names<keyof X>` does not compile when one is missing) and field types and rules from the registries. A new prop, rule option or condition has to be added there, and an option that does nothing gets a warning (`WITHOUT_EFFECT`); `__test__/validateSchema.test.tsx` also runs it over every example form. Keep all of it inside functions, so that bundlers drop it.
- The `file`, `url` and `password` rules are loaded on demand (`onDemand` in `validationStrategies.ts`; each file exports `validate`). A failed load makes the field invalid, and the next validation tries again. The size budget has about 2 bytes of room for the largest form.
- `FormContent` ignores a submit while an earlier one is pending. The guard is keyed by the store's `resets` count and the form id, so a reset or the next step of a wizard frees it. A rejection of `onSubmit` must stay an unhandled rejection, for the app's error reporting.
- Submit, "Next" and a `button` field with `buttonType: "submit"` check through [checkValues.ts](src/components/DynamicForm/checkValues.ts), which repeats the check while values change during it, at most ten times. The public `validateForm` does not repeat: its answer is about the values at the time of the call. `asyncResults` (in `validationStrategies.ts`) lets the later repeats reuse the answers of `custom` rules; registered strategies are always asked, because they can read other values.
- The options of a `radio` or `checkbox` group count as one field for blur: `followOptionGroup` ([optionGroup.ts](src/helpers/optionGroup.ts)) decides when the user has left. Blur events can't: a press on another option's label blurs with `relatedTarget: null`, and Safari gives a clicked option no focus. `onCustomFocus` and `onCustomBlur` still fire per option.
- Malformed styles are dropped in `DynamicFormField` (`withValidStyles`), or by `asStyle` where a style is read elsewhere. A registered type gets its props untouched. A computed prop that throws or returns a promise is handled in `processProp` ([propertyProcessor.ts](src/helpers/propertyProcessor.ts)), the only place that may call such a function: `defaultValue` is used, or the fallback of the prop (`required` and `submit.disabled` on, so that the form never accepts less than it should). After an error every value counts as read, so that the next change tries again. Repeated warnings go through `warnOnce`.
- All conditions go through [conditionUtils.ts](src/utils/conditionUtils.ts). `evaluateCondition` returns `undefined` for what it can't tell, so that `not` never turns a mistake into a yes. That includes JSON that can't be turned into a text or a key (`{"toString": 1, "valueOf": 1}`), which must not get into `reads` either. The caller picks the safe result: `required` and `submit.disabled` stay on, `disabled` is off (a disabled field isn't validated), `visibility` shows the field, except that a complete single condition with an unknown operator or an unreadable value hides it. A new prop that takes conditions needs such a choice.
- The status of `dynamicOptions` ([OptionsStatus.tsx](src/components/OptionsStatus/OptionsStatus.tsx)) is a chunk of its own, imported by `useOptionsStatus` as soon as a field with `dynamicOptions` mounts: after a failed request it might not load either. Never import it statically, or a form with a `gridview` disappears when that chunk fails. The state (`dynamicOptionsState`: loading, failed) is published together with the options. A refresh of the same URL in the background shows no state.
- Only the answer for the current parent values may apply. The controller in `FormProvider` is the first listener of the store and cancels a running request as soon as its `dependsOn` values are no longer the current ones; also on a reset, and before the debounce is over. `GridViewField` has requests of its own and ignores an outdated answer (`isIgnored`), staying in its loading state until `startOver` asks again.
- `FormDataContext` (in `SubmitButton.tsx`) is the schema of the surrounding `DynamicForm`; several can share one provider, whose schema is another one. A `button` field reads `options.submit.disabled` from it.
- `DynamicFormField` merges loaded options into `options` for the built-in choice types. A registered type reads `useField().dynamicOptions`.
- `store.pending` holds the updates that still have to follow a change with an explicit `debounce`, one per changed field and one per `gridview` with outdated items. `checkValues` runs them until none is left before each check, and `FormContent` then looks again for a reset and at `submit.disabled`. Without `debounce` nothing is registered, and a submit waits for nothing.
- The submit button turns busy during a pending `onSubmit` only if `loadingText` is set. It is then `aria-disabled`, not `disabled`, which would take the focus.
- A group with a component in `as` passes it `withoutSchemaProps`; a container passes it everything.
- `dynamicOptions` reach the store in an effect after `useDynamicOptions` commits, not straight from the fetch. `GridViewField` sets its items from a stale closure after `await fetchDynamicOptions` and relies on its effect correcting them afterwards; publishing synchronously reverses that order.
- Load gate: there is none per field. `FormContent` asks the registry whether every type in the schema can render (`useFieldComponents`); for bundled types that is true in the first render. Don't reintroduce `React.lazy` for field types: it suspends on first render even when loaded, and React 19 then delays the reveal by up to 300 ms.
- The `<form>` renders `noValidate`, so the library's own validation (not the browser's) handles `type="email"`/`"url"` inputs.
- The loading overlay is `position: absolute` with no positioned ancestor in the library CSS; consumers must give the form's container `position: relative`.
- `ValidateFormType` requires the schema argument, but the registry/provider wrapper ignores it. With `fieldIds` it counts as one check per field (`runs`), so it neither replaces a check of the whole form nor loses one.
- Steps are a field type, [MultiStepField.tsx](src/components/Fields/MultiStepField/MultiStepField.tsx), loaded on demand. Core code never checks its name, because an app may have registered its own `multiStep`. The field takes part in the submit through `StepsContext` (in `SubmitButton.tsx`): `controls.next` is what a submit does on every step but the last, `controls.reveal` opens the first step with an error, and `claim` hands the submit button over. Visited steps stay mounted with `hidden`. The current step is state of the field, never a form value. Don't export the field from `src/components/Fields/index.ts`, or every form loads it.

## Deeper docs

- [README.md](README.md) — public usage and field catalogue.
- [docs/SCROLL_ON_ERROR_IMPLEMENTATION.md](docs/SCROLL_ON_ERROR_IMPLEMENTATION.md) — scroll-to-first-error design.
- [src/components/Fields/ButtonField/README.md](src/components/Fields/ButtonField/README.md) — button field.
- Storybook stories/MDX under `src/**/__docs__/`.
