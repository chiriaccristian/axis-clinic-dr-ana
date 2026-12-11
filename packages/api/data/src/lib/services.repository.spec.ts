import type { Db } from './db';
import { ServicesRepository } from './services.repository';
import { createTenant, createTestDb } from './test-db';

describe('ServicesRepository', () => {
  let db: Db;
  let close: () => Promise<void>;
  let repo: ServicesRepository;
  let tenantA: string;
  let tenantB: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    repo = new ServicesRepository(db);
    tenantA = await createTenant(db, 'Laborator A');
    tenantB = await createTenant(db, 'Laborator B');
  });

  afterAll(() => close());

  it('creates and reads a service within the same tenant', async () => {
    const service = await repo.create(tenantA, {
      name: 'Coroană zirconiu',
      category: 'Protetică fixă',
      priceBani: 45000,
    });
    expect(await repo.findById(tenantA, service.id)).toMatchObject({
      name: 'Coroană zirconiu',
      priceBani: 45000,
      active: true,
    });
  });

  it('never returns or changes another tenant’s service', async () => {
    const service = await repo.create(tenantA, {
      name: 'Punte metalo-ceramică',
    });
    expect(await repo.findById(tenantB, service.id)).toBeNull();
    expect((await repo.list(tenantB)).map((s) => s.id)).not.toContain(
      service.id,
    );
    expect(await repo.update(tenantB, service.id, { name: 'X' })).toBeNull();
  });

  it('hides deactivated services from the default list', async () => {
    const service = await repo.create(tenantA, { name: 'Gutieră' });
    await repo.update(tenantA, service.id, { active: false });

    expect((await repo.list(tenantA)).map((s) => s.id)).not.toContain(
      service.id,
    );
    expect(
      (await repo.list(tenantA, { includeInactive: true })).map((s) => s.id),
    ).toContain(service.id);
  });
});
