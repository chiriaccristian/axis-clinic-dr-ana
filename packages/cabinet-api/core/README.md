# @org/cabinet-api-core

The Express app shared by every route of the practice API (`apps/cabinet-api`,
cabinet.drana.ro): security headers, `Cache-Control: no-store` on `/api`,
JSON bodies up to 100 kB, `GET /api/health`, JSON 404s and an error handler
that answers `{ error: { code, message } }` and logs only the first line of
unexpected errors (never request data).

Feature packages add their routes through `createCabinetApp({ mount })` and
throw `HttpError` for expected failures.

```bash
npx nx test @org/cabinet-api-core   # coverage gate: 90% lines, branches, functions, statements
```
