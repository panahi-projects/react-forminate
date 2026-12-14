# Benchmark form spec

Eight forms, each implemented three times: with **react-forminate**, with **React Hook Form** (RHF) and with **Formik**.
All three versions of a form must be functionally equivalent, so that the benchmark compares the libraries rather than the forms.

## Ground rules (all implementations)

- **Write idiomatic code**, the way an experienced user of that library would write it, following the library's official docs.
  - Add no artificial slowdowns.
  - Add no micro-optimisations beyond what those docs recommend.
  - Keep the code readable; it is shown in the UI and counted in the line-of-code (LOC) comparison.
- **Use the library's out-of-the-box validation timing.** Don't tune `mode`, `reValidateMode`, `validateOnChange`, `validateOnBlur` or `validateFieldsOnBlur`. The benchmark measures the default experience, and the report explains how the defaults differ.
- **Validation:**
  - RHF uses **zod** through `zodResolver` from `@hookform/resolvers`.
  - Formik uses a **Yup** `validationSchema`.
  - react-forminate uses its own `required` / `validation` rules.
  - Error messages must be **exactly** the texts below.
- **Markup** (RHF and Formik; react-forminate renders its own defaults, so don't fight them):
  - `<form noValidate>`, so the browser's built-in validation never interferes.
  - Every control has a visible `<label htmlFor>` with the label text below.
  - Text-like inputs, selects and textareas: `id` = `name` = field id.
  - Radios and checkbox groups: `name` = field id, `value` = option value, with each option's own `<label>`.
  - Show an error only when there is one, as `<p role="alert" className="error">{message}</p>` right under its control. react-forminate already renders errors as `span[role="alert"]`.
  - A single submit button: `<button type="submit">Submit</button>`. react-forminate uses its default submit button.
  - RHF and Formik use the shared stylesheet `src/forms/form.css` (classes `bench-form`, `field`, `error`). react-forminate uses its own default CSS, which the harness loads.
- **Contract.** Each implementation lives in `src/forms/<formId>/<lib>.tsx`, where `lib` is `forminate`, `rhf` or `formik`. It default-exports a component with these props:

  ```ts
  import type { BenchFormProps } from "../../bench-types";
  export default function SignupForm({ onSubmit }: BenchFormProps) { … }
  ```

  - Call `onSubmit(values)` once per **valid** submit, with the library's natural values object, keyed by the field ids below.
  - Don't reshape values to match the other libraries; the runner normalises them, e.g. checkbox order or boolean vs `"on"`.
  - Fields that are hidden by a condition must not block the submit.
- **Shared data** is not counted in LOC: `src/forms/dependent/data.ts`, `bench-types.ts`, `form.css`. Everything else in the implementation file is counted.
- **Default values:** text fields start as `""`, single checkboxes as unchecked, selects at their placeholder option (`""`) unless stated otherwise.

## The forms

Notation: `id` "Label", type, rules, then the message for each rule.

### 1. `login` — Login

| Field | Type | Rules → message |
|---|---|---|
| `email` "Email" | email | required → `Email is required`; email format → `Enter a valid email` |
| `password` "Password" | password | required → `Password is required`; min 8 chars → `Password must be at least 8 characters` |
| `rememberMe` "Remember me" | single checkbox | optional |

- Empty submit shows **2** errors.
- Valid fill: `ada@example.com`, `correct-horse-1`, rememberMe checked.

### 2. `signup` — Sign up

| Field | Type | Rules → message |
|---|---|---|
| `fullName` "Full name" | text | required → `Full name is required`; min 2 → `Full name must be at least 2 characters` |
| `email` "Email" | email | as in login |
| `password` "Password" | password | required → `Password is required`; min 8 → `Password must be at least 8 characters`; must contain a letter and a digit (`/(?=.*[A-Za-z])(?=.*\d)/`) → `Password must contain a letter and a number` |
| `confirmPassword` "Confirm password" | password | required → `Please confirm your password`; equal to `password` → `Passwords do not match` |
| `acceptTerms` "I accept the terms" | single checkbox | must be checked → `You must accept the terms` |

- Empty submit shows **5** errors.
- Valid fill: `Ada Lovelace`, `ada@example.com`, `correct-horse-1` twice, terms checked.

### 3. `contact` — Contact us

| Field | Type | Rules → message |
|---|---|---|
| `name` "Name" | text | required → `Name is required` |
| `email` "Email" | email | as in login |
| `subject` "Subject" | select | placeholder option "Select a subject" (value `""`); options `general` "General question", `support` "Technical support", `sales` "Sales", `feedback` "Feedback"; required → `Please choose a subject` |
| `message` "Message" | textarea | required → `Message is required`; min 20 → `Message must be at least 20 characters`; max 500 → `Message must be at most 500 characters` |

- Empty submit shows **4** errors.
- Valid fill: `Ada`, `ada@example.com`, `support`, `Hello, I need help with my account settings please.`

### 4. `shipping` — Shipping address (10 fields)

| Field | Type | Rules → message |
|---|---|---|
| `firstName` "First name" | text | required → `First name is required` |
| `lastName` "Last name" | text | required → `Last name is required` |
| `email` "Email" | email | as in login |
| `phone` "Phone" | tel | required → `Phone is required`; pattern `/^\+?[0-9 ]{7,15}$/` → `Enter a valid phone number` |
| `address1` "Address line 1" | text | required → `Address is required` |
| `address2` "Address line 2" | text | optional |
| `city` "City" | text | required → `City is required` |
| `region` "State / Region" | text | required → `State / Region is required` |
| `postalCode` "Postal code" | text | required → `Postal code is required`; pattern `/^\d{5}$/` → `Postal code must be 5 digits` |
| `country` "Country" | select | placeholder "Select a country" (`""`); options `us` United States, `ca` Canada, `gb` United Kingdom, `de` Germany, `fr` France, `nl` Netherlands, `se` Sweden, `jp` Japan, `au` Australia, `br` Brazil; required → `Please choose a country` |

- Empty submit shows **9** errors.
- Valid fill: `Ada`, `Lovelace`, `ada@example.com`, `+44 20 7946 0958`, `12 St James's Square`, empty, `London`, `Greater London`, `10115`, `gb`.

### 5. `profile` — Profile

| Field | Type | Rules → message |
|---|---|---|
| `username` "Username" | text | required → `Username is required`; pattern `/^[a-z0-9_]{3,20}$/` → `3–20 lowercase letters, numbers or underscores` |
| `birthDate` "Date of birth" | date | required → `Date of birth is required` |
| `gender` "Gender" | radio | `female` Female, `male` Male, `other` Other, `none` "Prefer not to say"; required → `Please select an option` |
| `interests` "Interests" | checkbox group | `design` Design, `engineering` Engineering, `product` Product, `marketing` Marketing, `sales` Sales, `support` Support; at least one → `Pick at least one interest` |
| `newsletter` "Newsletter" | select | `weekly` Weekly, `monthly` Monthly, `never` Never; default `monthly`; optional, no placeholder |
| `bio` "Bio" | textarea | optional; max 200 → `Bio must be at most 200 characters` |

- Empty submit shows **4** errors.
- Valid fill: `ada_l`, `1815-12-10`, `female`, interests `engineering` + `product`, newsletter `weekly`, bio `Mathematician.`

### 6. `conditional` — Job application

| Field | Type | Rules → message |
|---|---|---|
| `fullName` "Full name" | text | as in signup |
| `employmentStatus` "Employment status" | radio | `employed` Employed, `self-employed` Self-employed, `student` Student, `unemployed` Unemployed; required → `Please select your employment status` |
| `companyName` "Company name" | text | **shown only when** employmentStatus = `employed`; required when shown → `Company name is required` |
| `jobTitle` "Job title" | text | **shown only when** employed; required when shown → `Job title is required` |
| `university` "University" | text | **shown only when** employmentStatus = `student`; required when shown → `University is required` |
| `portfolioUrl` "Portfolio URL" | url | optional; when filled, a valid URL → `Enter a valid URL` |

- Empty submit shows **2** errors.
- Selecting `employed` shows 2 more fields, and an empty submit then shows **3** errors.
- Valid fill: `Ada Lovelace`, `employed`, `Analytical Engines Ltd`, `Programmer`, `https://example.com/ada`.

### 7. `dependent` — Delivery location (dependent selects)

The country and city data is in `src/forms/dependent/data.ts` (`COUNTRIES`, `CITIES_BY_COUNTRY`). Import it; don't copy it.

| Field | Type | Rules → message |
|---|---|---|
| `country` "Country" | select | placeholder "Select a country" (`""`); options from `COUNTRIES`; required → `Please choose a country` |
| `city` "City" | select | placeholder "Select a city" (`""`); options = `CITIES_BY_COUNTRY[country]` (none while no country is chosen); **reset to `""` when the country changes**; required → `Please choose a city` |
| `postalCode` "Postal code" | text | required → `Postal code is required`; pattern `/^[A-Za-z0-9 -]{3,10}$/` → `Enter a valid postal code` |

- Empty submit shows **3** errors.
- Valid fill: `jp`, then `Osaka`, then switch the country to `de` (city must reset), then `Berlin`, then `10115`.

### 8. `large` — Large form (scaling test)

- Props: `{ onSubmit, fieldCount = 50 }`. The runner also uses 200.
- `fieldCount` text fields `field1` … `fieldN`, labelled "Field 1" … "Field N", generated in code (not written out by hand).
- Each field is required → `Field {i} is required`, with min 2 → `Field {i} must be at least 2 characters`.
- Empty submit shows **N** errors.
- Valid fill: `v{i}` in each field.
