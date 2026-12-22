import {
  parseAppointmentInput,
  parseDateTime,
  parseRange,
} from './appointment.model.js';

const location = '00000000-0000-4000-8000-000000000001';
const procedure = '00000000-0000-4000-8000-000000000002';
const valid = {
  startsAt: '2026-12-23T09:30:00+02:00',
  durationMin: 45,
  locationId: location,
};

function code(input: Record<string, unknown>): string | null {
  const parsed = parseAppointmentInput({ ...valid, ...input });
  return parsed.ok ? null : parsed.code;
}

describe('parseDateTime', () => {
  it('needs a zone and returns UTC', () => {
    expect(parseDateTime('2026-12-23T09:30+02:00')).toBe(
      '2026-12-23T07:30:00.000Z',
    );
    expect(parseDateTime('2026-12-23T07:30:00.000Z')).toBe(
      '2026-12-23T07:30:00.000Z',
    );
    expect(parseDateTime('2026-12-23T09:30')).toBeNull();
    expect(parseDateTime('2026-13-45T09:30:00Z')).toBeNull();
    expect(parseDateTime(5)).toBeNull();
  });
});

describe('parseAppointmentInput', () => {
  it('fills the optional fields', () => {
    expect(parseAppointmentInput(valid)).toEqual({
      ok: true,
      value: {
        startsAt: '2026-12-23T07:30:00.000Z',
        durationMin: 45,
        locationId: location,
        procedureId: null,
        patientId: null,
        status: 'scheduled',
      },
    });
  });

  it('keeps a procedure, a patient and a status', () => {
    const parsed = parseAppointmentInput({
      ...valid,
      procedureId: procedure,
      patientId: procedure,
      status: 'done',
    });
    expect(parsed).toMatchObject({
      ok: true,
      value: { procedureId: procedure, patientId: procedure, status: 'done' },
    });
    expect(parseAppointmentInput({ ...valid, patientId: '' })).toMatchObject({
      value: { patientId: null },
    });
  });

  it('refuses each invalid field with its code', () => {
    expect(code({ startsAt: 'mâine' })).toBe('invalid_start');
    expect(code({ durationMin: 4 })).toBe('invalid_duration');
    expect(code({ locationId: 'x' })).toBe('invalid_location');
    expect(code({ procedureId: 'x' })).toBe('invalid_procedure');
    expect(code({ patientId: 7 })).toBe('invalid_patient');
    expect(code({ status: 'maybe' })).toBe('invalid_status');
  });
});

describe('parseRange', () => {
  it('accepts up to 62 days forward', () => {
    expect(
      parseRange('2026-12-22T00:00:00+02:00', '2026-12-29T00:00:00+02:00'),
    ).toEqual({
      ok: true,
      value: {
        from: '2026-12-21T22:00:00.000Z',
        to: '2026-12-28T22:00:00.000Z',
      },
    });
  });

  it('refuses a missing, reversed or too wide range', () => {
    const fails = (from: unknown, to: unknown) => !parseRange(from, to).ok;
    expect(fails(undefined, '2026-12-29T00:00:00Z')).toBe(true);
    expect(fails('2026-12-29T00:00:00Z', '2026-12-22T00:00:00Z')).toBe(true);
    expect(fails('2026-12-22T00:00:00Z', '2026-12-22T00:00:00Z')).toBe(true);
    expect(fails('2026-01-01T00:00:00Z', '2026-03-15T00:00:00Z')).toBe(true);
  });
});
