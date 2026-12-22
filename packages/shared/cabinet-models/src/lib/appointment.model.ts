import type { PracticeLine } from './catalog.model.js';
import {
  asRecord,
  fail,
  isUuid,
  ok,
  wholeNumber,
  type Parsed,
} from './validation.js';

export const APPOINTMENT_STATUSES = [
  'scheduled',
  'done',
  'cancelled',
  'no_show',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/**
 * A slot in the agenda at one location. Patient and procedure are
 * optional, so time can also be blocked (an operating list, a meeting).
 */
export interface AppointmentInput {
  /** ISO date-time with zone, e.g. 2026-12-23T09:30:00.000Z. */
  startsAt: string;
  durationMin: number;
  locationId: string;
  procedureId: string | null;
  patientId: string | null;
  status: AppointmentStatus;
}

export interface Appointment {
  id: string;
  startsAt: string;
  endsAt: string;
  status: AppointmentStatus;
  location: { id: string; name: string; color: string };
  procedure: { id: string; name: string; line: PracticeLine } | null;
  patient: { id: string; lastName: string; firstName: string } | null;
}

/** 5 minutes to 12 hours, like a procedure. */
export const MAX_APPOINTMENT_MIN = 720;
/** The widest range one agenda request may ask for. */
export const MAX_RANGE_DAYS = 62;

const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** A date-time with an explicit zone, as an ISO string in UTC; else null. */
export function parseDateTime(value: unknown): string | null {
  if (typeof value !== 'string' || !ISO_DATE_TIME.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function optionalId(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  return isUuid(value) ? value : undefined;
}

export function parseAppointmentInput(
  input: unknown,
): Parsed<AppointmentInput> {
  const body = asRecord(input);
  const startsAt = parseDateTime(body['startsAt']);
  if (!startsAt) return fail('invalid_start');
  const durationMin = wholeNumber(body['durationMin'], 5, MAX_APPOINTMENT_MIN);
  if (durationMin === null) return fail('invalid_duration');
  const locationId = body['locationId'];
  if (!isUuid(locationId)) return fail('invalid_location');
  const procedureId = optionalId(body['procedureId']);
  if (procedureId === undefined) return fail('invalid_procedure');
  const patientId = optionalId(body['patientId']);
  if (patientId === undefined) return fail('invalid_patient');
  const status = body['status'] ?? 'scheduled';
  if (!APPOINTMENT_STATUSES.includes(status as AppointmentStatus))
    return fail('invalid_status');
  return ok({
    startsAt,
    durationMin,
    locationId,
    procedureId,
    patientId,
    status: status as AppointmentStatus,
  });
}

/** `from` < `to`, at most MAX_RANGE_DAYS apart. */
export function parseRange(
  from: unknown,
  to: unknown,
): Parsed<{ from: string; to: string }> {
  const start = parseDateTime(from);
  const end = parseDateTime(to);
  if (!start || !end) return fail('invalid_range');
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  if (days <= 0 || days > MAX_RANGE_DAYS) return fail('invalid_range');
  return ok({ from: start, to: end });
}
