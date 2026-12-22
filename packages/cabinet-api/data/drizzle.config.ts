import { defineConfig } from 'drizzle-kit';

// Generates SQL migrations from src/lib/schema.ts:
//   npx drizzle-kit generate --config packages/cabinet-api/data/drizzle.config.ts
// The practice API applies them at startup.
export default defineConfig({
  dialect: 'postgresql',
  schema: './packages/cabinet-api/data/src/lib/schema.ts',
  out: './packages/cabinet-api/data/migrations',
});
