import {
  ForbiddenError,
  isUuid,
  resolveTenantId,
  type SessionUser,
} from '@org/api-auth';
import {
  AuditRepository,
  DoctorsRepository,
  MediaRepository,
  NotFoundError,
  ServicesRepository,
  ValidationError,
  WorksRepository,
  type AuditAction,
  type Db,
  type MediaStorage,
  type WorkItemValues,
  type WorkRecord,
} from '@org/api-data';
import {
  WORK_MAX_TECHNICIANS,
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
 * laboratory they name) record and edit works. Technicians read them, record
 * new ones at catalog prices, move them along (status) and put themselves on
 * or off a work. Every change is written to the audit log.
 */
export class WorkRegister {
  constructor(
    private readonly db: Db,
    private readonly today: () => string = () =>
      new Date().toISOString().slice(0, 10),
    /** Where the work's photos and PDFs live; null when not configured. */
    private readonly storage: MediaStorage | null = null,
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
    const tenantId = await resolveTenantId(this.db, actor, tenantParam);
    const input =
      actor.role === 'technician'
        ? technicianInput(checked(body))
        : checked(body);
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

  /**
   * Puts the signed-in person on a work, after the people already on it,
   * even when someone else is working on it. At most three per work.
   */
  async join(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
  ): Promise<WorkRecord> {
    const tenantId = await this.teamTenant(actor, tenantParam);
    if (!isUuid(id)) throw new NotFoundError('work');
    await this.db.transaction(async (tx) => {
      const repo = new WorksRepository(tx);
      const current = await repo.lockTechnicians(tenantId, id);
      if (!current) throw new NotFoundError('work');
      if (current.some((t) => t.userId === actor.id)) return;
      if (current.length >= WORK_MAX_TECHNICIANS)
        throw new ValidationError('work_team_full');
      const position = Math.max(-1, ...current.map((t) => t.position)) + 1;
      await repo.addTechnician(tenantId, id, actor.id, position);
      await new AuditRepository(tx).record(
        auditEntry(tenantId, actor, 'update', id),
      );
    });
    return this.reload(tenantId, id);
  }

  /** Takes the signed-in person off a work; the others stay. */
  async leave(
    actor: SessionUser,
    tenantParam: unknown,
    id: string,
  ): Promise<WorkRecord> {
    const tenantId = await this.teamTenant(actor, tenantParam);
    if (!isUuid(id)) throw new NotFoundError('work');
    await this.db.transaction(async (tx) => {
      const repo = new WorksRepository(tx);
      const current = await repo.lockTechnicians(tenantId, id);
      if (!current) throw new NotFoundError('work');
      if (!current.some((t) => t.userId === actor.id)) return;
      await repo.removeTechnician(tenantId, id, actor.id);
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
    // The work's files go with it: rows are marked deleted in the same
    // transaction, the objects are removed once it has committed.
    const files = await this.db.transaction(async (tx) => {
      const removed = await new MediaRepository(tx).markDeletedForWork(
        tenantId,
        id,
      );
      if (!(await new WorksRepository(tx).delete(tenantId, id)))
        throw new NotFoundError('work');
      const audit = new AuditRepository(tx);
      await audit.record(auditEntry(tenantId, actor, 'delete', id));
      for (const file of removed)
        await audit.record({
          ...auditEntry(tenantId, actor, 'delete', file.id),
          entityType: 'media_file',
        });
      return removed;
    });
    await this.removeObjects(files.map((f) => f.objectKey));
  }

  /**
   * Best effort: a failure leaves an orphan object in the private bucket
   * (its row is already marked deleted), never a visible file.
   */
  private async removeObjects(objectKeys: string[]): Promise<void> {
    const storage = this.storage;
    if (!storage || objectKeys.length === 0) return;
    const results = await Promise.allSettled(
      objectKeys.map((key) => storage.delete(key)),
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0)
      console.error('[ error ] work files left in storage:', failed);
  }

  /** Only people of the laboratory can be on its works, not a super admin. */
  private async teamTenant(
    actor: SessionUser,
    tenantParam: unknown,
  ): Promise<string> {
    if (actor.role === 'super_admin') throw new ForbiddenError();
    return resolveTenantId(this.db, actor, tenantParam);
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

/**
 * Prices are the manager's: a work a technician records takes the catalog
 * prices, no adjustment, and starts unpaid.
 */
function technicianInput(input: CleanWorkInput): CleanWorkInput {
  return {
    ...input,
    items: input.items.map((item) => ({ ...item, unitPriceBani: null })),
    adjustmentBani: 0,
    adjustmentReason: null,
    paymentStatus: 'unpaid',
  };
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
