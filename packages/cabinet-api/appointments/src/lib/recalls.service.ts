import {
  appointments,
  AuditRepository,
  procedures,
  type Db,
} from '@org/cabinet-api-data';
import type { Actor, PatientsService } from '@org/cabinet-api-patients';
import { recallDueOn, type Recall } from '@org/cabinet-models';
import { alias } from 'drizzle-orm/pg-core';
import { and, eq, gt, isNotNull, isNull, ne, notExists } from 'drizzle-orm';

/** The recall list holds at most this many patients. */
export const RECALL_LIMIT = 500;

const later = alias(appointments, 'later');

/**
 * Recalls follow from the agenda: a done visit for a procedure with a
 * recall interval is due again after that many days, until the patient
 * is booked again for the same procedure or the recall is dismissed.
 */
export class RecallsService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly patients: PatientsService,
  ) {
    this.audit = new AuditRepository(db);
  }

  private open(tenantId: string) {
    return and(
      eq(appointments.tenantId, tenantId),
      eq(appointments.status, 'done'),
      isNotNull(appointments.patientId),
      isNotNull(procedures.recallDays),
      isNull(appointments.recallDismissedAt),
      notExists(
        this.db
          .select({ id: later.id })
          .from(later)
          .where(
            and(
              eq(later.tenantId, appointments.tenantId),
              eq(later.patientId, appointments.patientId),
              eq(later.procedureId, appointments.procedureId),
              gt(later.startsAt, appointments.startsAt),
              ne(later.status, 'cancelled'),
            ),
          ),
      ),
    );
  }

  /** Open recalls, the earliest due first. */
  async list(tenantId: string): Promise<Recall[]> {
    const rows = await this.db
      .select({
        appointmentId: appointments.id,
        startsAt: appointments.startsAt,
        patientId: appointments.patientId,
        procedureId: procedures.id,
        procedureName: procedures.name,
        line: procedures.line,
        recallDays: procedures.recallDays,
      })
      .from(appointments)
      .innerJoin(procedures, eq(procedures.id, appointments.procedureId))
      .where(this.open(tenantId))
      .limit(RECALL_LIMIT);
    const names = await this.patients.names(
      tenantId,
      rows.map((row) => row.patientId as string),
    );
    return rows
      .flatMap((row): Recall[] => {
        const patient = names.get(row.patientId as string);
        if (!patient) return [];
        return [
          {
            appointmentId: row.appointmentId,
            dueOn: recallDueOn(row.startsAt, row.recallDays as number),
            lastVisitAt: row.startsAt.toISOString(),
            patient: {
              id: patient.id,
              lastName: patient.lastName,
              firstName: patient.firstName,
            },
            procedure: {
              id: row.procedureId,
              name: row.procedureName,
              line: row.line,
            },
          },
        ];
      })
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  }

  /**
   * How many open recalls are due on or before `day` (YYYY-MM-DD). Reads
   * no patient data: the evening e-mail shows only this count.
   */
  async dueCount(tenantId: string, day: string): Promise<number> {
    const rows = await this.db
      .select({
        startsAt: appointments.startsAt,
        recallDays: procedures.recallDays,
      })
      .from(appointments)
      .innerJoin(procedures, eq(procedures.id, appointments.procedureId))
      .where(this.open(tenantId));
    return rows.filter(
      (row) => recallDueOn(row.startsAt, row.recallDays as number) <= day,
    ).length;
  }

  /** Marks a recall dealt with. False when it is not an open recall. */
  async dismiss(actor: Actor, appointmentId: string): Promise<boolean> {
    const [open] = await this.db
      .select({ id: appointments.id })
      .from(appointments)
      .innerJoin(procedures, eq(procedures.id, appointments.procedureId))
      .where(
        and(this.open(actor.tenantId), eq(appointments.id, appointmentId)),
      );
    if (!open) return false;
    await this.db
      .update(appointments)
      .set({ recallDismissedAt: new Date() })
      .where(
        and(
          eq(appointments.tenantId, actor.tenantId),
          eq(appointments.id, appointmentId),
        ),
      );
    await this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action: 'update',
      entityType: 'appointment',
      entityId: appointmentId,
    });
    return true;
  }
}
