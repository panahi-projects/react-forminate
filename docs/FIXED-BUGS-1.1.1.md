# Bugs fixed in react-forminate 1.1.1

All 44 bugs of 1.1.0 that are listed here are fixed in 1.1.1.

| Priority | Meaning                               | Bugs |
| -------- | ------------------------------------- | ---- |
| P0       | The form breaks or submits wrong data | 6    |
| P1       | A feature does not work               | 17   |
| P2       | Smaller faults                        | 21   |

## P0: the form breaks or submits wrong data

| #   | Where               | In 1.1.0                                                                       | Now                                              |
| --- | ------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------ |
| 1   | `dynamicOptions`    | A response that is not a list crashed the whole form                           | The error is logged and the field has no options |
| 2   | `dynamicOptions`    | The body of a 4xx or 5xx response was taken for options                        | It counts as a failed request, with one retry    |
| 3   | `dynamicOptions`    | If the request failed after a parent change, the old options and choice stayed | Both are cleared                                 |
| 4   | `number`            | A cleared field stored `0` and passed `required`; typing `-` became `0`        | It stores `""`; negative numbers can be typed    |
| 5   | `radio`, `checkbox` | Options with numeric values never looked checked                               | They work, and the value stays a number          |
| 6   | Conditions          | Numbers in text were compared as text, so `"9"` was greater than `18`          | They are compared as numbers                     |

## P1: a feature does not work

| #   | Where                | In 1.1.0                                                                                                  | Now                                                                              |
| --- | -------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 7   | `multiSelect`        | Ignored `disabled`                                                                                        | Can't be opened or changed while disabled                                        |
| 8   | `multiSelect`        | A space couldn't be typed in the search                                                                   | It can                                                                           |
| 9   | `multiSelect`        | `resetForm` left the tags on screen                                                                       | The tags follow the value                                                        |
| 10  | `multiSelect`        | Its `onCustom*` events, validation on blur and `validateOnChange` did nothing                             | They work                                                                        |
| 11  | `container`, `group` | Disabling one didn't disable the fields inside                                                            | All nested fields are disabled                                                   |
| 12  | Validation           | `{ equalTo: "{{field}}" }` without `type` always failed                                                   | It works                                                                         |
| 13  | Validation           | `pattern`, `minLength` and `maxLength` always failed on a `number` field                                  | They check its digits                                                            |
| 14  | Validation           | An error stayed after the value was corrected, unless the field had been left before                      | It is checked again on every change                                              |
| 15  | `checkbox`           | A single checkbox didn't call `onCustomChange`                                                            | It does                                                                          |
| 16  | `file`               | `onUpload`, `onRemove`, `onError` and `preview: false` did nothing; a single file had no preview          | They work, and one file has a preview                                            |
| 17  | `file`               | A removed file couldn't be chosen again                                                                   | It can, also with several files                                                  |
| 18  | `file`               | Removing one preview broke the others                                                                     | The others stay                                                                  |
| 19  | `file`               | `onCustomUpload` changed the stored value; `multiple` with one file stored no list                        | The value is the same with or without the event; `multiple` always stores a list |
| 20  | `gridview`           | Ignored `dependsOn`, `disabled` and events; stayed empty with `fetchOnInit: false`; couldn't show strings | All of these work                                                                |
| 21  | Default values       | `_defaultValue` was ignored for a field added to the schema later                                         | It is applied                                                                    |
| 22  | `button`             | A computed `text` crashed the form                                                                        | It works                                                                         |
| 23  | Conditions           | `contains` on a list matched parts of items: `java` matched `javascript`                                  | It needs a whole item                                                            |

## P2: smaller faults

| #   | Where                | In 1.1.0                                                                                 | Now                                                            |
| --- | -------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 24  | `dynamicOptions`     | Values in an `endpoint` were not encoded, so `a&b` changed the request                   | They are URL-encoded, except at the very start of the endpoint |
| 25  | `dynamicOptions`     | `baseUrl` was not used                                                                   | It is put before relative endpoints                            |
| 26  | `dynamicOptions`     | `startPage: 0` still began with page 1                                                   | It begins with page 0                                          |
| 27  | `resetForm`          | Options of a restored parent value were not loaded again                                 | They are                                                       |
| 28  | `multiSelect`        | `debounceSearch` had no effect                                                           | It delays the search; there is no delay by default             |
| 29  | Styling              | `styles` didn't reach the controls; `content` ignored `className` and `styles`           | They are applied                                               |
| 30  | `button`             | `iconPosition`, `iconSize`, `iconColor`, `iconBackgroundColor` and `events` were ignored | They work                                                      |
| 31  | `DynamicForm`        | The `formId` prop had no effect                                                          | It works and wins over the schema's `formId`                   |
| 32  | Hooks                | `getFieldSchema` and `useFormFieldSchema` returned computed props unresolved             | They return the resolved values                                |
| 33  | Accessibility        | `aria-label`, `ariaRequired` and similar props were ignored or overwritten               | The schema's values win                                        |
| 34  | Computed props       | `defaultValue` was ignored when the function threw an error                              | It is used                                                     |
| 35  | `select`, `radio`    | A default of `0` was not shown                                                           | It is                                                          |
| 36  | Validation           | A rule's `message` was ignored for a value of the wrong type                             | It is shown                                                    |
| 37  | Validation           | `minDate`/`maxDate` such as `06/06/2025` could be a day off, depending on the time zone  | Days are compared as days                                      |
| 38  | Validation           | `specialCharsPattern` with the `g` flag failed every second time                         | It gives the same result every time                            |
| 39  | `file`               | Rules ran on an optional field that was emptied                                          | They are skipped                                               |
| 40  | `group`, `container` | Schema props ended up in the HTML, with React warnings                                   | They don't                                                     |
| 41  | Skeletons            | Ignored `gridColumn` and `gridRow`                                                       | They take the field's place in the grid                        |
| 42  | `checkbox`           | A single checkbox with `options: undefined` showed its description twice                 | It shows it once                                               |
| 43  | TypeScript           | Rejected a computed `placeholder`, and conditions with a boolean or a list               | Accepts them                                                   |
| 44  | `multiSelect`        | `onCustomSearch` got the field's id instead of the search text                           | It gets the search text                                        |

## Found by QA in the fixes themselves

These four were never published. They came with the fixes above and are fixed too.

| Where                   | Problem                                                                                               | Now                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------- | -------------------- |
| `gridview`              | After `resetForm`, a restored choice that is not on page 1 was lost                                   | It is kept           |
| `select`, `multiSelect` | After `resetForm`, a restored choice was lost if the reloaded options lacked it or the request failed | It is kept           |
| `resetForm`             | Options were requested although the parent field was empty                                            | Nothing is requested |
| `gridview`              | A choice that your code sets shortly after its parent field was lost if it is not on page 1           | It is kept           |

QA also found that #17 was only fixed for a single file. That is corrected.

## How they were checked

- Every bug except #43, which the TypeScript compiler checks, has an automated test in `__test__/hotfix111/`. All 364 tests of the library pass.
- QA tried most of them in Chrome. These have only been checked by automated tests: #13, #16 (`onError`), #22, #23, #26, #31, #36 and #39. Safari and Firefox were not tried.

## Not fixed

These are missing features or intended behaviour:

- `uploadUrl`, `remoteUrl` and the other upload props of `file`
- a request body and `metadataPath` for `dynamicOptions`
- translations of the built-in texts
- async computed props
- values of hidden fields are still submitted
- `{ type: "url" }` accepts relative URLs
- only one kind of check per rule
- `select` stores its value as text
- TypeScript rejects computed `className` and `validation`; allowing them could break apps that compile today, so it waits for a minor release

Some fixes change what a form stores or sends. See "Changed" under 1.1.1 in the [changelog](../CHANGELOG.md).
