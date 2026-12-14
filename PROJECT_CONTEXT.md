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
  2. `FormProvider` ([src/context/FormProvider.tsx](src/context/FormProvider.tsx)) owns all state with `useState`: `values`, `errors`, `touched`, `blurred`, dynamic options. Exposes it through **split contexts** (`FormActionsContext`, `FormValuesContext`, `FormErrorsContext`, `FormMetaContext`) plus a legacy all-in-one `FormContext`. `setValue` → immediate state update + 500 ms debounced validation, dependent-field notification (Observer) and dependent `dynamicOptions` refetch.
  3. `FormContent` renders the `<form>`, layout container, loading overlay and submit button; waits until all non-conditional fields report loaded before showing them.
  4. `DynamicFormField` ([src/components/DynamicFormField/DynamicFormField.tsx](src/components/DynamicFormField/DynamicFormField.tsx)) holds the **field registry** (`type` → `React.lazy` component), resolves computed props via `useDynamicField`, checks visibility, wraps in `FieldWrapper` (label/error/description/aria/grid placement) inside `Suspense` with a skeleton fallback.
  5. Field components in `src/components/Fields/<Name>Field/` read/write state via `useOptimizedField` / `useField`.
- Key directories:
  - `src/components/Fields/` — one folder per field type, each with `index.ts` default export (required for the lazy registry). Some have `__docs__/` (stories + MDX).
  - `src/components/StyledElements/` — default-styled primitives (`Input`, `Select`, `Button`…) + `FieldStyles.css`; bypassed when `disableDefaultStyling` is set.
  - `src/components/FieldWrapper/` — label/error/description wrapper (CSS module).
  - `src/context/` — `FormProvider`, `FormRegistryProvider` (multi-form registry keyed by `formId`).
  - `src/hooks/` — public hooks (`formHooks.ts`) + field-level hooks.
  - `src/helpers/` — validation engine, `Observer`, `PropertyProcessor`, defaults, dynamic-options cache.
  - `src/utils/` — field lookup, dependency collection, visibility, scroll-to-error, preload.
  - `src/types/` — all public types (`formTypes`, `fieldTypes`, `primitiveTypes`, `validationsTypes`, `apiTypes`, `functionTypes`).
  - `src/constants/` — whitelist of DOM attributes passed through, array field types, labelless field types.
  - `__test__/` — Vitest tests (root level, **not** under `src`; vitest excludes `src/**`).
  - `docs/` — internal implementation notes.
  - `playground/` — Vite + React 19 demo app (own `package.json`, not published) with one page per field family/feature and a mock `/api/*` middleware. Imports the library from `../src` by default, `../dist` with `npm run dev:dist`. See [playground/README.md](playground/README.md).
- Path alias: `@/*` → `src/*` (tsconfig + vite).

## Front-end specifics
- Routing: n/a (library).
- State: React `useState` in `FormProvider` + context; no external store. Cross-form access via `FormRegistryProvider` + `formId` arguments on hooks.
- Public hooks: `useFormValues/useFormValue`, `useFormErrors/useFormError`, `useFormActions` (`setValue`, `validateField`, `validateForm`, `resetForm`, `getFieldSchema`, `shouldShowField`, `fetchDynamicOptions`, `observer`…), `useFormMeta` + convenience getters, legacy `useForm`.
- Data/API: field-level `dynamicOptions` (`endpoint` with `{{fieldId}}` placeholders, `method`, `dependsOn`, `params`, `headers`, `resultPath`, `transformResponse`, `fetchOnInit`, `pagination`, `forceRefresh`) fetched with `fetch` in `useDynamicOptions`; schema-level `baseUrl`.
- Validation: singleton `validationEngine` (strategy pattern) in [src/helpers/validation/validationStrategies.ts](src/helpers/validation/validationStrategies.ts). Built-ins: `type, password, equalTo, email, url, pattern, length, number, date, array, custom, required`. Extend with `validationEngine.registerStrategy(name, strategy)`. Validation is skipped for untouched (when validate-on-blur), hidden, disabled, or empty non-required fields.
- Styling: plain global CSS + one CSS module (`FieldWrapper.module.css`, camelCase locals). No Tailwind/CSS-in-JS. Consumers override via `className`/`styles` props per element or `disableDefaultStyling`.
- Layout: `options.layout.layoutType` `grid|flex|block` (grid defaults to 12 columns); per-field `gridColumn`, `gridRow`, `offsetColumnStart/End`.
- i18n/RTL: none. Hard-coded English strings ("Submit", "Submitting...", "Loading form fields...").

## Conventions
- Each field: `src/components/Fields/XField/XField.tsx` + `index.ts` (`export default`), component wrapped in `React.memo`, typed with its `XFieldType` from `@/types`.
- Imports appear grouped by comment headers (external → `@/` global → relative) in newer files; `@/` alias for cross-folder imports.
- New field type checklist: add component folder → add lazy entry in `fieldComponents` in `DynamicFormField.tsx` → add type to `src/types/fieldTypes.ts` (`FieldTypes`, field interface, `FormFieldType` union) → export from `src/components/Fields/index.ts` if public → optionally add to `FIELD_COMPONENT_MAP` in [src/utils/fieldTypes.ts](src/utils/fieldTypes.ts) for idle preloading → story in `__docs__/`.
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
- **Test suite baseline: 4 of 7 files / 5 tests fail (pre-existing)**: two files import the removed `src/components/DynamicFormComponents/*` path; `DynamicForm.test.tsx` dies on `requestIdleCallback` (absent in jsdom); `FormContent.test.tsx` mocks `../src/utils/fieldUtils` with only `scrollToFirstError`, which breaks `extractFieldTypes`. The newer suites (`__test__/FormCore.test.tsx`, `__test__/fields/FieldFixes.test.tsx`, `__test__/validation/`) pass and polyfill `requestIdleCallback`. Don't treat those 5 failures as caused by your change.
- lint-staged runs `npm run test` for staged `src/**` files, so with the suite red every `src` commit fails the pre-commit hook. The ignore glob/`.vitestignore` still reference the old `DynamicFormComponents` folder.
- `tsc` only covers `src/`; `__test__/` is never typechecked (e.g. it imports a non-existent `FormDataCollection` type).
- Two field registries: the lazy map in `DynamicFormField.tsx` (authoritative) and `FIELD_COMPONENT_MAP` in `src/utils/fieldTypes.ts` (preload only, partial). Keep them consistent when adding types.
- `DynamicFormField` is `React.memo` with a custom comparator that checks `fieldId, type, label, required, disabled, showSkeletonLoading, skeleton, content, fields` — changing other schema props (e.g. computed `options`/`placeholder`/`className` on a field nested in a container/group) on an already-rendered field will not re-render it. When changing nested-field behaviour, test at nesting depth ≥2.
- `FormProvider` returns early when nested in another `FormContext` **before** several hooks run, and `formHooks` call `useContext` inside `if (formId)` — both rely on those conditions never changing for a mounted component.
- Load gate: `FormContent` keeps the form hidden until every top-level field without `visibility` has signalled it loaded. The signal is a `LoadSignal` sibling rendered inside the field's `Suspense` in `DynamicFormField` (not a ref), so custom fields and custom container components no longer need to forward `ref`. Published 1.1.0-beta.15 still used the ref signal, so there a top-level `content`, `group`, `gridview` or ref-dropping custom container hangs the form.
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
