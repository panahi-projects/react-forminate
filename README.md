<div align="center">
        <a href="#" title="React-Forminate">
            <img src="./brand/logo-icon.svg" width="180" alt="React-Forminate logo" />
        </a>
</div>

<h1 align="center">React Forminate</h1>
<p align="center"><strong>Schema-driven forms for React.</strong><br />Describe a form once as data. Get rendering, validation, conditional logic and your own styling.</p>

<div align="center">

[![npm version](https://img.shields.io/npm/v/react-forminate?color=0B8FA6)](https://www.npmjs.com/package/react-forminate)
[![npm downloads](https://img.shields.io/npm/dm/react-forminate?color=0B8FA6)](https://www.npmjs.com/package/react-forminate)
[![gzip size](https://img.shields.io/badge/gzip-~21%20kB-34D07A)](./benchmark)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-%E2%89%A5%2018-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

[Documentation](https://react-forminate.netlify.app/) · [Quick start](#basic-usage-) · [Styling](#styling-) · [Changelog](./CHANGELOG.md)

</div>

<br />

React Forminate turns a JSON-like schema into a working form. Fields, validation rules, visibility conditions, API-driven options and layout all live in one typed object, so a form can be reviewed, reused, or even sent by your server. It fits simple contact forms as well as long, dynamic ones with nested groups and dependent fields.

## Features ✨

**Building forms**

- **Schema-driven**: one typed object describes the whole form
- **Rich field set**: inputs, textarea, date, select, multi-select, radio, checkbox, file, button, content and grid view
- **Nested structure**: groups and containers at any depth
- **Multi-step forms**: steps from the same schema, each checked before the next one opens
- **Layouts**: grid, flex or block, with column and row placement per field

**Logic and data**

- **Conditional fields**: show, hide, disable or require fields based on other values
- **Computed properties**: labels, options, placeholders and more can be functions of the form values
- **Dependent options**: a selection that is no longer offered is cleared automatically
- **API-driven options**: endpoints with parameters, response transforms, caching and pagination
- **Requests on events**: a click or change sends a request, and the answer decides what comes next, all written as data

**Validation**

- **Built-in rules**: required, email, URL, password strength, pattern, length, number, date, item count and field matching, with limits taken from other fields and conditions for each rule
- **Custom rules**: synchronous or asynchronous, per field or registered globally
- **Schema check**: `validateSchema` finds mistakes before you render
- **Schemas from a database**: `stringifySchema` stores a schema with its functions as JSON, and `parseSchema` uses it without running code
- **Your timing**: validate on blur or while typing, and scroll to the first error

**Developer experience**

- **TypeScript first**: types for schemas, fields, themes and hooks
- **Your design system**: Tailwind CSS, CSS Modules, Bootstrap, shadcn/ui, Material UI or plain CSS variables
- **Extensible**: register your own field types and validators
- **Hooks**: read and control one or several forms from anywhere in your app
- **Fast and small**: typing re-renders only the fields it affects
- **Server rendering**: works with Next.js, as an ES module or with `require()`
- **Accessible markup**: labelled controls and ARIA attributes out of the box

## Installation 📦

```bash
npm install react-forminate
# or
yarn add react-forminate
```

Import the default styles once, e.g. in your app entry:

```tsx
import "react-forminate/styles.css";
```

The optional field [`stepper`](#showing-the-steps) has its styles in a second file, which you import only if you use it:

```tsx
import "react-forminate/extras.css";
```

Bringing your own design? Skip these imports and see [Styling](#styling-).

React 18 or later is required. The package works with Vite, Next.js (App Router and Pages Router) and server rendering, as an ES module or with `require()`.

## Basic Usage 🚀

```tsx
import { DynamicForm, type FormDataCollectionType } from "react-forminate";
import "react-forminate/styles.css";

const formSchema: FormDataCollectionType = {
  formId: "userForm",
  fields: [
    {
      fieldId: "name",
      type: "text",
      label: "Full Name",
      required: true,
    },
    {
      fieldId: "email",
      type: "email",
      label: "Email",
      required: true,
      validation: [{ type: "email" }],
    },
    {
      fieldId: "subscribe",
      type: "checkbox",
      label: "Subscribe to newsletter",
      visibility: ({ values }) => Boolean(values.email),
    },
  ],
};

export default () => (
  <DynamicForm
    formData={formSchema}
    onSubmit={(values, isValid) => {
      if (isValid) console.log(values);
    }}
  />
);
```

## Styling 🎨

One schema, any look. Pick the level of control you need; they can be combined.

### 1. Change the default look

The default styles read CSS variables. Set them on any element around the form:

```css
:root {
  --rf-primary: #7c3aed;
  --rf-primary-hover: #6d28d9;
  --rf-radius: 10px;
}
```

Colours: `--rf-primary`, `--rf-primary-hover`, `--rf-on-primary`, `--rf-text`, `--rf-text-muted`, `--rf-background`, `--rf-background-muted`, `--rf-border`, `--rf-border-strong`, `--rf-selected`, `--rf-tag`, `--rf-ring`, `--rf-error`, `--rf-error-ring`.
Others: `--rf-radius`, `--rf-font`, `--rf-font-size`, `--rf-height`, `--rf-padding`, `--rf-select-arrow`.

### 2. Tailwind CSS, Bootstrap, CSS Modules

Give each part of the form its classes. `unstyled` leaves out all default ones, so you don't need the stylesheet:

```tsx
import { FormThemeProvider } from "react-forminate";
import { twMerge } from "tailwind-merge";

<FormThemeProvider
  theme={{
    unstyled: true,
    mergeClassNames: twMerge, // optional
    classNames: {
      fields: "grid gap-4 sm:grid-cols-2",
      container: "flex flex-col gap-1",
      label: "text-sm font-medium",
      input: "rounded-md border px-3 py-2",
      inputError: "border-red-500",
      error: "min-h-4 text-xs text-red-600",
      errorPlaceholder: "min-h-4", // keeps the form from moving
      submit: "rounded-md bg-indigo-600 px-4 py-2 text-white",
    },
    // for one field type, in place of the classes above
    fields: { textarea: { container: "flex flex-col gap-1 sm:col-span-2" } },
  }}
>
  <App />
</FormThemeProvider>;
```

To style a single form, put the same object in `options.theme`. A field adds its own classes with `className`, `labelClassName` or `classNames`.

Want the default styles **and** Tailwind CSS v4 utilities? Load them in a layer:

```css
@layer theme, base, react-forminate, components, utilities;
@import "tailwindcss";
@import "react-forminate/layered.css";
/* Only for the optional fields */
@import "react-forminate/extras-layered.css";
```

### 3. shadcn/ui, Material UI and other component libraries

Render your components in place of the native controls. They get the props of the control they replace:

```tsx
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

<FormThemeProvider theme={{ components: { input: Input, button: Button } }}>
```

For a component with a different structure, such as a Radix select, use `registerField`.

Run `npm run playground` to see one schema styled in all these ways. The code is in [`playground/src/styling`](./playground/src/styling).

## Advanced Features 🛠

### Computed Options

Options can depend on other fields. When the country changes, a city that is no longer offered is cleared.

```tsx
{
  fieldId: "city",
  type: "select",
  label: "City",
  options: ({ values }) => citiesByCountry[String(values.country)] ?? [],
}
```

### Conditional Fields

```tsx
{
  fieldId: "company",
  type: "text",
  label: "Company Name",
  visibility: {
    dependsOn: "employmentStatus",
    condition: "equals",
    value: "employed"
  }
}
```

`disabled`, `required` and `options.submit.disabled` take conditions too, and conditions can be combined with `and`, `or` and `not`:

```tsx
{
  fieldId: "vatId",
  type: "text",
  label: "VAT ID",
  required: {
    and: [
      { dependsOn: "customerType", condition: "equals", value: "business" },
      { not: { dependsOn: "country", condition: "in", value: ["US", "CA"] } },
    ],
  },
}
```

### Multi-Step Forms

New in 1.4.0. The `fields` of a `multiStep` field are the steps, each a `group` or `container`:

```tsx
{
  formId: "signup",
  options: { submit: { text: "Create account" } },
  fields: [
    {
      fieldId: "wizard",
      type: "multiStep",
      // Optional. These are the defaults; {{label}} is the label of the step.
      nextText: "Next",
      backText: "Back",
      progressText: "Step {{current}} of {{total}}",
      fields: [
        {
          fieldId: "account",
          type: "group",
          label: "Account",
          fields: [
            { fieldId: "email", type: "email", label: "Email", required: true },
            { fieldId: "kind", type: "select", label: "Type", options: ["person", "company"] },
          ],
        },
        {
          // Skipped unless the condition holds
          fieldId: "company",
          type: "group",
          label: "Company",
          visibility: { dependsOn: "kind", condition: "equals", value: "company" },
          fields: [{ fieldId: "vat", type: "text", label: "VAT", required: true }],
        },
        {
          fieldId: "confirm",
          type: "group",
          label: "Confirm",
          fields: [{ fieldId: "terms", type: "checkbox", label: "I agree", required: true }],
        },
      ],
    },
  ],
}
```

"Next" checks the current step only. The last step shows the form's own submit button, and `onSubmit` receives the values of all steps.

To show the step elsewhere, such as in a page header, add `onStepChange` to the `multiStep` field. It is called with `{ stepId, current, total }` when the first step is shown and whenever one of these changes. It can't change the step, and `progressText: ""` hides the built-in line. A function can't be part of JSON, so attach it in your code.

```tsx
{ fieldId: "wizard", type: "multiStep", onStepChange: setProgress, fields: steps }
```

For steps of your own, `validateForm(form, ["email", "kind"])` checks only the listed fields.

#### Showing the Steps

New in 1.5.0. A `stepper` field shows the steps of the `multiStep` field and opens them on a click. Put it before, after or beside the steps:

```tsx
{ fieldId: "nav", type: "stepper", variant: "numbers", orientation: "horizontal", allow: "visited" },
{ fieldId: "wizard", type: "multiStep", fields: steps }
```

| Property | Values | Default |
| --- | --- | --- |
| `variant` | `"numbers"`, `"dots"`, `"bar"`, `"tabs"` | `"numbers"` |
| `orientation` | `"horizontal"`, `"vertical"`; `bar` is always horizontal | `"horizontal"` |
| `allow` | `"none"`: nothing can be clicked; `"visited"`: earlier steps and those already seen; `"any"`: later ones too | `"visited"` |
| `for` | The `fieldId` of the `multiStep` field | The only one |
| `ariaLabel` | The name for screen readers | The `label`, else `"Steps"` |
| `doneText`, `errorText`, `lockedText` | What a screen reader adds to a step | `"completed"`, `"has errors"`, `"locked"` |

Going back opens the step at once. Going forward checks the current step and those on the way, and opens the first one with an error.

In a narrow place, only the current step shows its label. `tabs` scroll sideways instead. For many steps or long labels, `tabs` or a vertical stepper fits best.

The look is in `react-forminate/extras.css`; without it the stepper is a plain list that works, but the current, locked and failed steps look like all the others: only a screen reader tells them apart. Change it with the variables `--form-stepper-color`, `--form-stepper-on-color`, `--form-stepper-error`, `--form-stepper-line` and `--form-stepper-size`, or give the parts `stepper`, `stepperList`, `stepperItem`, `stepperButton`, `stepperMarker` and `stepperLabel` classes of your own. Each item has `data-state` (`upcoming`, `visited`, `done` or `error`), `data-current` and `data-locked`, so `data-[state=done]:text-green-600` works in Tailwind CSS.

For a vertical stepper beside the steps, and above them on a phone, use a container that wraps:

```tsx
{
  fieldId: "row",
  type: "container",
  as: "div",
  styles: { display: "flex", flexWrap: "wrap", gap: "1rem 2rem" },
  itemsParentAttributes: {
    nav: { style: { flex: "1 1 10rem" } },
    wizard: { style: { flex: "3 1 16rem" } },
  },
  fields: [
    { fieldId: "nav", type: "stepper", orientation: "vertical" },
    { fieldId: "wizard", type: "multiStep", fields: steps },
  ],
}
```

#### Locked Steps and the First Step

New in 1.5.0. While the condition of `stepLocked` holds, the step stops the user: neither "Next" nor a click in a stepper gets to it or past it, and the form can't be submitted. `lockedText` says why:

```tsx
{
  fieldId: "wizard",
  type: "multiStep",
  initialStep: "company", // start here, and return here after a reset
  lockedText: "Payment opens after the approval.",
  fields: [
    // ...
    {
      fieldId: "payment",
      type: "group",
      label: "Payment",
      stepLocked: { not: { dependsOn: "approved", condition: "equals", value: "yes" } },
      fields: [],
    },
  ],
}
```

- `stepLocked` takes `true`, a condition or a computed value. What can't be evaluated counts as locked. Write the condition with `not` and `equals`, as above: `not_equals` does not hold for a value that was never entered, so the step would start open.
- To skip a step instead, use `visibility`. A locked step is still counted, and it stops the user even if the steps after it are open.
- If the step on screen gets locked, the user stays on it and can still change it or go back. "Next" and the submit button only check the step until the lock opens.
- A `button` field with `buttonType: "submit"` acts as "Next" too, and its `onClick` is not called while a lock is ahead.
- Don't let a lock depend on a field in the step itself. After "Back" the step can't be opened to correct the value. `validateSchema` warns about it if the schema shows it.
- Once a later step was shown, the lock no longer stops the user: "Back" and "Next" pass over the locked step.
- So don't lock the last step when it is finished. No step comes after it, so the form could not be submitted.
- If the final check finds an error in a locked step, that step opens.
- **A lock is no protection.** The user can change anything in the browser, so your server has to check it too.

### File Uploads

```tsx
{
  fieldId: "avatar",
  type: "file",
  accept: "image/*",
  storageFormat: "base64",
  events: {
    onCustomUpload: (files) => uploadToServer(files)
  }
}
```

### Images

A `content` field shows an image, e.g. beside the title of a form:

```json
{
  "fieldId": "plane",
  "type": "content",
  "src": "https://cdn.example.com/plane.svg",
  "alt": "",
  "width": 96,
  "height": 96,
  "gridColumn": 3,
  "styles": { "marginInlineStart": "auto" }
}
```

- **`src`** is an address with `http` or `https`, a relative one, or the image itself as `data:image/…`. It is used as it is written: no `{{placeholder}}` is filled in, and it can't be computed, so no value of the form can leave through it.
- **`alt`** says what the image shows, for people who can't see it. Use `""` if it only decorates. `validateSchema` warns if it is missing.
- **`width`** and **`height`** are pixels or percentages. To let a large image shrink on a phone, add `"styles": { "maxWidth": "100%", "height": "auto" }`.
- **Position**: `className` and `styles` apply to the image, which keeps its own size until one of them sets another. `marginInlineStart: "auto"` moves it to the end of its place, also in right-to-left forms; `gridColumn` puts it beside other fields.
- **With `content`** or `as`, both stand in one element, the image first, and `className` and `styles` apply to that element.
- **Sites**: with `allowedOrigins`, `allowedEndpoints` or `onRequest`, only images from the sites that `dynamicOptions` may use are shown, and `data:` ones. Without these props, any site works.

An image from the author's computer can be stored in the schema as text:

```ts
const reader = new FileReader();
reader.onload = () => setField({ ...field, src: reader.result as string });
reader.readAsDataURL(file); // of an <input type="file">
```

`stringifySchema` refuses a `blob:` address, which is gone once the page is closed. A strict Content Security Policy has to allow `img-src data:` for such images.

### Icons

`multiSelect` and `file` fields take own icons:

```tsx
{ fieldId: "tags", type: "multiSelect", options: ["One", "Two"],
  icons: { chevron: <ChevronDown />, remove: <Cross />, check: <Check /> } }
{ fieldId: "document", type: "file", label: "Upload", icons: { upload: UploadIcon, remove: "✕" } }
```

| Field type  | Icon      | Stands in place of                     |
| ----------- | --------- | -------------------------------------- |
| multiSelect | `chevron` | ▼, turned around while the list is open |
|             | `remove`  | × of a chosen option                   |
|             | `check`   | ✓ of a chosen option in the list       |
| file        | `upload`  | nothing: it is added before the input  |
|             | `remove`  | the text "Remove"                      |

An icon is a React element, a component or text. In a [stored schema](#storing-a-schema-with-its-functions) it is a name, and your app hands in the icon, so JSON can hold neither SVG nor HTML:

```tsx
// { "icons": { "upload": { "$host": "upload" } } }
const schema = parseSchema(json, { host: { upload: UploadIcon } });
```

Size, color and place come from CSS, through the styling parts `chevron`, `tagRemove`, `uploadIcon` and `fileRemove`, e.g. `classNames: { uploadIcon: "text-blue-600" }`. The names for screen readers stay, such as "Remove report.pdf". Without `parseSchema`, or with an unknown name, the built-in icon is shown. A `button` field has one `icon` of its own.

### API-Driven Options

For `select`, `multiSelect`, `radio`, `checkbox` and `gridview`. The user sees when options are loading, when there are none, and can try again after a failed request. Set the texts in `options.dynamicOptionsStatus`.

```tsx
{
  fieldId: "products",
  type: "select",
  dynamicOptions: {
    endpoint: "/api/products",
    fetchOnInit: true,
    transformResponse: (res) =>
      res.map(product => ({ label: product.name, value: product.id }))
  }
}
```

### Requests on Field Events

What happens on an event of a field can be a function, or data that describes it. Data also works in a schema from a server:

```tsx
{
  fieldId: "find",
  type: "button",
  text: "Find the customer",
  events: {
    onCustomClick: {
      request: {
        endpoint: "/api/customers/{{customerId}}",
        loadingText: "Looking…",
      },
      onSuccess: {
        set: { name: "{{$response.name}}" },
        setOptions: { address: "{{$response.addresses}}" },
      },
      onError: {
        if: { dependsOn: "$status", condition: "equals", value: 404 },
        then: { message: "There is no such customer.", tone: "error" },
        else: { message: "Please try again later.", tone: "error" },
      },
    },
  },
}

<DynamicForm
  formData={schema}
  allowedOrigins={[]} // No other site than your own, for any request
  allowedEndpoints={["/api/customers/"]}
  onRequest={() => ({ headers: { Authorization: `Bearer ${token}` } })}
/>
```

**`allowedEndpoints` is required.** Without it, no event sends anything, and the console says what to add. An entry that ends in `/` allows everything below it, any other entry only that address. So `https://api.example.com/` allows a whole site, and `https://api.example.com` only its first page. Entries without a site mean the page's own.

The addresses count for events only. `dynamicOptions` can reach every site as long as you set none of these props. With `allowedEndpoints` or `onRequest`, they reach only your own site and the sites in `allowedEndpoints`, at any path. `allowedOrigins` replaces that list of sites.

`allowedOrigins` limits events as well: if it is set, a request to another site needs its site there and its address in `allowedEndpoints`. With `allowedOrigins={[]}`, events reach only your own site, whatever `allowedEndpoints` lists.

An event takes one object or a list, which is done in order. An object can hold these actions, and does them in this order:

| Action | What it does |
| --- | --- |
| `set` | Sets values by field id, and checks them as a change by the user would. It doesn't call the `onCustomChange` of that field, and doesn't look whether a `select` or `radio` offers the value: your server has to |
| `setOptions` | Sets the options of a `select`, `multiSelect`, `radio` or `checkbox` field without `dynamicOptions`: a list of texts or `{ value, label, disabled }`. A reset brings the old ones back |
| `message` | Shows a text below the field until its value changes, and screen readers announce it. `tone` is `info`, `success` or `error`. It never stops a submit |
| `run` | Calls `({ fieldId, value, values, response, status, signal }) => actions`, and does what it returns. It can be `async`, and a [stored function](#storing-a-schema-with-its-functions) |
| `if` | A [condition](#conditional-fields), then `then` or `else` |
| `request` | Sends a request, then `onSuccess` or `onError` |

A `request` has an `endpoint` and optionally `method`, `query`, `body` (sent as JSON), `headers`, `delay`, `timeout` (30 seconds at most) and `loadingText`.

- **Placeholders**: `"{{fieldId}}"` is the value of a field, `"{{$response.a.b}}"` a part of the answer, `"{{$status}}"` its status. A value that is only a placeholder keeps its type: `"{{age}}"` sends `42`, not `"42"`. It is the value that `onSubmit` gets: a single checkbox sends the text `"true"` or `""`, and an empty number field `""`. In `if`, write the names without braces.
- **`onSuccess`** follows a status from 200 to 299 with JSON, or with an empty answer, such as 204. `$response` is then empty.
- **`onError`** follows a network error, a status other than 200 to 299, a timeout, a redirect, a refused address and an answer that is no JSON. Without it, the field shows "The request failed. Please try again."
- **While typing**: `delay` waits, and each new event starts over. A newer event, a reset, a removed form or a change of a value that was sent cancels the request. The same event again, with nothing changed, is ignored while the first one is at work.
- **`onRequest(url, init)`** is called before every request of the schema, also those of `dynamicOptions`. What it returns is added to `init`; `false` refuses the request. `url` is always a full address, with the site. If you allow several sites, look at it before you add a token, e.g. `new URL(url).origin === location.origin`.
- **Headers**: a schema can set only `Accept`, `Accept-Language` and `Content-Type` (JSON). Add others in `onRequest`, which wins over the schema.
- **Cookies** go only to the page's own site. `onRequest` can return other `credentials`.
- **Limits**: an event sends at most 10 requests, and starts its actions at most 20 times without any input by the user, so an endless chain ends. A text put together from placeholders has at most 100,000 characters, and a list of options 5,000 items. The values that `dynamicOptions` fill into one request have at most 100,000 characters together; above that, nothing is sent and the options count as failed.
- **`dynamicOptions` follow**: when `set` changes a value that the `dynamicOptions` of a field depend on, they load again, with the new value in their request. `onRequest` and `allowedEndpoints` turn off redirects for them.

A `multiSelect` calls `onCustomChangeItems` and `onCustomSearch` when it appears too, so a request there is sent without the user.

### Custom Validation

```tsx
{
  fieldId: "username",
  type: "text",
  validation: [
    {
      custom: async (value) => {
        const available = await checkUsernameAvailability(value);
        return available;
      },
      message: "Username already taken"
    }
  ]
}
```

With `dependsOn`, the function gets the values of the listed fields as its second argument: `{ custom: (value, { total }) => value <= total, dependsOn: ["total"] }`.

### Rules That Use Other Fields

```json
[
  { "minDate": "{{startDate}}", "message": "Must not be before the start date" },
  { "minLength": 5, "when": { "dependsOn": "country", "condition": "equals", "value": "DE" } },
  { "notEqualTo": "{{oldPassword}}", "message": "Choose a new password" }
]
```

- **One rule object checks one kind.** For a password that also differs from another field, write two: `[{ "password": true }, { "notEqualTo": "{{oldPassword}}" }]`. `validateSchema` reports a rule with more than one kind and says which one is checked.
- **`"{{fieldId}}"` as a limit** works in `minLength`, `maxLength`, `min`, `max`, `multipleOf`, `minDate`, `maxDate`, `minItems` and `maxItems`. While the other field is empty, there is no limit. The placeholder has to be the whole text. The value of a hidden field still counts; if it shouldn't, add a `when` with the condition that shows the field.
- **`when`** takes a condition, as `visibility` does, also with `and`, `or` and `not`. The rule applies only while the condition holds, and also if the condition is malformed. As everywhere, no condition holds for a field that has no value yet, not even `not_equals`; once the user has entered and removed a value, `not_equals` holds. For "unless the country is DE", write `{ "not": { … "equals", "value": "DE" } }`, which holds in both cases.
- **`equalTo`** and **`notEqualTo`** compare with another field or a fixed value. For `notEqualTo`, the number 5 and the text "5" are equal; for `equalTo` they are not.
- **`integer: true`** and **`multipleOf: 0.1`** check numbers.
- When a field changes, the fields whose rules use it are checked again, if they were checked before.
- `when` and `dependsOn` work with the built-in rules. A rule that you registered gets them as they are, and the values of the form as the third argument of `validate`.

### Storing a Schema with Its Functions

`stringifySchema` turns a schema into JSON, functions included. `parseSchema` makes a schema for `DynamicForm` of it again:

```tsx
// Saving
await save(stringifySchema(schema));

// Showing. In Next.js, call it in a client component.
const Form = ({ json }: { json: string }) => {
  const schema = useMemo(() => parseSchema(json), [json]);
  return <DynamicForm formData={schema} />;
};
```

A function is stored as its text, which you can write by hand as well:

```json
{
  "fieldId": "name",
  "type": "text",
  "label": {
    "fn": { "$fn": "({ values }) => `${values.title || 'Your'} name`" },
    "dependsOn": "title"
  },
  "validation": [
    { "custom": { "$fn": "(value) => value.length > 2" }, "message": "Too short" }
  ]
}
```

The text is never run as JavaScript. The package reads it and computes the result itself, so it works under a strict Content Security Policy, and the function reaches nothing but its arguments. That works in every computed property, in `custom`, `equalTo` and `notEqualTo`, in `transformResponse`, in `options.submit.disabled` and in the `run` of a [field event](#requests-on-field-events).

**What such a function can use**

- arrow functions and `function`, `const`, `let`, `var`, `if`, `switch`, `for`, `for…of`, `while`, destructuring, spread, templates, `typeof`, `in`, `?.`, `??` and the operators for numbers, comparisons, conditions and assignments
- the methods of texts, numbers, lists and dates that only compute, `Math`, `Object.keys`, `values`, `entries`, `fromEntries` and `assign`, `new Date()` and regular expressions, also as `new RegExp("^a", "i")` with texts that are written out, which bundlers make of newer patterns
- its arguments, but nothing from outside: no imports, no variables of the module, no `window`, no `fetch`

`async`, `throw`, `try`, `class`, `this`, `instanceof`, `delete`, bitwise operators, `JSON`, `Intl`, `Map`, `Set` and JSX are not supported. Look-behind and named groups in regular expressions are not, either.

**Limits**

- Each call has a limited number of steps, a few hundredths of a second of work, which also limits the text and the lists it makes. The functions of one schema share another limit, up to about two seconds at a time, and those of the whole page a third one.
- A function that goes beyond its own limit is stopped and fails. One that only lacked steps because others had used them up is computed again a moment later.
- All functions of a schema together can have up to 500,000 characters, and what they give back may take about 50 MB.
- A rule that fails or is stopped makes the field invalid. So does a computed `validation` that gives back anything but a list of rule objects (return `[]` for none), and an `equalTo` that gives back `undefined`.

**When a function can't be stored**

`stringifySchema` throws an error that names each such function, with its path and the reason. There are two ways out:

```tsx
// 1. Store the values it needs. They come after the first argument.
{ custom: { $fn: "(value, args) => value >= args.min", args: { min: 18 } } }

// 2. Keep it in your app, and store only its name.
const host = { checkUsername, HelpIcon };
const json = stringifySchema(schema, { host }); // { "$host": "checkUsername" }
const schema = parseSchema(json, { host });
```

`{ $host }` also works for React elements and components, such as `icon`, `icons`, `as`, `errorComponent` or `content`, and for event handlers such as `onClick`, which can't be stored otherwise.

- **Compiled code**: `stringifySchema` stores what your bundler made of a function. Removed types and a minifier do no harm. But if a compiler targets old browsers, it may call helpers outside of the function, which are reported as such, and so are calls that a coverage tool adds. Store from a build for current browsers, or write the text yourself.
- **Patterns**: a `pattern` that is a regular expression is stored as its text. One with flags, such as `/^a/i`, can't be stored; write `^[aA]`, or use a `custom` function.
- **Passwords**: a stored function never gets the value of a `password` field, only that field's own `custom` rule does. One that reads it by its name can't be stored. To compare with a password, use `equalTo: "{{password}}"`.
- **Next.js**: the package is client code, so its functions can't be called in server components, route handlers or server actions. Call `stringifySchema`, `parseSchema` and `validateSchema` in a client component, or in a script or server that Next.js doesn't build.
- **Checking**: `validateSchema(JSON.parse(json), { parseSchema, hostNames: Object.keys(host) })` takes the object, not its JSON. It reports texts that can't be used, unknown names and markers in the wrong place. Without `parseSchema` as an option it doesn't check the texts, and says so in one warning. That keeps the code for them out of apps that have no stored functions.
- **Reporting**: `parseSchema` warns in the console about everything that it can't use. `parseSchema(json, { onProblem: (path, problem) => … })` tells your app instead.
- **Without `parseSchema`**, a rule that holds `{ "$fn" }` or `{ "$host" }` anywhere lets no value pass. In a property of a field it is ignored, so a computed `visibility` leaves the field visible. Both warn in the console.
- **Size**: `parseSchema` adds about 16 KB (gzip) to an app that uses it, and nothing to others.

### Auto-Scroll on Validation Errors

```tsx
{
  formId: "userForm",
  options: {
    scrollOnErrorValidation: true, // Automatically scroll to first error field
  },
  fields: [
    // ... your fields
  ]
}
```

When enabled, clicking the submit button on an invalid form will automatically scroll to the first field with a validation error, providing better user experience for long forms.

## Schemas from untrusted sources 🔒

A schema can come from a server, a user or a language model. Check it before you render it:

```tsx
import { DynamicForm, validateSchema } from "react-forminate";

const issues = validateSchema(schema, { customTypes: ["rating"] });
const errors = issues.filter((issue) => issue.severity === "error");
// { severity: "error", path: "fields[2].type", message: "Unknown field type …" }

if (!errors.length)
  return (
    <FormBoundary key={schema.formId}>
      <DynamicForm
        formData={schema}
        allowedOrigins={["https://api.example.com"]}
        allowedEndpoints={["https://api.example.com/forms/"]}
      />
    </FormBoundary>
  );
```

The check does not find every mistake, so put an error boundary around the form. Without one, a bad value can blank your whole app:

```tsx
import { Component, type ReactNode } from "react";

class FormBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    return this.state.failed ? <p>This form can't be shown.</p> : this.props.children;
  }
}
```

`customTypes` names the field types and validation rules of your app that are not registered where the check runs, e.g. on a server. If the schema has [stored functions](#storing-a-schema-with-its-functions), pass `parseSchema` as well, or their texts are not checked. Pass your `allowedEndpoints` too, to find requests of [events](#requests-on-field-events) that the form would refuse.

**What the library prevents**

- `as` creates only harmless text and layout tags; anything else renders as a `div`. These elements and radio options take only known attributes, and a schema's theme can only use React components. Raw HTML from a schema is never rendered.
- `dynamicOptions` never puts the value of a `password` field into a request. With `allowedOrigins`, it requests only the page's own origin and the ones you list. The images that a stored `transformResponse` gives to a `gridview` have to come from there as well, or be `data:` addresses. So do the images of `content` fields, and the previews of a `file` field, whose value another field with the same id can set; any other address is shown as text. The prop belongs on the outermost provider: on `DynamicForm`, or on the `FormProvider` around it if there is one.
- An event sends a request only to addresses in `allowedEndpoints`. The address is checked after the values are filled in, so nothing that a user types or a server answers can change the site or leave the folder. Redirects are refused, `password` fields are never sent, and what an answer holds can only become a value, an option or plain text.
- A malformed `fields`, `options`, label or validation pattern does not crash the form.
- A stored function, `{ "$fn" }`, can't reach your page, your code or the network. It never gets the value of a `password` field: reading one is an error, also for `equalTo` as a function and through `dependsOn`, and for a field that your app added later. Only the `custom` rule of the password field itself gets it, and only whether that passes is used. If several forms share a `FormProvider`, the password fields of all of them count once they were shown, except in the rules of a form: put them into the schema of the provider too.
- The `style` of options that a stored function gives back is left out, because it could load an image from any address.
- Each stored function is stopped after a limited amount of work and memory, and the ones of one schema don't use up what those of another need.

**What it does not prevent**

- Without `allowedOrigins`, a schema can send what the user types to any site. With it, or with `allowedEndpoints` or `onRequest`, `dynamicOptions` can still ask your own server for anything, with any method and with what `onRequest` adds, and without a click. Refuse in `onRequest` what a form must not do. With `allowedOrigins` alone, a server you allow can redirect elsewhere, and an image can always be redirected. A `customProvider` that loads options with its own code is not covered.
- An event can `set` a value, also one from an answer, that the `endpoint` or `params` of a `dynamicOptions` contain, which then send it. Without any of the three props, they can send it to any site.
- A schema can send every other value to the addresses in `allowedEndpoints`, with any of the methods GET, POST, PUT, PATCH and DELETE, and without a click, e.g. on focus. List only what a form may do, and let your server check the rights of the user. `onRequest` can refuse single requests.
- A `visibility` condition can depend on a password, so a request can still give something about it away. Set `allowedOrigins` to keep such requests from other sites.
- A form can ask for anything. A `text` field labelled "Password" is not a `password` field.
- An SVG image can take so much work to draw that the tab freezes. That includes a `data:` image, which no list of sites stops: in the `src` of a `content` field, in a `gridview` or as a background in `styles`.
- `styles` and `className` can cover the page or load images. With a `visibility` condition, such an image tells its site yes or no about any value of the form. A slow `pattern` can block the browser. With `form`, a field can join another form of your page, and a `button` can submit it to its own address.
- A rule such as `{ "min": "{{password}}" }` shows a password in its message.
- What a stored function gives back is used like any other value of the schema: a label can say anything, and `options` can carry what the user typed into a request of another field. The limits keep the page from hanging, but not from being slow: the functions of a hostile schema can block it for up to about two seconds at each keystroke, those of several schemas for longer, and hold about 50 MB each. Many hostile forms on one page can use up the limit of the whole page again and again, and then the functions of the others lack steps as well, for as long as those forms are there. What you hand in as `host` can be used by the schema at any place that takes it, with any `args`, so check those in your function. It may run as soon as the form is shown, without a click.
- Your own components can get any prop. Don't pass props such as `href` on unchecked.
- Other malformed values can still throw, so keep an error boundary around the form.

An empty result of `validateSchema` means that nothing was found, not that the schema is safe.

## Field Types Supported 🏗️

**Input Fields**

| Type     | Description                 | Example Use Case         |
| -------- | --------------------------- | ------------------------ |
| text     | Standard text input         | Names, general text      |
| email    | Email input with validation | User emails              |
| password | Masked password input       | Login forms              |
| number   | Numeric input               | Age, quantity            |
| tel      | Telephone number input      | Phone numbers            |
| url      | URL input with validation   | Website links            |
| search   | Search-style input          | Search boxes             |
| textarea | Multi-line text area        | Long-form content        |
| date     | Date picker                 | Birthdates, appointments |
| file     | File upload with previews   | Avatars, documents       |

**Selection Fields**

| Type        | Description                    | Special Features        |
| ----------- | ------------------------------ | ----------------------- |
| select      | Dropdown select                | Dynamic API options     |
| multiSelect | Searchable, multiple selection | Tags, keyboard support  |
| radio       | Radio button group             | Single selection        |
| checkbox    | Checkbox group or single box   | Can store real booleans |

**Layout & Structural Fields**

| Type      | Description                  | Configuration Options  |
| --------- | ---------------------------- | ---------------------- |
| group     | Logical field grouping       | Nested fields, legends |
| container | Visual wrapper (div/section) | Grid layouts, spacing  |
| multiStep | Shows its groups as steps    | Texts, step conditions |
| stepper   | Shows and opens the steps    | Variants, orientation  |
| spacer    | Vertical/horizontal spacing  | Pixel-perfect gaps     |

**Special Fields**

| Type     | Description               | Content Flexibility          |
| -------- | ------------------------- | ---------------------------- |
| gridview | Data grid with pagination | API-driven tables            |
| content  | Text, image, JSX content  | Terms, artwork, components   |
| button   | Submit, reset or custom   | Variants, sizes, loading     |

## Hooks for Control 🎣

```tsx
import {
  useFormValue,
  useFormActions,
  FormRegistryProvider,
} from "react-forminate";

// Get single value
const email = useFormValue("email", "formId");

// Access all form actions
const { validateForm, setValue } = useFormActions("formId");

// Wrap your app to enable multi-form control
<FormRegistryProvider>
  <App />
</FormRegistryProvider>;
```

## Upgrading ⚠️

**From 1.1.1:** `as` accepts a fixed list of HTML tags, layout tags take only known attributes, and `dynamicOptions` never sends a password. See "Changed" in the [changelog](./CHANGELOG.md).

**From 1.1.0:** some fixes change what a form stores or sends, such as numbers in `radio` and `checkbox`, and `baseUrl`. See "Changed" in the [changelog](./CHANGELOG.md).

**From 1.1.0-beta.16:** your schemas keep working. Two things can matter for tests or custom CSS: radio inputs now have the id `<fieldId>-item-<value>`, and the CommonJS file is `dist/index.cjs`.

**From 1.1.0-beta.9 or earlier:**

- Import the default styles yourself: `import "react-forminate/styles.css";`
- `options.submit.visibility` is now `options.submit.visible`
- `options.skeleton.showSkeletonLoading` is now `options.skeleton.visible`

See the [changelog](./CHANGELOG.md) for everything else.

## Why React Forminate? 💡

- **Less code to maintain.** Fields and rules are data, so there is no per-field wiring.
- **Consistent.** Every form shares the same validation behaviour and the same theme.
- **Flexible.** Start with the default look, then replace classes, components or whole field types as you need.

## Documentation 📖

For complete documentation and advanced examples, visit our [documentation site](https://react-forminate.netlify.app/).

## Contributing 🤝

Bug reports and ideas are welcome in [GitHub issues](https://github.com/panahi-projects/react-forminate/issues). To send a change, read the [contributing guide](https://github.com/panahi-projects/react-forminate/blob/main/CONTRIBUTING.md) and the [code of conduct](https://github.com/panahi-projects/react-forminate/blob/main/CODE_OF_CONDUCT.md).

## License 📄

[MIT](./LICENSE) © Saeed Panahi
