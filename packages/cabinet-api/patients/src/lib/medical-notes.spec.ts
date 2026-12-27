import {
  AuditRepository,
  tenants,
  users,
  type Db,
} from '@org/cabinet-api-data';
import { createTestDb } from '@org/cabinet-api-data/testing';
import { randomBytes, randomUUID } from 'node:crypto';
import { PatientCrypto } from './patient-crypto';
import { PatientsService } from './patients.service';

describe('changing only the medical notes', () => {
  let db: Db;
  let close: () => Promise<void>;
  let service: PatientsService;
  let actor: { tenantId: string; userId: string };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const [tenant] = await db
      .insert(tenants)
      .values({ name: 'Cabinet Test' })
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: 'doctor@example.com',
        role: 'owner',
      })
      .returning();
    actor = { tenantId: tenant.id, userId: user.id };
    service = new PatientsService(db, new PatientCrypto(randomBytes(32)));
  });

  afterAll(() => close());

  it('keeps the rest of the record and audits only real changes', async () => {
    const { id } = await service.create(actor, {
      lastName: 'Dinu',
      firstName: 'Ana',
      phone: '0712345678',
      email: 'ana@example.com',
      birthDate: '1990-01-01',
      address: null,
      medicalNotes: null,
    });
    const seen: (string | null)[] = [];
    expect(
      await service.changeMedicalNotes(actor, id, (notes) => {
        seen.push(notes);
        return 'Alergie la latex';
      }),
    ).toBe(true);
    expect(await service.changeMedicalNotes(actor, id, () => null)).toBe(true);
    expect(seen).toEqual([null]);
    const patient = await service.get(actor, id);
    expect(patient).toMatchObject({
      lastName: 'Dinu',
      phone: '0712345678',
      medicalNotes: 'Alergie la latex',
    });
    const history = await new AuditRepository(db).history(
      actor.tenantId,
      'patient',
      id,
    );
    expect(history.map((h) => h.action).sort()).toEqual([
      'create',
      'read',
      'update',
    ]);
    // Another practice never reaches the record.
    expect(
      await service.changeMedicalNotes(
        { ...actor, tenantId: randomUUID() },
        id,
        () => 'x',
      ),
    ).toBe(false);
  });
});
