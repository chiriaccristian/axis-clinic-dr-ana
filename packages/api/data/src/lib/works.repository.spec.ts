import type { Db } from './db';
import { doctors, services, users } from './schema';
import { createTenant, createTestDb } from './test-db';
import { WorksRepository, type WorkValues } from './works.repository';

// Fictional data only.
describe('WorksRepository', () => {
  let db: Db;
  let close: () => Promise<void>;
  let repo: WorksRepository;
  let tenantA: string;
  let tenantB: string;
  let doctorId: string;
  let serviceId: string;
  let technicianId: string;

  function values(overrides: Partial<WorkValues> = {}): WorkValues {
    return {
      doctorId,
      patientName: 'Pacient Fictiv',
      receivedOn: '2026-12-03',
      dueOn: null,
      deliveredOn: null,
      shade: 'A2',
      status: 'received',
      paymentStatus: 'unpaid',
      adjustmentBani: 0,
      adjustmentReason: null,
      totalBani: 60000,
      notes: null,
      items: [
        {
          serviceId,
          serviceName: 'Coroană test',
          quantity: 2,
          unitPriceBani: 30000,
        },
      ],
      technicianIds: [technicianId],
      ...overrides,
    };
  }

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    repo = new WorksRepository(db);
    tenantA = await createTenant(db, 'Laborator A');
    tenantB = await createTenant(db, 'Laborator B');
    [{ id: doctorId }] = await db
      .insert(doctors)
      .values({ tenantId: tenantA, name: 'Dr. Test' })
      .returning();
    [{ id: serviceId }] = await db
      .insert(services)
      .values({ tenantId: tenantA, name: 'Coroană test', priceBani: 30000 })
      .returning();
    [{ id: technicianId }] = await db
      .insert(users)
      .values({
        tenantId: tenantA,
        role: 'technician',
        email: 'tehnician@example.com',
        username: 'tehnician.test',
        passwordHash: 'x',
      })
      .returning();
  });

  afterAll(() => close());

  it('saves a work with its items and technicians', async () => {
    const id = await repo.create(tenantA, values());
    expect(await repo.findById(tenantA, id)).toMatchObject({
      doctorName: 'Dr. Test',
      totalBani: 60000,
      items: [
        { serviceName: 'Coroană test', quantity: 2, unitPriceBani: 30000 },
      ],
      technicians: [{ userId: technicianId, username: 'tehnician.test' }],
    });
  });

  it('lists the works of a month only', async () => {
    const inMonth = await repo.create(
      tenantA,
      values({ receivedOn: '2026-11-30' }),
    );
    const next = await repo.create(
      tenantA,
      values({ receivedOn: '2026-12-01' }),
    );
    const ids = (
      await repo.listReceived(tenantA, { from: '2026-11-01', to: '2026-11-30' })
    ).map((w) => w.id);
    expect(ids).toContain(inMonth);
    expect(ids).not.toContain(next);
  });

  it('replaces items and technicians on update', async () => {
    const id = await repo.create(tenantA, values());
    await repo.replace(
      tenantA,
      id,
      values({
        items: [
          {
            serviceId,
            serviceName: 'Coroană test',
            quantity: 1,
            unitPriceBani: 25000,
          },
        ],
        technicianIds: [],
        totalBani: 25000,
      }),
    );
    expect(await repo.findById(tenantA, id)).toMatchObject({
      totalBani: 25000,
      items: [{ quantity: 1, unitPriceBani: 25000 }],
      technicians: [],
    });
  });

  it('never reads, changes or deletes another tenant’s work', async () => {
    const id = await repo.create(tenantA, values());
    expect(await repo.findById(tenantB, id)).toBeNull();
    expect(
      await repo.listReceived(tenantB, {
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).toEqual([]);
    expect(await repo.replace(tenantB, id, values())).toBe(false);
    expect(
      await repo.setStatus(tenantB, id, { status: 'ready', deliveredOn: null }),
    ).toBe(false);
    expect(await repo.delete(tenantB, id)).toBe(false);
    expect(await repo.findById(tenantA, id)).not.toBeNull();
  });

  it('deletes a work with its lines', async () => {
    const id = await repo.create(tenantA, values());
    expect(await repo.delete(tenantA, id)).toBe(true);
    expect(await repo.findById(tenantA, id)).toBeNull();
  });
});
