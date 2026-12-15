import { isUuid, resolveTenantId, type SessionUser } from '@org/api-auth';
import {
  DoctorsRepository,
  NotFoundError,
  ValidationError,
  type Db,
  type Doctor,
} from '@org/api-data';
import {
  DOCTOR_LIST_MAX_ITEMS,
  DOCTOR_NAME_MAX,
  cleanDoctorName,
  doctorNameKey,
  planDoctorListImport,
  validateDoctorInput,
  type DoctorInput,
  type DoctorListImportResult,
} from '@org/models';

/**
 * The laboratory's clients. Managers edit their own laboratory's list,
 * technicians read it and may add a doctor (when a work comes from a new
 * client) but not change one, and a super admin works on the laboratory
 * they name.
 */
export class DoctorDirectory {
  constructor(private readonly db: Db) {}

  async list(
    actor: SessionUser,
    tenantParam: unknown,
    options: { includeInactive?: boolean } = {},
  ): Promise<Doctor[]> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    const includeInactive =
      options.includeInactive === true && actor.role !== 'technician';
    return new DoctorsRepository(this.db).list(tenantId, { includeInactive });
  }

  async create(
    actor: SessionUser,
    tenantParam: unknown,
    body: unknown,
  ): Promise<Doctor> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    const input = checked(validateDoctorInput(body));
    const repo = new DoctorsRepository(this.db);
    await this.assertNameFree(repo, tenantId, input.name ?? '');
    return repo.create(tenantId, {
      name: input.name ?? '',
      clinic: input.clinic ?? null,
      city: input.city ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      notes: input.notes ?? null,
    });
  }

  async update(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
    body: unknown,
  ): Promise<Doctor> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam, 'edit');
    if (!isUuid(id)) throw new NotFoundError('doctor');
    const patch = checked(validateDoctorInput(body, { partial: true }));
    const repo = new DoctorsRepository(this.db);
    if (patch.name !== undefined)
      await this.assertNameFree(repo, tenantId, patch.name, id);
    const updated = await repo.update(tenantId, id, patch);
    if (!updated) throw new NotFoundError('doctor');
    return updated;
  }

  /**
   * Adds the names the laboratory does not have yet (matched case and
   * spacing aside) and makes known inactive ones active again. One
   * transaction.
   */
  async importNames(
    actor: SessionUser,
    tenantParam: unknown,
    body: unknown,
  ): Promise<DoctorListImportResult> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam, 'edit');
    const names = readNames(body);
    return this.db.transaction(async (tx) => {
      const repo = new DoctorsRepository(tx);
      const known = await repo.list(tenantId, { includeInactive: true });
      const plan = planDoctorListImport(known, names);
      for (const name of plan.create) await repo.create(tenantId, { name });
      for (const doctor of plan.existing)
        if (!doctor.active)
          await repo.update(tenantId, doctor.id, { active: true });
      return { created: plan.create.length, existing: plan.existing.length };
    });
  }

  private async assertNameFree(
    repo: DoctorsRepository,
    tenantId: string,
    name: string,
    exceptId?: string,
  ): Promise<void> {
    const key = doctorNameKey(name);
    const known = await repo.list(tenantId, { includeInactive: true });
    if (known.some((d) => d.id !== exceptId && doctorNameKey(d.name) === key))
      throw new ValidationError('duplicate_doctor');
  }
}

function checked(
  result: ReturnType<typeof validateDoctorInput>,
): Partial<DoctorInput> {
  if (!result.ok) throw new ValidationError(result.error);
  return result.value;
}

function readNames(body: unknown): string[] {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)['names']
      : undefined;
  if (!Array.isArray(raw) || raw.length === 0)
    throw new ValidationError('invalid_names');
  if (raw.length > DOCTOR_LIST_MAX_ITEMS)
    throw new ValidationError('too_many_items');
  return raw.map((entry: unknown) => {
    const name = typeof entry === 'string' ? cleanDoctorName(entry) : '';
    if (name === '' || name.length > DOCTOR_NAME_MAX)
      throw new ValidationError('invalid_names');
    return name;
  });
}
