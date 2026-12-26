# Contributing to react-forminate

Thank you for helping. Bug reports, ideas, documentation fixes and code are all welcome. By taking part you agree to follow the [Code of Conduct](./CODE_OF_CONDUCT.md).

## Report a bug or suggest a feature

Search the [issues](https://github.com/panahi-projects/react-forminate/issues) first. For a bug, include:

- the smallest schema that shows it,
- what you expected and what happened,
- the versions of `react-forminate` and React, and the browser.

**Security problems:** don't open a public issue. Write to <panahi.projects@gmail.com>.

Before you start a large change, open an issue and agree on the approach.

## Set up

CI uses Node 24.

```bash
git clone https://github.com/panahi-projects/react-forminate.git
cd react-forminate
npm ci        # also builds the library into dist/
npm test
```

| Command | What it does |
| --- | --- |
| `npm run test-watch` | Tests in watch mode |
| `npm run build` | Type check and build |
| `npm run storybook` | Storybook on port 6006 |
| `npm run playground` | Demo app on port 5180 (run `npm install` in `playground/` once) |

`npm run lint` and `npm run format` rewrite files. To only check, use `npx eslint .`.

## Before you open a pull request

These are the checks CI runs:

```bash
npx tsc --noEmit
npx eslint .
npm test
npm --prefix benchmark ci
npm --prefix benchmark run build
npm --prefix benchmark run budget
```

## What we care about

- **Little code for the user.** A feature should work from the schema.
- **A small bundle.** Every byte in the core is paid by every form. Load rarely used code on demand, and check the budget.
- **Only the fields that need it re-render.**
- **Existing schemas keep working.**
- **A schema is untrusted input.** It may come from a server or a language model. Use allowlists for anything from a schema that reaches the DOM or a request.

## Pull requests

1. Branch from `main`. All changes reach `main` through a pull request.
2. Keep one topic per pull request.
3. Add tests. A bug fix needs a test that fails without the fix.
4. Add a line under `[Unreleased]` in [CHANGELOG.md](./CHANGELOG.md), with the issue number. Say so if the change costs size or speed.
5. A new prop, rule or condition must also be added to `src/validateSchema.ts`.
6. Don't change the version number.

Commit messages follow the pattern `fix: …`, `feat: …`, `docs: …`, `refactor: …`, `test: …` or `chore: …`.

A change that users can notice also needs documentation in [react-forminate-docs](https://github.com/panahi-projects/react-forminate-docs), in English and Persian, including the AI page (`src/pages/ai.md`). If you can't write Persian, say so in the pull request.

## Versions and releases

The project follows [semantic versioning](https://semver.org/).

| Type | When |
| --- | --- |
| Patch | Fixes with no new schema syntax |
| Minor | New optional properties, fields or rules, with unchanged defaults |
| Major | A valid schema behaves differently, or something public is removed |

A security fix that changes behaviour may ship in a minor release, listed under "Changed". Deprecated properties are removed only in a major release.

Releases are made by the maintainer. A version tag such as `1.2.1` starts the publish workflow, which runs all checks and waits for approval. Beta versions (`1.4.0-beta.1`) go to the npm tag `beta`.

## License

Contributions are published under the [MIT license](./LICENSE).
