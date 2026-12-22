# Changelog

All notable changes to `react-forminate` are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0-beta.16] - 2026-12-22

### ⚠️ Behaviour changes

Check these when upgrading from 1.1.0-beta.15:

- **`url` rule with `requireAbsolute: true`** now requires an `http://` or `https://` scheme and a host. `example.com` and protocol-relative `//host` are rejected. Hosts with no dot are accepted when the scheme is present, e.g. `http://localhost:3000`, `http://intranet`, `http://api:3000`. Hostnames with underscores (e.g. some Docker Compose service names like `http://my_service`) are not valid hostnames and are rejected.
- **The `<form>` now renders `noValidate`.** The browser's built-in validation no longer blocks submit for `type="email"` / `"url"` fields; the library's own validation handles them.
- **Dependent select values are cleared** when a dependency change re-fetches the options and the current value is no longer among them. Example: the city is cleared when the country changes.
- **Disabled buttons** with default styling keep their colour at 0.65 opacity, instead of white text on a light grey background.
- **`fetchDynamicOptions`** now resolves with the fetched options instead of `undefined`. Its public type is still `Promise<void>`.
- **Fields show while a field type loads.** The form used to stay invisible until every field had loaded. Now the fields that are ready render at once, and a field whose type is still loading shows `options.skeleton` (nothing with `visible: false`). The loading overlay and the hidden submit button stay until all types have loaded.
- **Custom components that use the hooks** (JSON schemas are not affected):
  - The actions from `useFormActions()` are now stable. An effect or memo that lists `validateForm`, `validateField` or the whole actions object as a dependency no longer re-runs on every change, unless the component also reads `shouldShowField` or `getFieldSchema`. List the values it depends on instead.
  - If you override one of the form contexts, render its `.Provider`, e.g. `<FormErrorsContext.Provider value={...}>`. With React 19's shorter `<FormErrorsContext value={...}>`, only a `DynamicForm` below it follows the override. These use the form's own state instead: `useFormActions()`, `useFormValue()` and `useFormError()` in a component outside `DynamicForm`, e.g. a toolbar next to `children` in a `customProvider`; the fields of a `container` whose `as` component renders the override; and, for `FormRegistryContext`, the hooks that take a `formId`. Overrides through `customProvider` still work.

### Added

- **Button field**:
  - `variant` (`primary | secondary | tertiary | link`) and `size` (`small | medium | large`) add `form-button-<variant>` / `form-button-<size>` classes, with default styles.
  - `icon` is rendered before the text.
  - `loading` disables the button, sets `aria-busy="true"` and shows a spinner.
  - With `disableDefaultStyling` the classes are still added, but the spinner has no default look. Style it through `.form-button-spinner`.
- **File field validation**: `maxSizeMB`, `minFiles` and `fileTypes` are now enforced.
  - `fileTypes` accepts MIME types, wildcards such as `image/*`, and extensions such as `.pdf`.
  - Errors show as soon as files are picked.
- **Form-level `options.disableDefaultStyling`** is the default for every field and the submit button. A field's own `disableDefaultStyling` overrides it.
- **`options.submit.className` and `options.submit.styles`** are now applied to the default submit button.
- **`scrollOnErrorValidation`** now focuses the first invalid field after scrolling to it.
- **GridView keyboard support**:
  - Items are radios inside a labelled radiogroup.
  - Enter and Space select an item.
  - Items show a visible focus ring.
- **README**: how to import the default styles, and an upgrade note for the 1.1.0-beta.10 renames (`submit.visibility` → `submit.visible`, `skeleton.showSkeletonLoading` → `skeleton.visible`).
- **Playground** (`npm run playground`): a Vite app in `playground/` that demos every field type and feature against the library source. `npm --prefix playground run dev:dist` runs it against the built `dist/` instead.

### Changed

- **Forms render in their first commit.** Text-like inputs, `select`, `radio`, `checkbox`, `textarea` and `date` are bundled with the library instead of loaded per field type, and no field type goes through `React.lazy` or `Suspense` any more. A form made of these types no longer waits for React's Suspense reveal (about 300 ms, sometimes twice) before it shows.
  - `group`, `container`, `content`, `spacer`, `button`, `gridview`, `file` and `multiSelect` are still loaded on demand. A form imports all the types it needs at once, nested and hidden fields included, so there is no second wave.
  - Components added with `registerField` still render inside a `Suspense` boundary, so a `React.lazy` custom field keeps working.
- **A change re-renders only the fields it affects.** Typing, focusing or blurring a field re-renders that field, plus the fields whose visibility or computed props depend on it. It used to re-render every field in the form.
  - Built-in fields subscribe to their own value, error, touched and blurred state. `useField` and `useOptimizedField` return the same shape as before. Reading `values`, `errors` or `dynamicOptions` from `useField`, or `formContext` from `useOptimizedField`, subscribes the component to all of it, as before. These properties are now getters, so their types are `readonly`.
  - `useFormValue(fieldId)` and `useFormError(fieldId)` re-render only when that field's value or error changes.
  - `useFormActions()` and `useFormActions(formId)` re-render a component only if it reads `shouldShowField` or `getFieldSchema`. A component that only uses the other actions, e.g. `setValue`, no longer re-renders on every change.
  - `useFormValues`, `useFormErrors` and `useFormMeta` re-render when the part of the state they return changes. For `useFormMeta` that is `touched`, `blurred`, `dynamicOptions` or the schema. With a `formId`, they re-render on every change in that form.
  - `useForm`, `useFormReg` and a direct `useContext(FormContext)` or `useContext(FormRegistryContext)` still update on every change.

### Fixed

- **`useField`** logged `[fieldId] Observer triggered!` to the console on every dependency change.
- **Validation after a pause in typing** used one timer for the whole form. A change to another field within 500 ms cancelled the first field's validation, its `equalTo` re-checks and the re-fetch of its dependent options. Each field now has its own timer.
- **Nested computed props.** Inside a `container` or `group`, at any depth, a field whose `visibility` is `{ fn, dependsOn }` never appeared or disappeared, and a changed computed `placeholder` was not shown. A `placeholder` is still recomputed only when another computed prop in the same container or group, e.g. a `label`, depends on the same field.
- **`FormRegistryProvider`**:
  - After a form's `formId` changed, the form stayed registered under the old one until the next change in it.
  - A select with `fetchOnInit` requested its options more than once on mount.
- **`customProvider`** that supplies only `FormContext` crashed with "Cannot destructure property 'validateForm'".
- **Stuck loading state.** These forms stayed in the loading state forever and never showed their fields or submit button:
  - a form with a top-level `group`, `container`, `content` or `gridview`;
  - a `container` whose custom `as` component doesn't forward `ref`.

  Custom fields no longer need to forward `ref`.
- **`requiredMessage`** was ignored; the generic "This field is required." always showed.
- **`url` with `requireAbsolute`**:
  - It rejected valid URLs with a query string, a hash, `localhost` or a port.
  - It accepted addresses with no protocol.
  - The URL patterns could freeze the page on long input (catastrophic regex backtracking).
- **`equalTo`** was not re-checked when the field it points to changed, so a confirm-password error could go stale.
- **Dependent select** kept its old value after its parent changed, e.g. Osaka stayed selected after switching to Germany.
- **Invalid email or url values** made the submit button do nothing, because the browser's validation cancelled the submit.
- **Computed `content`** (`{ fn, dependsOn }`) inside a `container` or `group`, at any depth, did not update. JSX content nested two or more levels deep crashed with "Converting circular structure to JSON".
- **MultiSelect**:
  - An outside click and Escape didn't close the dropdown. Escape now also returns focus to the control.
  - Options that mixed strings and `{ value, label }` objects crashed the form.
  - A schema `className` or a validation error replaced the `multiselect-wrapper` class, so the dropdown lost its position.
- **Radio**: `innerItemsClassName` / `innerItemsStyles` only worked with `disableDefaultStyling: true`.
- **Spacer**: passed schema props such as `gridColumn` to the DOM, causing React warnings.
- **Select** with `disableDefaultStyling`: passed `hasError` to the DOM, causing a React warning.
- **GridView**:
  - The Previous and Next buttons submitted the form.
  - A GridView inside a `container` ignored its own `pagination` and `fetchOnInit` settings.

## [1.1.0-beta.15] and earlier

See the [GitHub releases](https://github.com/panahi-projects/react-forminate/releases) and the git history.
