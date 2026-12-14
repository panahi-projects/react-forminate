# Changelog

All notable changes to `react-forminate` are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### ⚠️ Behaviour changes

Check these when upgrading from 1.1.0-beta.15:

- **`url` rule with `requireAbsolute: true`** now requires an `http://` or `https://` scheme and a host. `example.com` and protocol-relative `//host` are rejected. Hosts with no dot are accepted when the scheme is present, e.g. `http://localhost:3000`, `http://intranet`, `http://api:3000`. Hostnames with underscores (e.g. some Docker Compose service names like `http://my_service`) are not valid hostnames and are rejected.
- **The `<form>` now renders `noValidate`.** The browser's built-in validation no longer blocks submit for `type="email"` / `"url"` fields; the library's own validation handles them.
- **Dependent select values are cleared** when a dependency change re-fetches the options and the current value is no longer among them. Example: the city is cleared when the country changes.
- **Disabled buttons** with default styling keep their colour at 0.65 opacity, instead of white text on a light grey background.
- **`fetchDynamicOptions`** now resolves with the fetched options instead of `undefined`. Its public type is still `Promise<void>`.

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

### Fixed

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
