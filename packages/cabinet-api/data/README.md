# @org/cabinet-api-data

Database layer of the practice API (`apps/cabinet-api`): the Drizzle schema
(`src/lib/schema.ts`), its SQL migrations (`migrations/`), the connection to
Cloud SQL or a `DATABASE_URL`, and the repositories. Every business table has a
`tenant_id`; repositories filter by it.

- New migration after a schema change:
  `npx drizzle-kit generate --config packages/cabinet-api/data/drizzle.config.ts`
- The API applies pending migrations at startup.
- Specs use `@org/cabinet-api-data/testing` (in-memory PGlite with all
  migrations, fictional data only).
