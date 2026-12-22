import { appointmentsApi } from '@org/cabinet-app-data-access';
import { t, type MessageKey } from '@org/cabinet-app-util-i18n';
import {
  APPOINTMENT_STATUSES,
  dateKey,
  minutesBetween,
  timeKey,
  toUtcIso,
  parseAppointmentInput,
  type Appointment,
  type AppointmentStatus,
  type Location,
  type Procedure,
} from '@org/cabinet-models';
import { useState, type FormEvent } from 'react';
import { PatientPicker, type PickedPatient } from './patient-picker';
import {
  codeOf,
  ErrorNote,
  Field,
  inputClass,
  primaryButton,
  secondaryButton,
} from './shared';

export const statusLabel = (status: AppointmentStatus) =>
  t(`agenda.status.${status}` as MessageKey);

/** What a new appointment starts with when booked from a recall. */
export interface AppointmentPreset {
  patient: PickedPatient;
  procedureId: string;
}

/**
 * New appointment (`appointment` null, on `date`, from `preset` when
 * given) or an edit. Inactive
 * locations and procedures are offered only when the appointment uses them.
 */
export function AppointmentForm({
  appointment,
  date,
  locations,
  procedures,
  preset,
  onDone,
  searchDelayMs,
}: {
  appointment: Appointment | null;
  preset?: AppointmentPreset;
  date: string;
  locations: Location[];
  procedures: Procedure[];
  onDone: (saved: boolean) => void;
  searchDelayMs?: number;
}) {
  const usable = <T extends { id: string; active: boolean }>(
    items: T[],
    current?: string,
  ) => items.filter((item) => item.active || item.id === current);
  const locationChoices = usable(locations, appointment?.location.id);
  const procedureChoices = usable(
    procedures,
    appointment?.procedure?.id ?? preset?.procedureId,
  );
  const presetProcedure = preset
    ? procedures.find((p) => p.id === preset.procedureId)
    : undefined;

  const [day, setDay] = useState(
    appointment ? dateKey(appointment.startsAt) : date,
  );
  const [time, setTime] = useState(
    appointment ? timeKey(appointment.startsAt) : '09:00',
  );
  const [duration, setDuration] = useState(
    String(
      appointment
        ? minutesBetween(appointment.startsAt, appointment.endsAt)
        : (presetProcedure?.durationMin ?? 30),
    ),
  );
  const [locationId, setLocationId] = useState(
    appointment?.location.id ?? locationChoices[0]?.id ?? '',
  );
  const [procedureId, setProcedureId] = useState(
    appointment?.procedure?.id ?? preset?.procedureId ?? '',
  );
  const [patient, setPatient] = useState<PickedPatient | null>(
    appointment?.patient ?? preset?.patient ?? null,
  );
  const [status, setStatus] = useState<AppointmentStatus>(
    appointment?.status ?? 'scheduled',
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function pickProcedure(id: string) {
    setProcedureId(id);
    // A new appointment takes the procedure's usual length.
    const procedure = procedures.find((p) => p.id === id);
    if (procedure && !appointment) setDuration(String(procedure.durationMin));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const startsAt =
      /^\d{4}-\d{2}-\d{2}$/.test(day) && /^\d{2}:\d{2}$/.test(time)
        ? toUtcIso(day, time)
        : '';
    const parsed = parseAppointmentInput({
      startsAt,
      durationMin: /^\d+$/.test(duration) ? Number(duration) : null,
      locationId,
      procedureId,
      patientId: patient?.id ?? null,
      status,
    });
    if (!parsed.ok) return setError(parsed.code);
    setSaving(true);
    setError(null);
    (appointment
      ? appointmentsApi.update(appointment.id, parsed.value)
      : appointmentsApi.create(parsed.value)
    ).then(
      () => onDone(true),
      (err: unknown) => {
        setSaving(false);
        setError(codeOf(err));
      },
    );
  }

  const title = appointment ? t('agenda.edit') : t('agenda.add');
  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={title}
      className="space-y-4 rounded-2xl border border-wine bg-ivory p-4"
    >
      <h2 className="font-serif text-[24px] text-wine">{title}</h2>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label={t('agenda.field.date')}>
          <input
            type="date"
            className={inputClass}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </Field>
        <Field label={t('agenda.field.time')}>
          <input
            type="time"
            className={inputClass}
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </Field>
        <Field label={t('agenda.field.duration')}>
          <input
            inputMode="numeric"
            className={inputClass}
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </Field>
      </div>
      <Field label={t('agenda.field.location')}>
        <select
          className={inputClass}
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
        >
          {locationChoices.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('agenda.field.procedure')}>
        <select
          className={inputClass}
          value={procedureId}
          onChange={(e) => pickProcedure(e.target.value)}
        >
          <option value="">{t('agenda.noProcedure')}</option>
          {procedureChoices.map((procedure) => (
            <option key={procedure.id} value={procedure.id}>
              {procedure.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="text-[15px] font-medium text-ink">
        {t('agenda.field.patient')}
        <PatientPicker
          value={patient}
          onChange={setPatient}
          delayMs={searchDelayMs}
        />
      </div>
      {appointment && (
        <Field label={t('agenda.field.status')}>
          <select
            className={inputClass}
            value={status}
            onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
          >
            {APPOINTMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <ErrorNote code={error} />
      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={saving}
          className={`${primaryButton} flex-1 sm:flex-none`}
        >
          {saving ? t('agenda.saving') : t('agenda.save')}
        </button>
        <button
          type="button"
          onClick={() => onDone(false)}
          className={`${secondaryButton} min-h-[48px] flex-1 sm:flex-none`}
        >
          {t('agenda.cancel')}
        </button>
      </div>
    </form>
  );
}
