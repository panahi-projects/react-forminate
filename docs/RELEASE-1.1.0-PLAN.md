# Release 1.1.0 plan

Branch: `release/1.1.0`. Everything lands here. Merging to `main` publishes to npm, so that is the last step and needs the owner's go-ahead.

## Rules for every change

1. Existing schemas keep working. No renamed option, no changed default value.
2. The bundle stays the smallest of the three libraries: `npm --prefix benchmark run budget` must pass (22 KB per form, 22.5 KB library only).
3. Every bug gets a regression test that fails before the fix.
4. `tsc`, `eslint` and `vitest` are clean before each commit.

## Phase 1: bugs

Several bugs share a cause, so they are fixed by cause and not one by one.

### A. The field processor cache

Today it is one global map keyed by `JSON.stringify(field)`. JSON drops functions and knows nothing about which form a field belongs to.

| Priority | Bug |
| --- | --- |
| P0 | Two forms with the same `fieldId` and shape share handlers: typing in form B calls form A's `onCustomChange` (new, reproduced) |
| P1 | An inline schema keeps its first-render `events`, computed functions and custom validators |
| P2 | A `visibility` function without `dependsOn`, or one that reads `values["x"]`, is never re-checked |
| P2 | The cache is never trimmed |
| P3 | Computed `placeholder` and `className` do not register what they depend on |

Fix: cache per field object in a `WeakMap`, and record which values a computed function really reads. An explicit `dependsOn` is still used as written. Event handlers are looked up when the event fires.

Performance: no `JSON.stringify` per field on every render and submit; the string comparison only runs when a parent passes a new schema object.

### B. Values and options out of step

| Priority | Bug |
| --- | --- |
| P0 | Computed `options`: after the country changes, the old city stays in the values. The user sees "Berlin" and submits "Osaka" |
| P1 | `fetchOnInit` options are empty when a form is unmounted and mounted again within 30 seconds (new, reproduced) |
| P2 | Typing while `fetchOnInit` options load aborts and restarts the request |
| P3 | Aborted requests are retried and logged as failures |

Fix: when a value changes, clear a dependent selection that is no longer offered, in the same update. A select never displays an option that is not its stored value. The fetch cache belongs to the form instance, not to the schema object.

### C. Validation

| Priority | Bug |
| --- | --- |
| P1 | A slow, old async validation result overwrites a newer one |
| P2 | `validateAs: "ipPort"` accepts an IP without a port |
| P3 | `resetForm` does not cancel pending validation |

### D. Fields and accessibility

| Priority | Bug |
| --- | --- |
| P2 | Radio options share one `id` and have no `name` |
| P2 | Scroll to the first error does nothing for a checkbox group |
| P2 | MultiSelect tags cannot be removed with the keyboard, and numeric labels crash the search |
| P2 | A single checkbox cannot store a real boolean |

The single checkbox still stores `"true"` by default, because changing that breaks existing backends. From 1.1.0 `singlePositiveAnswerValue: true` with `singleNegativeAnswerValue: false` stores booleans. The default can change in 2.0.

### E. Package

| Priority | Bug |
| --- | --- |
| P2 | `require("react-forminate")` fails in Node |
| P2 | Server rendering crashes on `document` |
| P2 | Next.js App Router needs a wrapper file, because there is no `"use client"` |
| P3 | Four stale test files are red |

## Phase 2: styling and design systems

Why it is hard today: the default CSS is not in a cascade layer, so it beats every Tailwind v4 utility; the wrapper, checkbox, multi select and grid have no opt-out; classes must be repeated on every field.

Four levels, from least to most control. They can be combined.

1. **Design tokens.** Default styles read CSS variables such as `--rf-primary`, `--rf-border` and `--rf-radius`. The current colours are the fallbacks, so nothing changes until one is set.
2. **Class names per part.** `options.theme.classNames` styles every field of a form from one place, with overrides per field type and per field.
3. **Unstyled mode.** `theme.unstyled: true` removes every default class. `disableDefaultStyling` keeps its current, narrower meaning.
4. **Components.** `theme.components` swaps the native `input`, `select`, `textarea`, `button`, `checkbox` and `radio` for the ones of a design system (shadcn/ui, MUI and others).

```tsx
<FormThemeProvider
  theme={{
    unstyled: true,
    mergeClassNames: twMerge,
    classNames: {
      label: "text-sm font-medium",
      input: "rounded-md border px-3 py-2",
      inputError: "border-red-500",
      error: "text-xs text-red-600",
    },
    fields: { checkbox: { option: "flex gap-2" } },
  }}
>
  <DynamicForm formData={schema} />
</FormThemeProvider>
```

`react-forminate/layered.css` holds the same default styles inside `@layer react-forminate`, for Tailwind v4 projects that want the defaults plus utilities. It is a separate file on purpose: moving the existing file into a layer would let any CSS reset strip the default look of current users.

Performance: the theme is resolved once per form, and a form without a theme skips the work.

## Phase 3: playground

One page per approach, each isolated so their global CSS cannot mix: design tokens, Tailwind (unstyled), Tailwind on top of the defaults, CSS Modules, Bootstrap, shadcn/ui style components, MUI.

## Phase 4: checks

QA on the whole branch, budget, and a benchmark comparison with 1.1.0-beta.16.

## Phase 5: documents

Library README and CHANGELOG, `PROJECT_CONTEXT.md`, and the documentation site (styling guide, fixed behaviours, Next.js page, changelog).

## Phase 6: release

Version 1.1.0, merge to `main`, npm publish, tag `1.1.0`, then the documentation site goes live. Needs approval.

## Not in 1.1.0

Changing these would alter current behaviour or belongs in its own release:

- a boolean single checkbox by default, and an `onSubmit` that only fires when valid
- removing `page` and `limit` from option requests that did not ask for pagination
- the default `url` rule rejecting relative input
- translating built-in texts ("Submit", "Clear all", "Search...")
