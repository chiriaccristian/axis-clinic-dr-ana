import { AuditRepository } from './audit.repository';
import type { Db } from './db';
import { createTenant, createTestDb } from './test-db';

describe('AuditRepository', () => {
  let db: Db;
  let close: () => Promise<void>;
  let audit: AuditRepository;
  let tenantId: string;
  let otherTenantId: string;
  const actorId = '00000000-0000-4000-8000-000000000001';
  const entityId = '00000000-0000-4000-8000-0000000000aa';

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    audit = new AuditRepository(db);
    tenantId = await createTenant(db);
    otherTenantId = await createTenant(db, 'Alt cabinet');
  });

  afterAll(() => close());

  it('keeps the history of a record in order, by practice', async () => {
    await audit.record({
      tenantId,
      actorId,
      action: 'create',
      entityType: 'tenant',
      entityId,
    });
    await audit.record({
      tenantId,
      actorId,
      action: 'read',
      entityType: 'tenant',
      entityId,
    });
    await audit.record({
      tenantId: otherTenantId,
      actorId,
      action: 'read',
      entityType: 'tenant',
      entityId,
    });

    const history = await audit.history(tenantId, 'tenant', entityId);

    expect(history.map((entry) => entry.action)).toEqual(['create', 'read']);
    expect(history[0]).toMatchObject({ tenantId, actorId, entityId });
    expect(history[0].at).toBeInstanceOf(Date);
  });

  it('refuses an entry for a practice that does not exist', async () => {
    await expect(
      audit.record({
        tenantId: '00000000-0000-4000-8000-0000000000ff',
        actorId,
        action: 'read',
        entityType: 'tenant',
        entityId,
      }),
    ).rejects.toThrow();
  });
});
