---
paths:
  - 'apps/dentaxlab-api/**'
  - 'packages/api/**'
  - 'packages/shared/**'
---

# Backend (Express 4, DentaXLab API)

- Each domain package (`packages/api/<domain>`) follows `http.ts` (router) →
  domain service → repository in `@org/api-data`. Follow the package next to it.
- Async handlers go through the local `handle(...)` wrapper (Express 4 does not
  catch rejected promises). Errors reach the central handler in `@org/api-auth`
  and leave as `{ error: { code, message } }`, without stack traces or internals.
- Every route: `requireAuth`, then `requireRole(...)` where the role matters, and
  the lab from `resolveTenantId` (super admin passes `?tenantId=`). Repositories
  take `tenantId` explicitly and filter by it in every query.
- Validate body, params and query at the boundary with the shared logic in
  `@org/models`; keep the same rules on the CRM side.
- Prices are integers in bani (`price_bani`); work items keep a snapshot of name and price.
- Schema changes: edit `packages/api/data/src/lib/schema.ts`, generate a migration
  with drizzle-kit into `packages/api/data/migrations`, never edit an applied one.
- Configuration only from environment variables, validated at startup; add every
  new one to `.env.example` and to the deploy workflow. No secrets in git.
- A new workspace package must be listed in `deploy/cloud-run/Dockerfile`.
- Bundle with esbuild (`@nx/esbuild`); don't add another bundler.
