<div align="center">
        <a href="#" title="React-Forminate">
            <img src="./public/assets/React-Forminate-Logo-800x800-bg-transparent.webp" width="300" alt="React Forminate Header" />
        </a>
</div>

<h1 align="center">React Forminate⚡️</h1>
<p align="center">The most dynamic form builder for React</p>

<div align="center">

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

</div>

<br />
<p align="center">The ultimate plug-and-play form engine for modern React apps. Build fully dynamic, schema-based forms in seconds with advanced features like conditional logic, file uploads, and real-time validation.</p>

## Features ✨

- **Schema-Driven Forms** - JSON-powered forms with zero boilerplate
- **Real-Time Validation** - Built-in validators + custom async validation
- **Conditional Logic** - Show/hide fields based on other fields' values
- **File Handling** - Uploads with previews (Base64/Blob/File)
- **API-Driven Fields** - Dynamic options from endpoints
- **TypeScript Ready** - Full type safety
- **Fast and Small** - Typing re-renders only the fields it affects
- **Accessibility** - ARIA attributes out of the box
- **Extensible** - Add custom fields and validators
- **Bring Your Own Design System** - Tailwind CSS, CSS Modules, Bootstrap, shadcn/ui, Material UI, or a few CSS variables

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

### API-Driven Select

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
| spacer    | Vertical/horizontal spacing  | Pixel-perfect gaps     |

**Special Fields**

| Type     | Description               | Content Flexibility          |
| -------- | ------------------------- | ---------------------------- |
| gridview | Data grid with pagination | API-driven tables            |
| content  | Custom HTML/JSX content   | Terms, rich text, components |
| textarea | Multi-line text area      | Long-form content            |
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

**From 1.1.0-beta.16:** your schemas keep working. Two things can matter for tests or custom CSS: radio inputs now have the id `<fieldId>-item-<value>`, and the CommonJS file is `dist/index.cjs`.

**From 1.1.0-beta.9 or earlier:**

- Import the default styles yourself: `import "react-forminate/styles.css";`
- `options.submit.visibility` is now `options.submit.visible`
- `options.skeleton.showSkeletonLoading` is now `options.skeleton.visible`

See the [changelog](./CHANGELOG.md) for everything else.

## Why React Forminate? 💡

**✔ Productivity** - Build complex forms in minutes<br />
**✔ Maintainability** - Schema-based = cleaner code<br />
**✔ Consistency** - Unified validation & styling<br />
**✔ Flexibility** - Extend with custom fields<br />

## Documentation 📖

For complete documentation and advanced examples, visit our [documentation site](https://react-forminate.netlify.app/).
