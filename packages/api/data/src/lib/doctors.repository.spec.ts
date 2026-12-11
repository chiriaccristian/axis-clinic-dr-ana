import type { Db } from './db';
import { DoctorsRepository } from './doctors.repository';
import { createTenant, createTestDb } from './test-db';

// Fictional data only.
describe('DoctorsRepository', () => {
  let db: Db;
  let close: () => Promise<void>;
  let repo: DoctorsRepository;
  let tenantA: string;
  let tenantB: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    repo = new DoctorsRepository(db);
    tenantA = await createTenant(db, 'Laborator A');
    tenantB = await createTenant(db, 'Laborator B');
  });

  afterAll(() => close());

  it('creates and reads a doctor within the same tenant', async () => {
    const doctor = await repo.create(tenantA, {
      name: 'Dr. Test Unu',
      clinic: 'Clinica Test',
      city: 'Iași',
    });
    expect(await repo.findById(tenantA, doctor.id)).toMatchObject({
      name: 'Dr. Test Unu',
      clinic: 'Clinica Test',
      city: 'Iași',
      active: true,
    });
  });

  it('never returns or changes another tenant’s doctor', async () => {
    const doctor = await repo.create(tenantA, { name: 'Dr. Test Doi' });
    expect(await repo.findById(tenantB, doctor.id)).toBeNull();
    expect((await repo.list(tenantB)).map((d) => d.id)).not.toContain(
      doctor.id,
    );
    expect(await repo.update(tenantB, doctor.id, { name: 'X' })).toBeNull();
  });

  it('hides deactivated doctors from the default list', async () => {
    const doctor = await repo.create(tenantA, { name: 'Dr. Test Trei' });
    await repo.update(tenantA, doctor.id, { active: false });
    expect((await repo.list(tenantA)).map((d) => d.id)).not.toContain(
      doctor.id,
    );
    expect(
      (await repo.list(tenantA, { includeInactive: true })).map((d) => d.id),
    ).toContain(doctor.id);
  });
});
