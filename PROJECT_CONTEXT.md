# Project Context — react-forminate

> Auto-generated onboarding map for Claude. Human edits welcome — they're preserved on refresh.
> Basis: npm · react-forminate@1.1.0-beta.15 · react 19.0.0 (peer `>=18`) · vite ^6.2 · typescript ^5.8 · vitest ^3.0 · storybook ^8.6 · generated 2026-12-14 · commit 95cec02 · playground added 2026-12-14 (uncommitted)

## What this is
A published npm **library** (not an app): a schema-driven form engine for React. Consumers pass a JSON-ish schema (`formData`) to `<DynamicForm>` and get rendered fields, validation, conditional visibility, API-driven select options, file uploads and grid/flex layout. MIT, author Saeed Panahi. Docs site: https://react-forminate.netlify.app/ (separate repo/branch `docs`).

## Stack
- TypeScript (strict, `noUnusedLocals/Parameters`) · React function components + hooks · no runtime deps except `react-loading-skeleton`.
- Build: Vite library mode → `dist/index.es.js` + `dist/index.cjs.js`, `.d.ts` via `vite-plugin-dts`, CSS bundled to `dist/react-forminate.css`, gzip+brotli copies. `react` is external (from `peerDependencies`).
- Tooling: ESLint 9 flat config + Prettier (double quotes, semis, es5 trailing commas, 80 cols), Husky + lint-staged, Vitest + Testing Library (jsdom), Storybook 8 (react-vite).

## Architecture & structure
- Shape: single package. Public API = [src/index.ts](src/index.ts) → re-exports `context`, `components`, `hooks`, `types`, plus `DynamicForm` and `validationEngine`. Anything not reachable from there is internal.
- Render pipeline:
  1. `DynamicForm` ([src/components/DynamicForm/DynamicForm.tsx](src/components/DynamicForm/DynamicForm.tsx)) wraps in `FormProvider` (or `customProvider`) unless already inside a `FormContext`.
  2. `FormProvider` ([src/context/FormProvider.tsx](src/context/FormProvider.tsx)) keeps `values`, `errors`, `touched`, `blurred` and dynamic options in an **internal store** ([formStore.ts](src/context/formStore.ts), not exported) behind `FormStoreContext`. Actions are created once and read the store when called. A `LegacyContexts` child subscribes to the whole store and keeps the public **split contexts** (`FormActionsContext`, `FormValuesContext`, `FormErrorsContext`, `FormMetaContext`) and the legacy all-in-one `FormContext` current. `setValue` → immediate store update + a 500 ms timer **per field** for validation, `equalTo` re-checks, dependent-field notification (Observer) and dependent `dynamicOptions` refetch. The public contexts get new action objects whenever the values change, so code that compares them re-runs; fields use the stable ones. Each change also registers the form's current state in the form registry.
  3. `FormContent` renders the `<form>`, layout container, loading overlay and submit button. It collects every field type in the schema (nested and hidden fields included) and shows the overlay and holds the submit button back only while an on-demand type is being imported.
  4. `DynamicFormField` ([src/components/DynamicFormField/DynamicFormField.tsx](src/components/DynamicFormField/DynamicFormField.tsx)) resolves computed props via `useDynamicField`, checks visibility, takes its component from the **field registry** ([fieldRegistry.ts](src/components/DynamicFormField/fieldRegistry.ts)) and wraps it in `FieldWrapper` (label/error/description/aria/grid placement). While its type loads it renders the skeleton as ordinary output. Only `registerField` types get a `Suspense` boundary.
  5. Field components in `src/components/Fields/<Name>Field/` read/write state via `useOptimizedField` / `useField`. Built-in fields and `DynamicFormField` subscribe through `useFormWatch` ([src/hooks/formStoreHooks.ts](src/hooks/formStoreHooks.ts), internal): `useSyncExternalStore` plus a per-component list of watched entries, so a component re-renders only when an entry it read changes.
- Key directories:
  - `src/components/Fields/` — one folder per field type, each with `index.ts` default export (what the registry imports). Some have `__docs__/` (stories + MDX).
  - `src/components/StyledElements/` — default-styled primitives (`Input`, `Select`, `Button`…) + `FieldStyles.css`; bypassed when `disableDefaultStyling` is set.
  - `src/components/FieldWrapper/` — label/error/description wrapper (CSS module).
  - `src/context/` — `FormProvider`, `FormRegistryProvider` (multi-form registry keyed by `formId`).
  - `src/hooks/` — public hooks (`formHooks.ts`) + field-level hooks.
  - `src/helpers/` — validation engine, `Observer`, `PropertyProcessor`, defaults, dynamic-options cache.
  - `src/utils/` — field lookup, dependency collection, visibility, scroll-to-error, `FieldProcessor` (computed props, cached).
  - `src/types/` — all public types (`formTypes`, `fieldTypes`, `primitiveTypes`, `validationsTypes`, `apiTypes`, `functionTypes`).
  - `src/constants/` — whitelist of DOM attributes passed through, array field types, labelless field types.
  - `__test__/` — Vitest tests (root level, **not** under `src`; vitest excludes `src/**`).
  - `docs/` — internal implementation notes.
  - `playground/` — Vite + React 19 demo app (own `package.json`, not published) with one page per field family/feature and a mock `/api/*` middleware. Imports the library from `../src` by default, `../dist` with `npm run dev:dist`. See [playground/README.md](playground/README.md).
- Path alias: `@/*` → `src/*` (tsconfig + vite).

## Front-end specifics
- Routing: n/a (library).
- State: an internal store per form read with `useSyncExternalStore` (no dependency), mirrored into the public contexts. Cross-form access via `FormRegistryProvider` + `formId` arguments on hooks. `FormRegistryProvider` keeps the forms in a store of its own behind the internal `FormRegistryStoreContext`, whose value never changes; `FormProvider` and the `formId` hooks use that one. The public `FormRegistryContext` changes with every form's state, so only components that read it directly re-render.
- Public hooks: `useFormValues/useFormValue`, `useFormErrors/useFormError`, `useFormActions` (`setValue`, `validateField`, `validateForm`, `resetForm`, `getFieldSchema`, `shouldShowField`, `fetchDynamicOptions`, `observer`…), `useFormMeta` + convenience getters, legacy `useForm`.
- Data/API: field-level `dynamicOptions` (`endpoint` with `{{fieldId}}` placeholders, `method`, `dependsOn`, `params`, `headers`, `resultPath`, `transformResponse`, `fetchOnInit`, `pagination`, `forceRefresh`) fetched with `fetch` in `useDynamicOptions`; schema-level `baseUrl`.
- Validation: singleton `validationEngine` (strategy pattern) in [src/helpers/validation/validationStrategies.ts](src/helpers/validation/validationStrategies.ts). Built-ins: `type, password, equalTo, email, url, pattern, length, number, date, array, custom, required`. Extend with `validationEngine.registerStrategy(name, strategy)`. Validation is skipped for untouched (when validate-on-blur), hidden, disabled, or empty non-required fields.
- Styling: plain global CSS + one CSS module (`FieldWrapper.module.css`, camelCase locals). No Tailwind/CSS-in-JS. Consumers override via `className`/`styles` props per element or `disableDefaultStyling`.
- Layout: `options.layout.layoutType` `grid|flex|block` (grid defaults to 12 columns); per-field `gridColumn`, `gridRow`, `offsetColumnStart/End`.
- i18n/RTL: none. Hard-coded English strings ("Submit", "Submitting...", "Loading form fields...").

## Conventions
- Each field: `src/components/Fields/XField/XField.tsx` + `index.ts` (`export default`), component wrapped in `React.memo`, typed with its `XFieldType` from `@/types`.
- Imports appear grouped by comment headers (external → `@/` global → relative) in newer files; `@/` alias for cross-folder imports.
- New field type checklist: add component folder → add it to `components` (bundled) or `loaders` (imported on demand) in `fieldRegistry.ts` → add type to `src/types/fieldTypes.ts` (`FieldTypes`, field interface, `FormFieldType` union) → export from `src/components/Fields/index.ts` if public → story in `__docs__/`. Bundling a type costs every consumer its size; check `npm --prefix benchmark run budget`.
- Computed props: schema props `label, required, disabled, visibility, className, options, placeholder, validation, requiredMessage, content` may be `{ fn: (ctx) => value, dependsOn?: [...] }` (`ComputedValue`); bare functions are the legacy form and auto-converted.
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
- `visibility` — `{ dependsOn, condition, value }`; conditions: `equals, not_equals, greater_than(_or_equal), less_than(_or_equal), contains, not_contains, in, not_in`.
- `touched` / `blurred` — per-field interaction maps that gate validation (`options.validateFieldsOnBlur`).
- `Observer` — tiny pub/sub; `setValue` notifies fields that depend on the changed field.
- `registerField(type, Component)` — public plugin hook to add/override a field type.
- `customProvider` — swap in a custom provider component for `DynamicForm`.
- Structural types: `group` (nested `fields`, legend), `container` (wrapper, `as` can be any React component), `spacer`, `content`, `button`, `gridview` (paginated API table).

## Integration points
- npm registry: [.github/workflows/publish.yml](.github/workflows/publish.yml) runs `npm ci && npm run build && npm publish --access public` on **every push to `main`** and on `v*` tags.
- Docs site on Netlify: source is the sibling repo `../doc-project/react-forminate-docs` (Docusaurus 3.7, has its own PROJECT_CONTEXT.md). Its live demos run the published npm package (`^1.1.0-beta.15`), not this source, so library fixes appear there only after a release.

## Gotchas & house rules
- **Test suite baseline: 4 of 10 files / 4 tests fail (pre-existing)**: two files import the removed `src/components/DynamicFormComponents/*` path; `DynamicForm.test.tsx`'s submit test expects `onSubmit` synchronously, but submit validates asynchronously first; `FormContent.test.tsx` mocks `../src/utils/fieldUtils` with only `scrollToFirstError`, which breaks `extractFieldTypes` in `FormContent`. The newer suites (`FormCore`, `FormLoading`, `formState`, `renderCount`, `fields/FieldFixes`, `validation/`) pass. Don't treat those 4 failures as caused by your change.
- `__test__/renderCount.test.tsx` counts re-renders per field with a `Profiler` per field and asserts that typing or focusing one field re-renders no other. `__test__/formState.test.tsx` covers what the per-field subscriptions must not miss (visibility, computed props, `equalTo`, dependent options, `formId` hooks, per-field debounce) at nesting depth 2.
- A field's render dependencies are what `FieldProcessor.getFieldDependencies` returns (the values its processing cache is keyed on) plus a string `visibility.dependsOn`. A computed prop whose `fn` reads a value it does not declare was already stale through the processor cache; it stays stale.
- lint-staged runs `npm run test` for staged `src/**` files, so with the suite red every `src` commit fails the pre-commit hook. The ignore glob/`.vitestignore` still reference the old `DynamicFormComponents` folder.
- `tsc` only covers `src/`; `__test__/` is never typechecked (e.g. it imports a non-existent `FormDataCollection` type).
- `DynamicFormField` is `React.memo` with the default shallow compare. Nested fields arrive with their computed props already resolved by the parent, and nothing else re-renders them, so a comparator that skips a prop leaves it stale. When changing nested-field behaviour, test at nesting depth ≥2.
- `FormProvider` renders its children directly when nested in another `FormContext`. The public contexts can be **overridden** by an app, in a `customProvider`, around `DynamicForm` or around nested fields, and every consumer must then read the context it always read: `usePublicFormStore` builds that view (events go through `FormContext`, the rest through the split contexts). Two things detect an override. (1) `overridable` in `formStore.ts` replaces the public contexts' `.Provider`, so that one rendered by an app sets the internal context to `null` below it; the library renders its own values through `ownProvider`. (2) `OverridableStore` in `DynamicForm` compares the context values with the ones `FormProvider` created, because React 19's `<FormContext value>` bypasses `.Provider`. `__test__/contextOverrides.test.tsx` holds the behaviour of each context, recorded before the store existed. `formHooks` call `useContext` inside `if (formId)`. These rely on their conditions never changing for a mounted component.
- `dynamicOptions` reach the store in an effect after `useDynamicOptions` commits, not straight from the fetch. `GridViewField` sets its items from a stale closure after `await fetchDynamicOptions` and relies on its effect correcting them afterwards; publishing synchronously reverses that order.
- Load gate: there is none per field. `FormContent` asks the registry whether every type in the schema can render (`useFieldComponents`); for bundled types that is true in the first render. Don't reintroduce `React.lazy` for field types: it suspends on first render even when loaded, and React 19 then delays the reveal by up to 300 ms. Published 1.1.0-beta.15 used lazy fields plus a ref-based load signal, so there a top-level `content`, `group`, `gridview` or ref-dropping custom container hangs the form.
- The `<form>` renders `noValidate`, so the library's own validation (not the browser's) handles `type="email"`/`"url"` inputs. Published beta.15 lacks it.
- The loading overlay is `position: absolute` with no positioned ancestor in the library CSS; consumers must give the form's container `position: relative`.
- `ValidateFormType` requires the schema argument, but the registry/provider wrapper ignores it.
- README example uses `condition: "not_empty"`, which is not in `VisibilityConditionType`.
- Publish workflow comment says "only if not a prerelease version", but there is no such check: beta versions go out under the `latest` dist-tag.

## Deeper docs
- [README.md](README.md) — public usage and field catalogue.
- [docs/SCROLL_ON_ERROR_IMPLEMENTATION.md](docs/SCROLL_ON_ERROR_IMPLEMENTATION.md) — scroll-to-first-error design.
- [src/components/Fields/ButtonField/README.md](src/components/Fields/ButtonField/README.md) — button field.
- Storybook stories/MDX under `src/**/__docs__/`.
