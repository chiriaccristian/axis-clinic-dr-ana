---
paths:
  - '**/*.spec.{ts,tsx}'
  - '**/*.test.{ts,tsx}'
  - '**/vitest.config.*'
  - '**/vite.config.*'
  - 'packages/shared/test-utils/**'
---

# Testing (Vitest 4, Testing Library, Supertest)

- Business logic, validation and utilities have unit tests.
- Components: test what the user sees; prefer `getByRole` / `getByLabelText`.
- API (Supertest on PGlite with all migrations): every endpoint covers
  unauthenticated, wrong role and another lab's data, besides the happy path.
- Every bug fix comes with a test that would have caught it.
- Fictional data only, built in the test or a local fixture; never real patients,
  doctors or labs.
- No dependence on run order or the current time (fake timers).
- Vitest in an API package that imports sibling packages needs
  `resolve.conditions: ['@org/source']`.
- Coverage runs with every `nx test` (v8, `json-summary`). API packages gate at
  90% lines / 70% branches, `@org/api-data` at 71% / 68%, and each
  `@org/models` file at 85% / 80% through the API specs that use it. Raise a
  threshold when coverage rises; never lower one to get a build green.
  UI libs and `apps/dentaxlab-api` only report. Cabinet projects
  (`apps/cabinet-*`, `packages/cabinet-api/*`, `libs/cabinet-app/*`) gate at
  90% on lines, branches, functions and statements; only `main.ts` is excluded.
- CRM screens are covered by Playwright flows in `apps/dentaxlab-app-e2e`.
