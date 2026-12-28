import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const migrations = join(__dirname, '../../migrations');

/** A copy of the migrations folder that stops before `tag`. */
function migrationsBefore(tag: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'cabinet-migrations-'));
  cpSync(migrations, dir, { recursive: true });
  const journalPath = join(dir, 'meta/_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
    entries: { tag: string }[];
  };
  const at = journal.entries.findIndex((entry) => entry.tag === tag);
  journal.entries = journal.entries.slice(0, at);
  writeFileSync(journalPath, JSON.stringify(journal));
  return dir;
}

describe('migration 0014_record_codes', () => {
  it('numbers the existing patients and forms in the order they were made', async () => {
    const client = new PGlite();
    const db = drizzle(client);
    const before = migrationsBefore('0014_record_codes');
    try {
      await migrate(db, { migrationsFolder: before });
      await client.exec(`
        INSERT INTO tenants (id, name) VALUES
          ('00000000-0000-4000-8000-00000000000a', 'Cabinet A'),
          ('00000000-0000-4000-8000-00000000000b', 'Cabinet B'),
          ('00000000-0000-4000-8000-00000000000c', 'Cabinet gol');
        INSERT INTO patients (id, tenant_id, data, created_at) VALUES
          ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'x', '2026-12-02'),
          ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'x', '2026-12-01'),
          ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000000b', 'x', '2026-12-03');
        INSERT INTO consent_templates (id, tenant_id, key, name) VALUES
          ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-00000000000a', 'formular', 'Formular');
        INSERT INTO consent_template_versions (id, tenant_id, template_id, version, body, sha256) VALUES
          ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000f1', 1, '{}', 'h');
        INSERT INTO consent_documents (id, tenant_id, patient_id, template_version_id, answers, created_at) VALUES
          ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f2', 's', '2026-12-05'),
          ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000f2', 's', '2026-12-04'),
          ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000f2', 's', '2026-12-06');
      `);
      await migrate(db, { migrationsFolder: migrations });

      const patients = await db.execute<{ id: string; number: number }>(
        sql`SELECT id, number FROM patients ORDER BY id`,
      );
      expect(patients.rows.map((r) => [r.id.slice(-1), r.number])).toEqual([
        ['1', 1],
        ['2', 2],
        ['3', 1],
      ]);
      const tenants = await db.execute<{ name: string; next: number }>(
        sql`SELECT name, next_patient_number AS next FROM tenants ORDER BY name`,
      );
      expect(tenants.rows.map((r) => [r.name, r.next])).toEqual([
        ['Cabinet A', 3],
        ['Cabinet B', 2],
        ['Cabinet gol', 1],
      ]);
      const documents = await db.execute<{ id: string; sequence: number }>(
        sql`SELECT id, sequence FROM consent_documents ORDER BY id`,
      );
      expect(documents.rows.map((r) => [r.id.slice(-2), r.sequence])).toEqual([
        ['d1', 1],
        ['d2', 2],
        ['d3', 1],
      ]);
    } finally {
      rmSync(before, { recursive: true, force: true });
      await client.close();
    }
  });
});
