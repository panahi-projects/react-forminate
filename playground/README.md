# react-forminate playground

A small Vite + React 19 app that exercises every built-in field type and the main features of `react-forminate`, so you can see what the package can do and spot where it breaks.

## Run

```bash
cd playground
npm install
npm run dev        # http://localhost:5180, library imported from ../src (HMR on library edits)
npm run dev:dist   # builds the library, then imports ../dist like an npm consumer would
```

From the repo root, `npm run playground` builds the library first and then does the same as `npm run dev` here. The styling pages always use that build, because each one chooses which of the CSS files to load.

## Pages

| Page | Shows |
| --- | --- |
| Overview | Every field type and the page it lives on |
| Text inputs | text, email, password, number, tel, url, search, date, textarea on a 12-column grid |
| Selection fields | select, multiSelect, radio, checkbox group, single checkbox |
| File uploads | file field with base64 / metadata / File storage formats |
| Layout & structure | group, container (columns, custom component), spacer, content, grid offsets |
| Validation | built-in rules, async custom rule, scroll to first error |
| Conditional logic | visibility rules and computed `{ fn, dependsOn }` props |
| Conditions with and, or, not | nested conditions for visibility, required, disabled and the submit button; `loadingText`; `debounce`; computed `className`, `description` and `validation` |
| Multi-step form | `multiStep`: a step with a condition, `progressText`, an async rule between steps |
| Stepper | `stepper` beside the steps with a locked step, `initialStep`, `allow`; then every variant in both orientations, also from right to left |
| API-driven fields | `dynamicOptions`: fetch on init, cascading select, paginated gridview |
| Loading, empty and failed options | `dynamicOptions` on select, multiSelect, radio, checkbox and gridview: their states, "Try again", own texts |
| Requests on events | `events` as data: `request`, `set`, `setOptions`, `message`, `if` and `run`; `allowedEndpoints` and `onRequest`; a redirect, a text, a late answer and a refused address |
| Buttons & external control | button field (submit/reset), `useFormActions(formId)` from outside the form |
| Extending the package | `registerField`, `validationEngine.registerStrategy`, `errorComponent`, `disableDefaultStyling`, `isLoading` |
| Schemas from a database | `stringifySchema` and `parseSchema`: edit the stored JSON, functions included, and the form follows; `$host` for an async rule |
| Styling (7 pages) | The same schema with design tokens, Tailwind CSS, Tailwind on the default styles, CSS Modules, Bootstrap, shadcn/ui and Material UI |
| Multiple forms | two forms coordinated through `FormRegistryProvider` |

Every page shows the form's live values, errors and last submit result, and a "Demo source" panel with the schema behind it.

## How it is wired

- [vite.config.ts](vite.config.ts) aliases `react-forminate` to `../src/index.ts` (or `../dist/index.es.js` when `FORMINATE_SOURCE=dist`), maps the library's internal `@/` alias, and dedupes React so the library and the app share one copy.
- [mock-api.ts](mock-api.ts) is a Vite middleware that serves `/api/countries`, `/api/countries/:code/cities`, `/api/products`, `/api/username-available`, `/api/orders/:number` (and `/returns`, which needs a header), `/api/redirect`, `/api/text`, `/api/empty`, `/api/slow` and `/api/flaky` (fails twice, then works), with 300 ms latency (`/api/slow`: 1.5 s), so the dynamic demos run offline.
- Demos live in [src/demos/](src/demos/), one file per page, registered in [src/demos/index.ts](src/demos/index.ts). A demo can list `knownIssues`. They show as a callout on the page, with a toggle that force-shows forms the library leaves hidden.

The styling pages live in [src/styling/](src/styling/) and run in a frame ([styling.html](styling.html)), so that the global CSS of one framework cannot reach another page.

## Adding a demo

1. Create `src/demos/<id>.tsx` exporting a `Demo` (`id` must match the file name, so "Demo source" can find it).
2. Add it to the array in `src/demos/index.ts`.
3. If the page hits a library bug, describe it in `knownIssues` instead of working around it.
