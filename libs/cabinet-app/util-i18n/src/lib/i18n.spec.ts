import {
  errorMessage,
  formatDate,
  formatMoney,
  formatMonth,
  formatShortDate,
  formatTime,
  hasMessage,
  t,
} from './i18n';
import { ro } from './ro';

describe('t', () => {
  it('returns the Romanian text for a key', () => {
    expect(t('nav.patients')).toBe('Pacienți');
  });

  it('fills placeholders and leaves missing ones in place', () => {
    expect(t('agenda.editAt', { time: '09:30' })).toBe(
      'Editează programarea de la 09:30',
    );
    expect(t('agenda.editAt')).toBe('Editează programarea de la {time}');
  });
});

describe('hasMessage', () => {
  it('recognises API error codes that have a text', () => {
    expect(hasMessage('error.not_found')).toBe(true);
    expect(hasMessage('error.something_new')).toBe(false);
  });
});

describe('errorMessage', () => {
  it('uses the text of a known code and a generic text otherwise', () => {
    expect(errorMessage('not_found')).toBe(ro['error.not_found']);
    expect(errorMessage('something_new')).toBe(ro['error.generic']);
  });
});

describe('formatDate and formatTime', () => {
  // 21:30 UTC on 31 December is already 1 January in Bucharest (UTC+2).
  const lateEvening = '2026-12-31T22:30:00Z';

  it('shows the Bucharest calendar day', () => {
    expect(formatDate(lateEvening)).toContain('1 ianuarie 2027');
    expect(formatDate(new Date(lateEvening), 'UTC')).toContain(
      '31 decembrie 2026',
    );
  });

  it('shows 24-hour Bucharest time, including summer time', () => {
    expect(formatTime(lateEvening)).toBe('00:30');
    expect(formatTime('2026-07-01T06:05:00Z')).toBe('09:05');
    expect(formatTime(new Date('2026-07-01T06:05:00Z'), 'UTC')).toBe('06:05');
  });
});

describe('formatMoney', () => {
  it('formats bani as lei', () => {
    expect(formatMoney(12550).replace(/\s/g, ' ')).toBe('125,50 RON');
  });
});

describe('formatMonth and formatShortDate', () => {
  it('names a month and a short day in Romanian', () => {
    expect(formatMonth('2026-12')).toBe('decembrie 2026');
    expect(formatMonth('2027-01')).toBe('ianuarie 2027');
    // 22:30 UTC on 31 Dec is already 1 Jan in Bucharest.
    expect(formatShortDate('2026-12-31T22:30:00Z')).toBe('1 ian.');
  });
});
