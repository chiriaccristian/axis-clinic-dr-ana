import { isUuid, resolveTenantId, type SessionUser } from '@org/api-auth';
import {
  AuditRepository,
  DoctorsRepository,
  NotFoundError,
  ServicesRepository,
  ValidationError,
  WorksRepository,
  type AuditAction,
  type Db,
  type WorkItemValues,
  type WorkRecord,
} from '@org/api-data';
import {
  WORK_PRICE_MAX_BANI,
  WORK_STATUSES,
  monthRange,
  summarizeWorks,
  validateWorkInput,
  workTotalBani,
  type CleanWorkInput,
  type WorkMonthSummary,
  type WorkStatus,
  type WorkTeamMember,
} from '@org/models';

/**
 * The laboratory's work register. Managers (and a super admin, on the
 * laboratory they name) record and edit works; technicians read them and move
 * them along (status only). Every change is written to the audit log.
 */
export class WorkRegister {
  constructor(
    private readonly db: Db,
    private readonly today: () => string = () =>
      new Date().toISOString().slice(0, 10),
  ) {}

  async listMonth(
    actor: SessionUser,
    tenantParam: unknown,
    query: { month: unknown; doctorId: unknown },
  ): Promise<{ works: WorkRecord[]; summary: WorkMonthSummary }> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    const range = monthRange(query.month);
    if (!range) throw new ValidationError('invalid_month');
    let doctorId: string | undefined;
    if (query.doctorId !== undefined && query.doctorId !== '') {
      if (typeof query.doctorId !== 'string' || !isUuid(query.doctorId))
        throw new ValidationError('invalid_doctor');
      doctorId = query.doctorId;
    }
    const works = await new WorksRepository(this.db).listReceived(
      tenantId,
      range,
      { doctorId },
    );
    return { works, summary: summarizeWorks(works) };
  }

  async get(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
  ): Promise<WorkRecord> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    const work = isUuid(id)
      ? await new WorksRepository(this.db).findById(tenantId, id)
      : null;
    if (!work) throw new NotFoundError('work');
    await this.audit(tenantId, actor, 'read', id);
    return work;
  }

  async team(
    actor: SessionUser,
    tenantParam: unknown,
  ): Promise<WorkTeamMember[]> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    return new WorksRepository(this.db).listTeam(tenantId);
  }

  async create(
    actor: SessionUser,
    tenantParam: unknown,
    body: unknown,
  ): Promise<WorkRecord> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam, 'edit');
    const input = checked(body);
    const id = await this.db.transaction(async (tx) => {
      const values = await prepare(tx, tenantId, input, this.today());
      const workId = await new WorksRepository(tx).create(tenantId, values);
      await new AuditRepository(tx).record(
        auditEntry(tenantId, actor, 'create', workId),
      );
      return workId;
    });
    return this.reload(tenantId, id);
  }

  async update(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
    body: unknown,
  ): Promise<WorkRecord> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam, 'edit');
    if (!isUuid(id)) throw new NotFoundError('work');
    const input = checked(body);
    await this.db.transaction(async (tx) => {
      const repo = new WorksRepository(tx);
      const current = await repo.findById(tenantId, id);
      if (!current) throw new NotFoundError('work');
      const values = await prepare(tx, tenantId, input, this.today(), current);
      await repo.replace(tenantId, id, values);
      await new AuditRepository(tx).record(
        auditEntry(tenantId, actor, 'update', id),
      );
    });
    return this.reload(tenantId, id);
  }

  /** Technicians may do this: move a work to its next stage. */
  async setStatus(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
    body: unknown,
  ): Promise<WorkRecord> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    if (!isUuid(id)) throw new NotFoundError('work');
    const status =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>)['status']
        : undefined;
    if (!WORK_STATUSES.includes(status as WorkStatus))
      throw new ValidationError('invalid_status');
    await this.db.transaction(async (tx) => {
      const repo = new WorksRepository(tx);
      const current = await repo.findById(tenantId, id);
      if (!current) throw new NotFoundError('work');
      await repo.setStatus(tenantId, id, {
        status: status as WorkStatus,
        // Moving a work back from delivered clears its delivery date.
        deliveredOn:
          status === 'delivered' ? (current.deliveredOn ?? this.today()) : null,
      });
      await new AuditRepository(tx).record(
        auditEntry(tenantId, actor, 'update', id),
      );
    });
    return this.reload(tenantId, id);
  }

  async delete(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
  ): Promise<void> {
    const tenantId = await resolveTenantId(this.db, actor, tenantParam, 'edit');
    if (!isUuid(id)) throw new NotFoundError('work');
    await this.db.transaction(async (tx) => {
      if (!(await new WorksRepository(tx).delete(tenantId, id)))
        throw new NotFoundError('work');
      await new AuditRepository(tx).record(
        auditEntry(tenantId, actor, 'delete', id),
      );
    });
  }

  private async reload(tenantId: string, id: string): Promise<WorkRecord> {
    const work = await new WorksRepository(this.db).findById(tenantId, id);
    if (!work) throw new NotFoundError('work');
    return work;
  }

  private async audit(
    tenantId: string,
    actor: SessionUser,
    action: AuditAction,
    id: string,
  ): Promise<void> {
    await new AuditRepository(this.db).record(
      auditEntry(tenantId, actor, action, id),
    );
  }
}

function auditEntry(
  tenantId: string,
  actor: SessionUser,
  action: AuditAction,
  entityId: string,
) {
  return {
    tenantId,
    actorId: actor.id,
    action,
    entityType: 'work' as const,
    entityId,
  };
}

function checked(body: unknown): CleanWorkInput {
  const result = validateWorkInput(body);
  if (!result.ok) throw new ValidationError(result.error);
  return result.value;
}

/** A delivered work gets today's date unless it already has one. */
function deliveredOn(
  status: WorkStatus,
  current: string | null,
  today: string,
): string | null {
  if (status === 'delivered') return current ?? today;
  return current;
}

/**
 * Checks that the doctor, services and technicians belong to the laboratory
 * and fills in missing prices from the catalog. On an update, lines that keep
 * their service also keep their saved name, so renaming a service later does
 * not rewrite old works.
 */
async function prepare(
  db: Db,
  tenantId: string,
  input: CleanWorkInput,
  today: string,
  current?: WorkRecord,
) {
  const doctor = await new DoctorsRepository(db).findById(
    tenantId,
    input.doctorId,
  );
  // An inactive doctor can stay on an old work but gets no new ones.
  if (!doctor || (!doctor.active && current?.doctorId !== doctor.id))
    throw new ValidationError('invalid_doctor');

  const catalog = new ServicesRepository(db);
  const savedNames = new Map(
    (current?.items ?? []).map((i) => [i.serviceId, i.serviceName]),
  );
  const items: WorkItemValues[] = [];
  for (const item of input.items) {
    const service = await catalog.findById(tenantId, item.serviceId);
    if (!service) throw new ValidationError('invalid_work_items');
    const known = savedNames.get(service.id);
    if (!service.active && known === undefined)
      throw new ValidationError('invalid_work_items');
    const unitPriceBani = item.unitPriceBani ?? service.priceBani;
    if (unitPriceBani === null) throw new ValidationError('price_required');
    items.push({
      serviceId: service.id,
      serviceName: known ?? service.name,
      quantity: item.quantity,
      unitPriceBani,
    });
  }

  const team = new Set(
    (await new WorksRepository(db).listTeam(tenantId)).map((m) => m.id),
  );
  const kept = new Set(current?.technicians.map((t) => t.userId) ?? []);
  if (input.technicianIds.some((id) => !team.has(id) && !kept.has(id)))
    throw new ValidationError('invalid_technicians');

  const totalBani = workTotalBani(items, input.adjustmentBani);
  if (totalBani < 0 || totalBani > WORK_PRICE_MAX_BANI * 10)
    throw new ValidationError('invalid_total');

  return {
    doctorId: doctor.id,
    patientName: input.patientName,
    receivedOn: input.receivedOn,
    dueOn: input.dueOn,
    deliveredOn: deliveredOn(input.status, input.deliveredOn, today),
    shade: input.shade,
    status: input.status,
    paymentStatus: input.paymentStatus,
    adjustmentBani: input.adjustmentBani,
    adjustmentReason: input.adjustmentReason,
    totalBani,
    notes: input.notes,
    items,
    technicianIds: input.technicianIds,
  };
}
