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

**Validation**

- **Built-in rules**: required, email, URL, password strength, pattern, length, number, date, item count and field matching
- **Custom rules**: synchronous or asynchronous, per field or registered globally
- **Schema check**: `validateSchema` finds mistakes before you render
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

Bringing your own design? Skip this import and see [Styling](#styling-).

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

New in 1.4.0-beta.1 (`npm install react-forminate@beta`). The `fields` of a `multiStep` field are the steps, each a `group` or `container`:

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

To show the step elsewhere, such as in a page header, add `onStepChange` to the `multiStep` field (new in 1.4.0-beta.2). It is called with `{ stepId, current, total }` when the first step is shown and whenever one of these changes. It can't change the step, and `progressText: ""` hides the built-in line. A function can't be part of JSON, so attach it in your code.

```tsx
{ fieldId: "wizard", type: "multiStep", onStepChange: setProgress, fields: steps }
```

For steps of your own, `validateForm(form, ["email", "kind"])` checks only the listed fields.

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

`customTypes` names the field types and validation rules of your app that are not registered where the check runs, e.g. on a server.

**What the library prevents**

- `as` creates only harmless text and layout tags; anything else renders as a `div`. These elements and radio options take only known attributes, and a schema's theme can only use React components. Raw HTML from a schema is never rendered.
- `dynamicOptions` never puts the value of a `password` field into a request. With `allowedOrigins`, it requests only the page's own origin and the ones you list. The prop belongs on the outermost provider: on `DynamicForm`, or on the `FormProvider` around it if there is one.
- A malformed `fields`, `options`, label or validation pattern does not crash the form.

**What it does not prevent**

- Without `allowedOrigins`, a schema can send what the user types to any site. With it, your own server can still be asked for anything, with any method, and a server you allow can redirect elsewhere. A `customProvider` that loads options with its own code is not covered.
- A `visibility` condition can depend on a password, so a request can still give something about it away. Set `allowedOrigins` to keep such requests from other sites.
- A form can ask for anything. A `text` field labelled "Password" is not a `password` field.
- `styles` and `className` can cover the page or load images. A slow `pattern` can block the browser. With `form`, a field can join another form of your page, and a `button` can submit it to its own address.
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
| spacer    | Vertical/horizontal spacing  | Pixel-perfect gaps     |

**Special Fields**

| Type     | Description               | Content Flexibility          |
| -------- | ------------------------- | ---------------------------- |
| gridview | Data grid with pagination | API-driven tables            |
| content  | Custom HTML/JSX content   | Terms, rich text, components |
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
