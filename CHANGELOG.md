# Changelog

All notable changes to `react-forminate` are listed here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.6.0] - 2026-12-31

Schemas from a server, with functions stored in them, requests on field events, more validation rules, images and your own icons. Stored functions, requests and rules are listed under the beta version below; new since then is listed here. If you set `allowedOrigins`, `allowedEndpoints` or `onRequest`, or check rules outside a form, read "Changed" here and below first.

### Added

- **Images** (#73): a `content` field takes `src`, `alt`, `width` and `height`. `src` is a web address, a relative one or `data:image/…`; it is used as it is, without placeholders. With `allowedOrigins`, `allowedEndpoints` or `onRequest`, only the sites that `dynamicOptions` may use work. `validateSchema` checks the address and asks for `alt`, and `stringifySchema` refuses `blob:` addresses.
- **Icons** (#75): `icons` of a `multiSelect` field replaces `chevron`, `remove` and `check`, and `icons` of a `file` field adds `upload` and replaces `remove`. Each is a React element, a component or text, or `{ "$host": "name" }` in a stored schema. Names for screen readers stay. The new styling part `uploadIcon` and the type `FieldIcon`.

### Changed

- **An app that already sets `allowedOrigins`, `allowedEndpoints` or `onRequest` and shows stored files in a `file` field**, e.g. in a form for editing, has to add the site of those files, such as its CDN, to `allowedOrigins`. Otherwise the field shows the address as text instead of the image, see "Fixed". If you had no `allowedOrigins` until now, it also takes the place of the sites in `allowedEndpoints` for `dynamicOptions`, so list those too.
- The code of `scrollOnErrorValidation` is loaded on demand, at the submit, together with that of the length and number rules (about 2 KB, once). If that fails, the form doesn't scroll; the errors are shown as before.
- In a right-to-left form, the arrow and "Clear all" of a `multiSelect` are now at the end of the field, as they are in a left-to-right one.

### Fixed

- **The preview of a `file` field could send an answer to any site.** With `storageFormat` `blobUrl` or `base64`, the value was loaded as an image. A text field or an option with the same id, also in another form with the same `FormProvider`, could put an address with private data there. With `allowedOrigins`, `allowedEndpoints` or `onRequest`, only `blob:` and `data:` addresses and the sites that `dynamicOptions` may use are now loaded; any other address is shown as text. `set` in a field event now refuses a value that does not fit every field with that id.
- **`onRequest` got the address of `dynamicOptions` as the schema wrote it**, such as `//partner.example/items`, which an app could take for one of its own site and add a token to. It now gets the full address, `https://partner.example/items`, as it does for requests of events, and exactly that one is requested. If your `onRequest` compares with a relative address, compare with `location.origin` instead: `new URL(url).origin === location.origin`.
- **`dynamicOptions` could send the password of another form** with the same `FormProvider`. Now no password field that was shown in any of these forms is sent. That also holds if two providers get the same schema object, where a stored function could read such a password too.
- **The `query` of a request in a field event could grow without a limit**, to an address of hundreds of megabytes. What is filled in in an address now has one limit of 100,000 characters for all of it, and the names in `query` count once for each item of their list. The names in a `body` count towards its limit as well.
- **The address of `dynamicOptions` could grow in the same way**, if many `params` contain one long value. The values in it now have a limit of 100,000 characters together.

## [1.6.0-beta.1] - 2026-12-31

Schemas that come from a server: functions stored with the schema, requests on field events and more validation rules. A beta: names and behaviour can still change.

### Added

- **Requests on field events** (#69). An entry of `events` can be data instead of a function: `request`, with `onSuccess` and `onError`, `set`, `setOptions`, `message`, `if` with `then` and `else`, and `run`. Values of fields and of the answer are filled in as `"{{fieldId}}"`, `"{{$response.name}}"` and `"{{$status}}"`. Functions work as before.
  - **`allowedEndpoints`**, a prop of `DynamicForm` and `FormProvider`, lists the addresses. Without it, events send nothing. If `allowedOrigins` is set, it limits the sites for events as well.
  - **`onRequest(url, init)`** is called before each request, also those of `dynamicOptions`, to add headers or refuse it.
  - With `allowedEndpoints` or `onRequest`, and without `allowedOrigins`, `dynamicOptions` reach only the page's own site and the sites in `allowedEndpoints`, and follow no redirects. Without these props they work as before.
  - An event starts its actions at most 20 times without any input by the user, so an endless chain ends.
  - A request ends with a newer event, a reset, the removal of the form, or a change of a value that was sent. Redirects are refused, and passwords are never sent.
  - `run` can be a stored function, `{ "$fn" }`, or a name, `{ "$host" }`.
  - `validateSchema` checks all of this, and with the option `allowedEndpoints` also the addresses. It warns about events that a field type never has, such as `onCustomClick` on a `group`, also if they hold functions.
  - Every form loads about 0.2 KB more. The rest, about 7.5 KB, is loaded as soon as a field with actions is shown. If that fails, it is tried again at the event, and if it fails again, the field shows the message of a failed request.
  - The styling part `eventMessage`, and the types `EventAction`, `EventActions`, `EventRequest`, `EventRunContext` and `OnRequestType`.
- **Schemas with functions can be stored as JSON** (#64). `stringifySchema(schema)` stores a function as its text, `{ "$fn": "(value) => value > 3" }`, and `parseSchema(json)` makes a schema for `DynamicForm` of it. The text is never run as JavaScript: the package computes the result itself, so it works under a strict Content Security Policy. Stored functions reach nothing but their arguments, never get the value of a password field, and have limits for their work and memory, which each schema has for itself.
  - They work in computed properties, `custom`, `equalTo`, `notEqualTo`, `transformResponse` and `options.submit.disabled`.
  - What can't be stored, such as `async` functions, event handlers, React elements and components, is stored by its name, `{ "$host": "name" }`, and handed in as `host`. `stringifySchema` throws an error that names each function it can't store and why.
  - `validateSchema` checks where both are and what they hold, and the names if you pass those of your app as `hostNames`. It checks the texts of the functions only with `validateSchema(JSON.parse(json), { parseSchema })`, which takes the parsed object and not the text, and otherwise says in one warning that it didn't.
  - `parseSchema` reports what it can't use in the console, or to the option `onProblem`.
  - `parseSchema` adds about 16 KB (gzip) to an app. Without it, an app loads none of that, also if it calls `validateSchema`.
  - New types: `StoredFunction`, `HostReference`, `SchemaHost`, `ParseSchemaOptions` and `StringifySchemaOptions`.
  - A function that reads a password is reported by `stringifySchema`, `parseSchema` and `validateSchema`. `equalTo: "{{password}}"` does the same.
  - `validateSchema` reports the field ids `$$typeof` and `__proto__`.
- **Limits from other fields**: `{ minDate: "{{startDate}}" }`, also in `maxDate`, `min`, `max`, `multipleOf`, `minLength`, `maxLength`, `minItems` and `maxItems`. While the other field is empty, there is no limit.
- **`when`** on any built-in rule: the rule applies only while this condition holds, or if it is malformed.
- **`dependsOn` on a `custom` rule** gives the function the values of the listed fields as its second argument. Without it, the function is called as before.
- **The rules `notEqualTo`, `integer` and `multipleOf`.** Empty values pass. For `notEqualTo`, the number 5 and the text "5" are equal.
- A field that was checked before is checked again when a value changes that its rules use in one of these ways.
- `validateSchema` checks all of this. It also reports limits that are neither a number nor a date, an `equalTo` that points at its own field, and rules that don't fit the field type, such as `minItems` on a `text` field. A rule object checks one kind only, so it reports rules with more than one, such as `{ password: true, notEqualTo: "{{old}}" }`, and names the one that is checked.
- The types `FieldValidationRule`, for the rules in a schema, and `FieldReference`. `ValidationRule`, which your own strategies get, keeps its number and date limits. In TypeScript, the `validation` of a field is now a list of `FieldValidationRule`, so a limit that you read from there can be a text.

### Changed

- An object or text in `events` caused an error in the browser at each event until now. It is now read as actions. If it holds none, the console says so and nothing happens.
- In TypeScript, a handler in `events` is now a function or `EventActions`. A component of your own that reads `events` and calls a handler itself needs a check for a function. At run time, components get only functions.
- A rule that holds an object with the key `$fn` or `$host` anywhere, or a computed `validation` that does, lets no value pass, because nobody gave the schema to `parseSchema`. In a property of a field, such an object is ignored; `visibility` leaves the field visible. Both warn in the console.
- The code of the `group`, `container`, `spacer` and `content` fields is now one file that is loaded on demand, instead of four.
- **The code of the length, number, date, array and `equalTo` rules (`minLength`, `maxLength`, `min`, `max`, `minDate`, `maxDate`, `minItems`, `maxItems`, `equalTo`) is loaded on demand**, together with the new rules. Every form loads about 0.3 KB less. A form with such a rule loads 1.9 KB more once the user focuses something in it, or together with its field types if it has some that are loaded on demand, such as `group` or `multiStep`. For a computed `validation` it is loaded at the first check. Schemas, messages and the order of errors stay the same.
  - The names `notEqualTo`, `integer`, `multipleOf`, `when` and `dependsOn` in a rule had no effect until now. A rule that you registered yourself still wins, also under one of these names, and gets its options untouched. In a rule that also has an older option, such as `email` or `min`, the older one decides what is checked, as before.
  - A check waits for the code, so no value passes unchecked. If the download fails, the field is invalid with the rule's `message` or "Invalid value", the reason is in the console, and the next check tries again.
  - `validationEngine.strategyFor(rule).validate(...)` returns a promise for these rules. `validationEngine.validate` always did. A strategy of your own that calls a built-in one has to `await` it: `isValid` of a promise is `undefined`.
  - A test that reads such an error, or the step after "Next", right after an event can be too early, now also with `equalTo`. Wait for it, e.g. with `findByText`, or load the code in your setup file: `await validationEngine.validate("", [{ minLength: 0 }])`.

## [1.5.0] - 2026-12-30

A stepper for multi-step forms, with steps that can be locked. Schemas need no changes. The details are in the beta version below; new since then are the fixes listed here.

### Added

- **The field type `stepper`** shows the steps of a `multiStep` field and opens them on a click. Its styles are in `react-forminate/extras.css`.
- **`stepLocked`** and `lockedText` keep the user from a step while a condition holds, and `initialStep` sets the step to start with.

### Fixed

- **A submit while the form is still loading no longer skips the steps** (#81). A form with a field type that is loaded on demand, such as `multiStep`, called `onSubmit` at once, past all steps and locks. The submit, and the `onClick` of a `button` field that submits, now wait until the field types have loaded and then run once, as "Next" in a form with steps. A reset or another form in the meantime gives them up.
- On a narrow screen, the text about a locked step goes below the buttons instead of into a small column beside them.

## [1.5.0-beta.1] - 2026-12-30

Shows the steps of a multi-step form and lets the user jump between them. Schemas need no changes.

### Added

- **The field type `stepper`** shows the steps of the form's `multiStep` field, with their state, and opens them on a click. It comes in the variants `numbers`, `dots`, `bar` and `tabs`, horizontal or vertical. `allow` says which steps a click opens. A jump forward checks the steps on the way, as "Next" does.
- **`stepLocked`** on a step of a `multiStep` field, a `group` or `container`: while the condition holds, neither "Next" nor a stepper gets to the step or past it, and the form can't be submitted. That includes the step on screen, if it gets locked, and `button` fields that submit: their `onClick` is not called. Once a later step was shown, the lock stops nothing. `lockedText` on the `multiStep` field says why the user can't go on. A lock is no protection, so a server has to check it too.
- **`initialStep`** on a `multiStep` field: the step to start with, and to return to after a reset.
- **`react-forminate/extras.css`** holds the styles of the optional fields, for now those of `stepper`. Import it if you use one of them. `react-forminate/extras-layered.css` is the same in a cascade layer, for Tailwind CSS v4. The main stylesheet has not changed.
- Styling parts: `stepper`, `stepperList`, `stepperItem`, `stepperButton`, `stepperMarker`, `stepperLabel`, and `stepLocked` for the text beside "Next" or the submit button.
- `validateSchema` reports a stepper without steps, unknown values of its properties, an unknown `initialStep` and malformed locks. It warns about a lock that starts open by mistake, has no effect, or depends on a field in its own step.

### Changed

- The files in `dist` have no hash in their names any more, such as `dist/index4.js`. With everything above included, forms are about 0.15 KB smaller than with 1.4.0 in a Vite app. Only the documented entry points are meant to be imported.
- A form with a `multiStep` field loads about 0.7 KB more, with or without a stepper.

## [1.4.0] - 2026-12-30

Forms with several steps, and more reliable submits when values change during a slow check. Schemas need no changes, and forms without steps load about as much as with 1.3.1. The details are in the beta versions below; new since beta.4 are the fixes listed here.

### Added

- **Multi-step forms** with the field type `multiStep`, and `onStepChange` to show the current step outside the form (#7).
- `validateForm(form, fieldIds)` checks only the listed fields.

### Changed

- If values change while a submit or "Next" is still being checked, the form is checked again and goes on with the new values.
- `scrollOnErrorValidation` scrolls once, when the check is complete.

### Fixed

- **A `button` field with `buttonType: "submit"` could pass outdated values to `onClick`** (#71). If a value changed while a slow asynchronous rule was running, `onClick` got the values from before the change. It now gets the values on screen with their own `isValid`, as `onSubmit` does since 1.4.0-beta.4. It isn't called if the new values turn on `options.submit.disabled`.
- **"Back" or a reset did not cancel a submit started by a `button` field** (#76) while a slow asynchronous rule was running. The submit is now given up, whether or not a value changed: neither `onClick` nor `onSubmit` is called. If one of the two has already been called, the other one still follows, so `onClick` can call `resetForm` as before. Nothing changes for the form's own submit button: it still submits what was entered before a `resetForm`, and "Back" gives its submit up only if a value changes afterwards.
- **A `checkbox` group ignored `disabled` on a single option** (#77). The option can no longer be ticked or unticked, and the focus after a failed check skips it. If it is chosen by default, it stays chosen and is submitted, as in a `radio` group.
- **The focus did not move to a radio group whose first option is disabled** (#62) after a failed "Next", or a failed submit with `scrollOnErrorValidation`. It now goes to the first option that is enabled.
- `scrollOnErrorValidation` threw an error in jsdom, which has no `scrollIntoView`, so in an app's tests the field with the error, such as a checkbox group, did not get the focus (#72). The arrow keys in a `multiSelect` threw the same error.

## [1.4.0-beta.4] - 2026-12-30

### Fixed

- **A value that changed while a slow asynchronous rule was running could be skipped by a submit or "Next".** The form went ahead with the values from before the change, although the field already showed an error for the new one, or, if the user had never left the field, was not checked at all. If values change during the check, the form is now checked again before anything follows. So `onSubmit`, still called once per submit, gets the values on screen with their own `isValid`, and "Next" moves on only if they are valid.
  - From the third check on, an asynchronous `custom` rule is not asked again about a value it has just answered for, so a clock or countdown in the form doesn't hold up the submit. A field with a slow rule that changes itself all the time is submitted with the values of the tenth check.
  - If the new values turn on `options.submit.disabled`, nothing is submitted. If they add a further step, the submit goes on to that step. If the user went "Back" and changed something, the submit is given up.
  - `resetForm` during the check still submits what was entered before it.

### Changed

- `scrollOnErrorValidation` scrolls once the check is complete. An error left from the submit before no longer takes the focus while a slow rule is still running.

## [1.4.0-beta.3] - 2026-12-27

### Fixed

- **A submit right after a change could lose the error of a slow asynchronous rule.** If the rule took longer than the debounce (500 ms by default), the check of the changed field replaced the one of the submit. `onSubmit` got `isValid` `false`, but the error appeared only later. So a `multiStep` form did not open the step with the error, "Next" did not focus the field, and `scrollOnErrorValidation` did not scroll to it. The rule now also runs once instead of twice in this case.

## [1.4.0-beta.2] - 2026-12-27

### Added

- `onStepChange` on a `multiStep` field: called with `{ stepId, current, total }` when the first step is shown and whenever one of these changes, for example to show the progress in a page header. Forms without steps don't change in size.

## [1.4.0-beta.1] - 2026-12-27

Forms with several steps. Schemas need no changes, and forms without steps load slightly less than with 1.3.1. This is a beta: the names below can still change until 1.4.0, so please report what you miss.

### Added

- **Multi-step forms** (#7) with the new field type `multiStep`. Its `fields` are the steps, and each step is a `group` or a `container`:
  - "Next" checks the fields of the current step only. If something is wrong, the step stays and its first field with an error gets the focus. "Back" checks nothing and keeps what was entered.
  - Enter does the same as "Next". `onSubmit` is called only from the last step, which shows the form's own submit button. `options.submit.disabled` blocks only this last step.
  - A step with a `visibility` that does not hold is skipped, and the number of steps follows. Put the condition on the step, not on all of its fields, or the step is shown empty.
  - If the last check finds an error in an earlier step, that step opens. `onSubmit(values, false)` is still called.
  - `resetForm` goes back to the first step.
  - `nextText`, `backText` and `progressText` replace the texts. `progressText` can contain `{{current}}`, `{{total}}` and `{{label}}`, and an empty one hides the line. The numbers always use Western digits.
  - A form can have one `multiStep`. Fields outside of it stay visible on every step and are checked on submit.
  - The theme has the new slots `stepProgress` and `stepNav`. "Next" uses the slot `submit`, "Back" the slot `button`.
  - The code is downloaded only by forms that use it (2.2 KB gzipped).
- **`validateForm(form, fieldIds)`** checks only the fields in the list and leaves the errors of the others alone. The ids are those of input fields, not of groups. If your app has a provider that wraps `validateForm`, pass the second argument on. Without it, "Next" checks the whole form.
- `validateSchema` checks `multiStep`: missing steps, steps that are no group or container, and a second `multiStep`. It warns about submit buttons in a step and unknown placeholders in `progressText`.

If your app has registered a field type named `multiStep`, yours is used, as before.

## [1.3.1] - 2026-12-26

Three bug fixes. Schemas need no changes, and the size is about the same.

### Fixed

- **A computed prop whose `fn` throws took the whole form down**, or, written as a bare function, was used as the value itself. It now counts as not set, as one that returns a promise does, and is computed again when a value changes:
  - `defaultValue` is used if there is one. Without it, `required` stays on, `options` is an empty list, a field with a failing `visibility` is shown and one with a failing `disabled` is enabled, so that it is validated. A choice that was made before `options` failed is dropped, as when it is no longer offered.
  - While `options.submit.disabled` throws, the form can't be submitted.
  - The console names the field and the prop once, with the error. That is new where `defaultValue` already caught it.
- **`dynamicOptions` could show the options of a previous parent value.** If the parent went from A to B and back to A while the request for B was running, B's options stayed under A, or a choice that A offers was dropped. The answer for a value that is no longer current is now ignored, and its request is cancelled, on `select`, `multiSelect`, `radio` and `checkbox`. A `gridview` goes on showing that it loads until the items of the current value are there.
- **A `button` field with `buttonType: "submit"` ignored `options.submit.disabled`**: it validated the form and called its `onClick`. It is now disabled for as long as the form can't be submitted, like the form's own submit button. Buttons with `reset` or `button` are not affected.

## [1.3.0] - 2026-12-26

Conditions for more than visibility, a submit button you can control, and `dynamicOptions` that tell the user what is going on. Schemas need no changes, but read "Changed" if you use `dynamicOptions` or have your own styles for the skeletons.

### Added

- **One condition format for `visibility`, `disabled`, `required` and `options.submit.disabled`** (#38, #39). A condition is `{ dependsOn, condition, value }`, as before for `visibility`, or a combination: `{ and: [...] }`, `{ or: [...] }`, `{ not: ... }`, nested as you like. `validateSchema` checks each part. A condition of more than 1000 parts, or one that contains itself, counts as malformed.
- **`options.submit.disabled`** (#3) takes a boolean, a condition or a computed value. While it holds, Enter and `requestSubmit()` don't submit either: nothing is validated and `onSubmit` is not called.
- **`options.submit.loadingText`** (#3) replaces "Submitting...". With it, the button also shows this text and is `aria-disabled` while the promise returned by `onSubmit` is pending.
- **`dynamicOptions` on `radio` and `checkbox`** (#17), as on `select`: they load, load again when a field they depend on changes, and drop choices that are no longer offered.
- **Loading, empty and failed states for `dynamicOptions`** (#37) on `select`, `multiSelect`, `radio`, `checkbox` and `gridview`, announced to screen readers, with a "Try again" button after a failed request. Replace the texts, or turn it off with `visible: false`, in `options.dynamicOptionsStatus` for the form or `dynamicOptions.status` for a field. The theme has the new slots `optionsStatus` and `optionsRetry`, and `useFormMeta().dynamicOptionsState` tells the state per field.
- **`debounce`** (#25), in milliseconds, on a field or in `options`, for the validation while typing and for dependent requests. The default is still 500. Submitting always validates the latest values. If you set a `debounce`, a submit also waits until the options that depend on a changed value have loaded, so that it never sends a choice that is no longer offered.
- **`description` and `labelClassName` can be computed** (#18, #40), and TypeScript accepts a computed `className` and `validation` without a cast.

### Changed

- **Size:** `react-loading-skeleton` is replaced by our own CSS, which saves 0.9 KB per form. The additions above use slightly more than that, so forms load about 0.06 KB more than with 1.2.1. The status of `dynamicOptions` is a file of its own (1.2 KB gzipped), downloaded only by forms that use them. The package has no runtime dependencies any more.
- **Fields with `dynamicOptions` show a line of text below them** while they load, when nothing was returned and when the request failed. The loading text appears after 0.3 seconds. A `gridview` shows it at once, as before, but below the grid instead of in it.
- **The skeletons have no `.react-loading-skeleton` class any more**; use `.rf-skeleton`. Sizes and shapes are the same. They pulse softly, stand still under `prefers-reduced-motion`, and are hidden from screen readers.
- A condition object in `disabled` or `required` was always on, whatever it said. It now does what it says. If it is malformed, `required` stays on, and `disabled` is off, because a disabled field is not validated.
- `dynamicOptions` on `radio` and `checkbox` had no effect. They now send their request.
- `validateSchema` has new errors and warnings for the options above, and for unknown names in `options.submit`.
- TypeScript: the type of `visibility` is a union, so check for `"dependsOn" in visibility` before you read it. `FormFieldType` can hold computed props, so it is no longer assignable to `BaseField`.

## [1.2.1] - 2026-12-26

Schemas need no new syntax. Read "Changed" if you use the `url` or `password` rule, `storageFormat: "remoteUrl"`, or your own styles for the file preview.

### Changed

- **The code of the `url` and `password` rules is downloaded when such a rule first runs** (about 0.9 KB and 0.5 KB gzipped), as for the `file` rule. If the download fails, the field is invalid, never silently valid, and the next validation tries again. In your tests, wait for the first error of these rules, e.g. with `findByText`. `validationEngine.strategyFor(...)` gives a strategy whose `validate` returns a promise for them; `validationEngine.validate` always did.
- **Size:** moving these rules out saves 1.1 KB in every form, and the fixes below use nearly all of it, so forms load about 0.06 KB less than with 1.2.0.
- **A second submit is ignored while the first is being validated, or while the promise returned by `onSubmit` is pending** (#3), whether by click, Enter or `requestSubmit()`. The form accepts the next one when the promise settles, also when it rejects, or after `resetForm`. A promise that never settles blocks further submits, so give your requests a timeout. An `onSubmit` that returns no promise works as before.
- **`storageFormat: "remoteUrl"` stores the chosen `File`**, with a warning in the console. It stored an invented `https://example.com/...` address, although nothing was uploaded. The type `ProcessedFileValue<"remoteUrl">` is now `File`.
- **The preview of a `file` field has default styles** (#42): a thumbnail of at most 6rem, and a styled remove button. `unstyled` and `disableDefaultStyling` turn them off, and your own classes win.
- **The remove button of a file is announced with the file's name**, e.g. "Remove cv.pdf". If your tests look for a button named exactly "Remove", change them.
- `validateSchema` has new warnings (no new errors): styles that are no object, and the options listed under "Deprecated". If you reject a schema for any issue, not only for `severity: "error"`, such schemas are now rejected.

### Deprecated

These options never had an effect. They still don't, but editors now strike them through and `validateSchema` warns about them:

- `uploadUrl`, `uploadMethod`, `uploadHeaders`, `presignedUrlFn`, `renameFile` and `storeLocally` of a `file` field. Upload the file in `onSubmit` or `onUpload`.
- `isAsync` of a computed prop.
- `metadataPath` of `pagination`. Use `maxPage`.

### Fixed

- A `style`, `labelStyles` or other style written as text crashed the whole form. It is now ignored. For a field's own styles the console names the field; `validateSchema` reports every such style.
- A computed prop whose `fn` returns a promise could crash the whole form (#43). The promise is now ignored, with a warning that names the field and the prop. `defaultValue` is used if there is one. Without it, the prop counts as not set, except that `required` stays on and `options` is an empty list. A `disabled` that returns a promise no longer disables the field.
- `checkbox` and `radio` groups validated each time the focus moved from one option to another, so an error could show while the user was still choosing (#35). They now validate when the user leaves the group, also where a click gives an option no focus.
- Skeletons (#34):
  - a field's own `skeleton` and `showSkeletonLoading` win over `options.skeleton`;
  - fields in groups and containers follow `options.skeleton`, including `visible: false`;
  - `gridview` shows a skeleton in the shape of a grid.
- The type `FormEventHandler` lacked its sixth argument, `errors`, which handlers already received (#41). It is optional, because `onCustomFocus` and `onCustomBlur` don't get it.

## [1.2.0] - 2026-12-23

Safer handling of schemas that your own code did not write, e.g. from a server or a language model. Schemas need no changes, but read "Changed" if you use an unusual `as` tag, extra attributes on layout fields or radio options, or send a password to an options endpoint.

### Added

- **`validateSchema(schema, { customTypes })`** lists what is wrong with a schema: missing or duplicate ids, unknown field and validation types, misspelled properties, invalid patterns, references to missing fields and more. It works without a DOM and adds nothing to your bundle unless you import it.
- **`allowedOrigins`** on `DynamicForm` and `FormProvider` limits where `dynamicOptions` can send requests: to the page's own origin and the ones you list. It is a prop only; a schema can't set it.

### Changed

- **`as` accepts a fixed list of tags** on `container`, `group`, `content` and `spacer`: `div`, `span`, `p`, `section`, `article`, `main`, `header`, `footer`, `aside`, `nav`, `fieldset`, `h1` to `h6`, `ul`, `ol`, `li`, `blockquote`, `pre`, `code`, `small`, `strong`, `em`, `label`, `figure`, `figcaption`, and `hr` on an empty `content` or `spacer`. Any other tag renders as a `div`, with a warning. For another element, such as a link, pass a React component. Components work as before.
- **`dynamicOptions` never puts the value of a `password` field into a request**, neither in the `endpoint` nor in `params`. An entry of `params` has to be the id of a field, as text.
- **The HTML tags of `container` and `group`, and the cells of `itemsParentAttributes`, take only known attributes**: common HTML ones, `data-*`, `aria-*` and handlers that are functions. Others, such as `itemScope`, are dropped. A component in `as` still gets every prop.
- **An option of a `radio` field adds only `id`, `title`, `style`, `disabled`, `tabIndex`, `data-*` and `aria-*`** to its radio button. Other keys were passed on too, which the types never allowed.
- **`options.theme.components` of a schema accepts only React components.** Use `FormThemeProvider` for the name of a custom element.
- `dangerouslySetInnerHTML` in a schema is ignored. `spacer` used to render it; every other field crashed.
- `formAction`, `formMethod`, `formTarget`, `formEncType` and `formNoValidate` on a field are ignored.
- An unknown field type logs a warning.

### Fixed

Security:

- `container`, `group`, `content` and `spacer` rendered any element a schema named, with its attributes: an `iframe` with `srcDoc` ran its script in your page.
- With React 18, `is` together with a handler written as text, such as `onclick`, ran that text as a script.
- `options.theme.components` could turn a control into any element, and an option's extra keys reached it: a script could run, or another form of your page be sent to any address.
- A `button` with `form` and `formAction` could send another form of your page to any address.

Malformed schemas:

- `fields` that is missing or no list, and `options` that is no list, crashed the whole form. So did an empty option, an object as label, content or message, `fn` that is no function, and a theme with a wrong `mergeClassNames` or component.
- An invalid regular expression in a rule threw on submit, and `onSubmit` was never called. The field is now invalid, and the error is logged.

## [1.1.1] - 2026-12-23

A hotfix for the bugs of 1.1.0. Schemas need no new syntax, but some fixes change what a form stores or sends: read "Changed" before you upgrade.

### Changed

- **`radio` and `checkbox` store an option's value as you wrote it.** `{ value: 1 }` gives `1`; it used to give `"1"`. `select` still stores text. If your own code or a computed prop compares such a value with `"1"`, compare it with `1`; `visibility` objects match both.
- **A cleared `number` field stores `""`** instead of `0`, so `required` notices it.
- **A `file` field with `multiple` always stores a list**, also for one file.
- **`onCustomUpload` no longer changes what a `file` field stores.** With it, one chosen file was stored as a list; now it is the file itself, unless `multiple` is set.
- **A `file` field with one file shows a preview.** Turn it off with `preview: false`, which now works.
- **`contains` on a list needs a whole item.** `java` no longer matches a list with `javascript`. On text it still finds a part.
- **Conditions compare numbers in text as numbers**: `"9"` is less than `18`, and `"1"` equals `1`.
- **Values in an `endpoint` are URL-encoded**, except a `{{placeholder}}` at the very start, which can hold a whole URL. Remove your own `encodeURIComponent` if you added one.
- **`baseUrl` is put before relative endpoints**, as documented. If your schema has a `baseUrl` that was ignored until now, its relative requests go to that address from this version on.
- **`pagination.startPage` is respected**, so `startPage: 0` begins with page 0.
- **The `formId` prop of `DynamicForm` works** and wins over the `formId` of the schema.
- **Disabled groups and containers disable the fields inside them**, whatever `as` is.

### Fixed

Options from an API:

- A response that is not a list crashed the whole form. It is now logged as an error and the field stays empty.
- The body of a 4xx or 5xx response was taken for options.
- When the request failed after a dependency changed, the old options and the old choice stayed in the form.
- `resetForm` didn't reload the options that depend on a restored value.

Fields:

- `number`: typing `-` turned into `0`.
- `radio` and `checkbox` with numeric values never looked checked. `select` and `radio` didn't show a default of `0`.
- `checkbox`: a single checkbox didn't call `onCustomChange`, and showed its description twice with `options: undefined`.
- `multiSelect`:
  - `disabled`, `validateOnChange` and `debounceSearch` did nothing;
  - `onCustomChange`, `onCustomFocus`, `onCustomBlur`, `onCustomAddItems` and `onCustomRemoveItems` didn't fire, and it never validated on blur;
  - `resetForm` left its tags;
  - a space couldn't be typed in the search, and `onCustomSearch` got the field's id instead of the search text.
- `file`: `onUpload`, `onRemove` and `onError` didn't fire, a removed file couldn't be chosen again, and removing one preview broke the others.
- `gridview`: `dependsOn`, `disabled` and events did nothing, it stayed empty with `fetchOnInit: false`, and it couldn't show a list of strings.
- `button`: `iconPosition`, `iconSize`, `iconColor`, `iconBackgroundColor` and `events` were ignored, and a computed `text` crashed the form.
- `content` ignored `className` and `styles`, and `styles` didn't reach the controls of other fields.
- `group` and `container` passed schema props to the DOM, with React warnings.

Validation:

- An error stayed on screen after the value was corrected, unless the field had been left before.
- `{ equalTo: "{{field}}" }` without `type` always failed.
- `pattern`, `minLength` and `maxLength` always failed on a `number` field.
- A rule's `message` was ignored for a value of the wrong type.
- `minDate` and `maxDate` such as `06/06/2025` could be a day off, depending on the time zone.
- `specialCharsPattern` with the `g` flag failed every second time.
- Rules ran on an optional `file` field that was emptied.

Everything else:

- `_defaultValue` was ignored for a field added to the schema later.
- The `defaultValue` of a computed prop was ignored when its function threw an error.
- `getFieldSchema` and `useFormFieldSchema` returned computed props unresolved.
- `aria-label`, `ariaRequired`, `ariaInvalid`, `ariaLive`, `ariaLabelledby` and `ariaHidden` were ignored or overwritten.
- Skeletons ignored `gridColumn` and `gridRow`.
- TypeScript rejected a computed `placeholder`, and conditions with a boolean or a list.

## [1.1.0] - 2026-12-22

The first stable 1.1 release. JSON schemas written for 1.1.0-beta.16 keep working.

### Added

- **Themes.** Style every part of a form from one place, with `options.theme` for one form or `FormThemeProvider` for the whole app. A theme can hold:
  - `classNames`: classes per part, such as `label`, `input`, `inputError` and `submit`.
  - `fields`: classes for one field type, in place of the general ones.
  - `unstyled`: leave out every default class. `disableDefaultStyling` still affects only the controls.
  - `mergeClassNames`: a function that joins classes, such as `twMerge`.
  - `components`: components in place of the native `input`, `textarea`, `select`, `checkbox`, `radio` and `button`.
- **`classNames` on a field** adds classes to its parts. The existing `className`, `labelClassName` and similar props still work.
- **Design tokens.** The default styles read CSS variables such as `--rf-primary`, `--rf-border` and `--rf-radius`. The look is the same until you set one.
- **`react-forminate/layered.css`**: the default styles inside `@layer react-forminate`, so Tailwind CSS v4 utilities can override them.
- **`react-forminate/styles.css`**, a shorter path to the default styles. `react-forminate/dist/react-forminate.css` still works.
- **`useClassNames` and `useFormTheme`**, so custom fields can follow the theme.
- **`data-field` and `data-invalid`** on every field's container, for CSS and Tailwind selectors.
- **Booleans from a single checkbox**, with `singlePositiveAnswerValue: true` and `singleNegativeAnswerValue: false`. The default is still `"true"` and `""`.
- **Types for computed `options`** (`{ fn, dependsOn }` or a function). If you added `@ts-expect-error` for this, remove it.
- **Server rendering and Next.js.** The package renders on a server and carries `"use client"`, so a server component can import it.
- **Playground**: seven pages that show one schema with design tokens, Tailwind CSS, CSS Modules, Bootstrap, shadcn/ui and Material UI.

### Changed

- **Radio options** have their own ids, `<fieldId>-item-<value>`, and share a `name`. The id `<fieldId>` is now on the group. Update tests or scripts that looked for a radio input by the field's id.
- **Option groups** are named by the field's label, and each option by its own text. Screen readers used to announce the group's label for every option.
- **`aria-describedby`** points to the ids of the help and error texts. It used to contain the help text itself.
- **A select whose value is not among its options** shows the placeholder. The browser used to show the first option, which was not what the form held.
- **`fetchOnInit` options load in parallel** instead of one field after another.
- **A single checkbox** shows its `description` once, next to the box. It used to repeat below it.
- **The grid view** shows its label once, and its container has the field's id.
- **Attributes** are taken from a fixed list, so the server and the browser render the same ones. Props such as `ariaLabel` no longer end up in the HTML.
- **The `.sr-only` class** is no longer in the library's stylesheet. If your app relied on it, define it yourself; Tailwind CSS has its own.
- **The CommonJS file** is now `dist/index.cjs`.

### Fixed

- `dynamicOptions.dependsOn` written as one id (`dependsOn: "country"`) refetches again when that field changes; only the array form did.
- **Stale selections with computed options.** After the country changed, the previous city stayed in the values: the form showed one city and submitted another. It is now cleared in the same update, for `select`, `multiSelect`, `radio` and `checkbox`.
- **Handlers shared between forms.** Two forms with the same field called the first form's event handlers and custom validators.
- **Hidden and disabled groups.** A required field inside a hidden `group` or `container` blocked the submit without showing an error.
- **Inline schemas** kept the event handlers, computed functions and validators of the first render.
- **Async validation.** A slow, older result could replace a newer one.
- **`resetForm`** did not cancel validation that was still pending.
- **Computed props without `dependsOn`.** The library now records the values they read. `values["x"]`, destructuring, `placeholder` and `className` work too. A `dependsOn` you declare is still used as it is.
- **`fetchOnInit` options** stayed empty when a form was closed and opened again within 30 seconds, and typing in another field restarted a request that was still loading.
- **Replaced requests** are no longer retried and logged as failures.
- **A required checkbox** with a `singleNegativeAnswerValue` passed validation after it was ticked and unticked.
- **Fields disabled by a function** were still validated.
- **`validateAs: "ipPort"`** accepted an address without a port.
- **`scrollOnErrorValidation`** did nothing for checkbox groups.
- **MultiSelect** tags can be removed with the keyboard, and searching options with numeric labels no longer crashes.
- **`require("react-forminate")`** failed in Node.

### Performance

- Fields are processed once per schema object instead of being serialised on every render, and the processed results are freed with the schema.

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
