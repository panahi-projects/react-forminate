# Hotfix 1.1.1: bugs found in 1.1.0

Every bug below was reproduced by a failing test in `__test__/hotfix111/` before it was fixed.
"New" means that it was not on the known limits list of the docs.

Rule for every fix: schemas that work in 1.1.0 keep working.

## P0: the form breaks or submits wrong data

| # | Bug | New |
|---|-----|-----|
| 1 | An API response that is not a list (such as `{ "message": "…" }`) crashes the whole form | yes |
| 2 | The response status is ignored, so the body of a 4xx/5xx is taken for options | |
| 3 | When the request after a dependency change fails, the old options and the old choice stay | yes |
| 4 | A cleared `number` field stores `0`, which passes `required`. Typing `-` turns into `0` as well | partly |
| 5 | `radio` and `checkbox` options with numeric values can't be shown as checked or unticked | |
| 6 | Conditions compare numbers in text as text: `"9"` is `greater_than` `18` | yes |

## P1: a feature does not work

| # | Bug | New |
|---|-----|-----|
| 7 | `multiSelect` ignores `disabled` | |
| 8 | A space can't be typed in the `multiSelect` search | yes |
| 9 | `resetForm` leaves the tags of a `multiSelect` | |
| 10 | `multiSelect`: `onCustomChange`, `Focus`, `Blur`, `AddItems` and `RemoveItems` don't fire; it never validates on blur; `validateOnChange` does nothing | partly |
| 11 | A disabled `container`, or a `group` that is not a `fieldset`, doesn't disable its fields | |
| 12 | `{ equalTo: "{{field}}" }` without `type` always fails | yes |
| 13 | `pattern` and length rules always fail on a `number` field | yes |
| 14 | An error stays on screen after the value was corrected, unless the field was blurred before. `multiSelect` and `gridview` never were | yes |
| 15 | A single `checkbox` doesn't call `onCustomChange` | yes |
| 16 | `file`: `onUpload`, `onRemove`, `onError` and `preview: false` do nothing; one file has no preview | |
| 17 | `file`: a removed file can't be chosen again | yes |
| 18 | `file`: removing one preview breaks the others | yes |
| 19 | `file`: `onCustomUpload` changes what is stored; `multiple` with one file stores no array | partly |
| 20 | `gridview` ignores `dependsOn`, `disabled` and events; with `fetchOnInit: false` it stays empty; it can't show a list of strings | partly |
| 21 | `_defaultValue` of a field that is added to the schema later is ignored | yes |
| 22 | A computed `text` of a `button` crashes the form | yes |
| 23 | `contains` on a list matches parts of its items: `java` matches `javascript` | yes |

## P2: smaller faults

| # | Bug | New |
|---|-----|-----|
| 24 | Values in an `endpoint` are not encoded, so `a&b` or `../c` changes the request | yes |
| 25 | `baseUrl` is documented as the prefix of endpoints, but not used | yes |
| 26 | `pagination.startPage: 0` still starts with page 1 | yes |
| 27 | `resetForm` doesn't reload options that depend on a restored value | yes |
| 28 | `debounceSearch` has no effect | |
| 29 | `styles` doesn't reach the controls; `content` ignores `className` and `styles` | partly |
| 30 | `button`: `iconPosition`, `iconSize`, `iconColor`, `iconBackgroundColor` and `events` are ignored | partly |
| 31 | The `formId` prop of `DynamicForm` has no effect | |
| 32 | `getFieldSchema` and `useFormFieldSchema` return computed props unresolved | |
| 33 | `aria-label`, `ariaRequired`, `ariaInvalid`, `ariaLive`, `ariaLabelledby` and `ariaHidden` are overwritten or ignored | partly |
| 34 | The `defaultValue` of a computed prop is ignored when its function throws | yes |
| 35 | A default of `0` is not shown by `select` and `radio` | yes |
| 36 | A rule's `message` is ignored for a value of the wrong type | yes |
| 37 | `minDate`/`maxDate` such as `06/06/2025` shift by a day, depending on the time zone | yes |
| 38 | `specialCharsPattern` with the `g` flag fails every second time | yes |
| 39 | Rules run on an optional `file` field that was emptied | yes |
| 40 | `group` and `container` pass schema props to the DOM, with React warnings | yes |
| 41 | Skeletons ignore `gridColumn` and `gridRow` | |
| 42 | A single checkbox with `options: undefined` shows its description twice | yes |
| 43 | TypeScript rejects computed `placeholder`, and conditions with a boolean or a list | partly |
| 44 | `onCustomSearch` of a `multiSelect` gets the field's id instead of the search text (found by QA) | yes |

## Not in this hotfix

These are missing features or intended behaviour, not bugs. They stay on the known limits list:
uploads (`uploadUrl`, `remoteUrl`, …), a request body and `metadataPath` for `dynamicOptions`, translations of the
built-in texts, async computed props, values of hidden fields in the submit, relative URLs in `{ type: "url" }`,
one kind of check per rule, and `select` storing its value as text.

TypeScript also rejects computed `className` and `validation`. Allowing them makes `FormFieldType` no longer a
`BaseField`, which would break apps that compile today, so it has to wait for a minor release.

## What the fixes cost

They add about 1 KB (gzip) to each form: 21.2–21.8 KB in 1.1.0, 22.1–22.7 KB in 1.1.1. The 1.1.0 limit of 22 KB per
form is raised to 22.7 KB. The library-only limit (22.5 KB) stays, and the bundle is still the smallest of the three:
Formik needs 25.7–26.2 KB, React Hook Form 39.1–39.6 KB.
