import {
  DEFAULT_LOCATION_COLOR,
  parseLocationInput,
  parseProcedureInput,
} from './catalog.model.js';
import { asRecord, isUuid } from './validation.js';

describe('parseLocationInput', () => {
  it('trims text, fills defaults and lowercases the colour', () => {
    expect(parseLocationInput({ name: '  Clinica Test  ' })).toEqual({
      ok: true,
      value: {
        name: 'Clinica Test',
        address: null,
        mapsUrl: null,
        color: DEFAULT_LOCATION_COLOR,
        active: true,
      },
    });
    expect(
      parseLocationInput({
        name: 'Clinica Test',
        address: ' Str. Exemplu 1 ',
        mapsUrl: 'https://maps.google.com/?q=1',
        color: '#AABBCC',
        active: false,
      }),
    ).toEqual({
      ok: true,
      value: {
        name: 'Clinica Test',
        address: 'Str. Exemplu 1',
        mapsUrl: 'https://maps.google.com/?q=1',
        color: '#aabbcc',
        active: false,
      },
    });
  });

  it('treats an empty address or link as none', () => {
    const parsed = parseLocationInput({ name: 'X', address: ' ', mapsUrl: '' });
    expect(parsed).toMatchObject({ value: { address: null, mapsUrl: null } });
  });

  it.each([
    [null, 'invalid_name'],
    [{ name: '' }, 'invalid_name'],
    [{ name: 'x'.repeat(121) }, 'invalid_name'],
    [{ name: 'X', address: 5 }, 'invalid_address'],
    [{ name: 'X', address: 'a'.repeat(301) }, 'invalid_address'],
    [{ name: 'X', mapsUrl: 'http://maps.example' }, 'invalid_maps_url'],
    [{ name: 'X', mapsUrl: 'not a link' }, 'invalid_maps_url'],
    [{ name: 'X', mapsUrl: 3 }, 'invalid_maps_url'],
    [{ name: 'X', color: 'red' }, 'invalid_color'],
    [{ name: 'X', color: 1 }, 'invalid_color'],
    [{ name: 'X', active: 'yes' }, 'invalid_active'],
  ])('refuses %j with %s', (input, code) => {
    expect(parseLocationInput(input)).toEqual({ ok: false, code });
  });
});

describe('parseProcedureInput', () => {
  const valid = {
    name: ' Toxină botulinică ',
    line: 'aesthetic',
    durationMin: 30,
  };

  it('reads a procedure with optional price and recall', () => {
    expect(parseProcedureInput(valid)).toEqual({
      ok: true,
      value: {
        name: 'Toxină botulinică',
        line: 'aesthetic',
        durationMin: 30,
        priceBani: null,
        recallDays: null,
        active: true,
      },
    });
    expect(
      parseProcedureInput({
        ...valid,
        line: 'surgery',
        priceBani: 150000,
        recallDays: 7,
        active: false,
      }),
    ).toMatchObject({
      value: {
        line: 'surgery',
        priceBani: 150000,
        recallDays: 7,
        active: false,
      },
    });
  });

  it.each([
    [{ ...valid, name: ' ' }, 'invalid_name'],
    [{ ...valid, line: 'dental' }, 'invalid_line'],
    [{ ...valid, durationMin: 4 }, 'invalid_duration'],
    [{ ...valid, durationMin: 30.5 }, 'invalid_duration'],
    [{ ...valid, durationMin: '30' }, 'invalid_duration'],
    [{ ...valid, priceBani: -1 }, 'invalid_price'],
    [{ ...valid, recallDays: 0 }, 'invalid_recall'],
    [{ ...valid, active: 1 }, 'invalid_active'],
  ])('refuses %j with %s', (input, code) => {
    expect(parseProcedureInput(input)).toEqual({ ok: false, code });
  });
});

describe('validation helpers', () => {
  it('reads only plain objects as records', () => {
    expect(asRecord([1])).toEqual({});
    expect(asRecord('x')).toEqual({});
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });

  it('recognises UUIDs', () => {
    expect(isUuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(isUuid('nope')).toBe(false);
    expect(isUuid(1)).toBe(false);
  });
});
