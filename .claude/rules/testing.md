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
