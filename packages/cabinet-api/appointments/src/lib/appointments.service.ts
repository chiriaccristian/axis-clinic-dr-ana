import { HttpError } from '@org/cabinet-api-core';
import {
  appointments,
  AuditRepository,
  locations,
  procedures,
  type Db,
} from '@org/cabinet-api-data';
import type { Actor, PatientsService } from '@org/cabinet-api-patients';
import type { Appointment, AppointmentInput } from '@org/cabinet-models';
import { and, asc, desc, eq, gt, lt, sql } from 'drizzle-orm';

const columns = {
  id: appointments.id,
  startsAt: appointments.startsAt,
  endsAt: appointments.endsAt,
  status: appointments.status,
  patientId: appointments.patientId,
  locationId: locations.id,
  locationName: locations.name,
  locationColor: locations.color,
  procedureId: procedures.id,
  procedureName: procedures.name,
  procedureLine: procedures.line,
};

/** The history on a patient record shows at most this many visits. */
export const HISTORY_LIMIT = 200;

/**
 * The practice's agenda. Every query filters by the practice, and a
 * location, procedure or patient from another practice is refused.
 */
export class AppointmentsService {
  private readonly audit: AuditRepository;

  constructor(
    private readonly db: Db,
    private readonly patients: PatientsService,
  ) {
    this.audit = new AuditRepository(db);
  }

  private select(tenantId: string) {
    return this.db
      .select(columns)
      .from(appointments)
      .innerJoin(locations, eq(locations.id, appointments.locationId))
      .leftJoin(procedures, eq(procedures.id, appointments.procedureId))
      .where(eq(appointments.tenantId, tenantId))
      .$dynamic();
  }

  private async toAppointments(
    tenantId: string,
    rows: Awaited<ReturnType<AppointmentsService['select']>>,
  ): Promise<Appointment[]> {
    const names = await this.patients.names(
      tenantId,
      rows.flatMap((row) => (row.patientId ? [row.patientId] : [])),
    );
    return rows.map((row) => {
      const patient = row.patientId ? names.get(row.patientId) : undefined;
      return {
        id: row.id,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        status: row.status,
        location: {
          id: row.locationId,
          name: row.locationName,
          color: row.locationColor,
        },
        procedure:
          row.procedureId && row.procedureName && row.procedureLine
            ? {
                id: row.procedureId,
                name: row.procedureName,
                line: row.procedureLine,
              }
            : null,
        patient: patient
          ? {
              id: patient.id,
              lastName: patient.lastName,
              firstName: patient.firstName,
            }
          : null,
      };
    });
  }

  /** Appointments that overlap [from, to), earliest first. */
  async list(
    tenantId: string,
    from: string,
    to: string,
  ): Promise<Appointment[]> {
    const rows = await this.select(tenantId)
      .where(
        and(
          eq(appointments.tenantId, tenantId),
          lt(appointments.startsAt, new Date(to)),
          gt(appointments.endsAt, new Date(from)),
        ),
      )
      .orderBy(asc(appointments.startsAt));
    return this.toAppointments(tenantId, rows);
  }

  /**
   * One patient's appointments, newest first: the history shown on the
   * record. Null when the patient is not in this practice.
   */
  async forPatient(
    tenantId: string,
    patientId: string,
  ): Promise<Appointment[] | null> {
    if (!(await this.patients.exists(tenantId, patientId))) return null;
    const rows = await this.select(tenantId)
      .where(
        and(
          eq(appointments.tenantId, tenantId),
          eq(appointments.patientId, patientId),
        ),
      )
      .orderBy(desc(appointments.startsAt))
      .limit(HISTORY_LIMIT);
    return this.toAppointments(tenantId, rows);
  }

  private async get(tenantId: string, id: string): Promise<Appointment> {
    const rows = await this.select(tenantId).where(
      and(eq(appointments.tenantId, tenantId), eq(appointments.id, id)),
    );
    const [appointment] = await this.toAppointments(tenantId, rows);
    return appointment;
  }

  private async checkReferences(tenantId: string, input: AppointmentInput) {
    const [location] = await this.db
      .select({ id: locations.id })
      .from(locations)
      .where(
        and(
          eq(locations.tenantId, tenantId),
          eq(locations.id, input.locationId),
        ),
      );
    if (!location)
      throw new HttpError(400, 'invalid_location', 'Unknown location');
    if (input.procedureId) {
      const [procedure] = await this.db
        .select({ id: procedures.id })
        .from(procedures)
        .where(
          and(
            eq(procedures.tenantId, tenantId),
            eq(procedures.id, input.procedureId),
          ),
        );
      if (!procedure)
        throw new HttpError(400, 'invalid_procedure', 'Unknown procedure');
    }
    if (
      input.patientId &&
      !(await this.patients.exists(tenantId, input.patientId))
    )
      throw new HttpError(400, 'invalid_patient', 'Unknown patient');
  }

  private values(input: AppointmentInput) {
    const startsAt = new Date(input.startsAt);
    return {
      locationId: input.locationId,
      procedureId: input.procedureId,
      patientId: input.patientId,
      startsAt,
      endsAt: new Date(startsAt.getTime() + input.durationMin * 60_000),
      status: input.status,
    };
  }

  async create(actor: Actor, input: AppointmentInput): Promise<Appointment> {
    await this.checkReferences(actor.tenantId, input);
    const [row] = await this.db
      .insert(appointments)
      .values({
        ...this.values(input),
        tenantId: actor.tenantId,
        createdBy: actor.userId,
      })
      .returning({ id: appointments.id });
    await this.record(actor, 'create', row.id);
    return this.get(actor.tenantId, row.id);
  }

  /** Null when the appointment is not in this practice. */
  async update(
    actor: Actor,
    id: string,
    input: AppointmentInput,
  ): Promise<Appointment | null> {
    await this.checkReferences(actor.tenantId, input);
    const [row] = await this.db
      .update(appointments)
      .set({ ...this.values(input), updatedAt: sql`now()` })
      .where(
        and(eq(appointments.tenantId, actor.tenantId), eq(appointments.id, id)),
      )
      .returning({ id: appointments.id });
    if (!row) return null;
    await this.record(actor, 'update', id);
    return this.get(actor.tenantId, id);
  }

  private record(actor: Actor, action: 'create' | 'update', id: string) {
    return this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.userId,
      action,
      entityType: 'appointment',
      entityId: id,
    });
  }
}
