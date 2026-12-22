import {
  addDays,
  dateKey,
  minutesBetween,
  range,
  timeKey,
  toUtcIso,
  weekStart,
} from './zoned-time.js';

describe('zoned time (Bucharest)', () => {
  it('turns local date and time into UTC, winter and summer', () => {
    expect(toUtcIso('2026-12-23', '09:30')).toBe('2026-12-23T07:30:00.000Z');
    expect(toUtcIso('2026-07-01', '09:30')).toBe('2026-07-01T06:30:00.000Z');
  });

  it('handles the days the clocks change', () => {
    // 29 March 2026: 03:00 becomes 04:00; 25 October: 04:00 becomes 03:00.
    expect(toUtcIso('2026-03-29', '00:00')).toBe('2026-03-28T22:00:00.000Z');
    expect(toUtcIso('2026-03-29', '05:00')).toBe('2026-03-29T02:00:00.000Z');
    expect(toUtcIso('2026-10-25', '05:00')).toBe('2026-10-25T03:00:00.000Z');
    const day = range('2026-03-29', 1);
    expect(minutesBetween(day.from, day.to)).toBe(23 * 60);
  });

  it('reads the local date and time of an instant', () => {
    expect(dateKey('2026-12-22T22:30:00.000Z')).toBe('2026-12-23');
    expect(timeKey('2026-12-22T22:30:00.000Z')).toBe('00:30');
    expect(timeKey(new Date('2026-07-01T06:05:00.000Z'))).toBe('09:05');
  });

  it('moves by days and finds the Monday', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(weekStart('2026-12-23')).toBe('2026-12-21');
    expect(weekStart('2026-12-27')).toBe('2026-12-21');
    expect(weekStart('2026-12-21')).toBe('2026-12-21');
  });

  it('builds a range of whole days', () => {
    expect(range('2026-12-21', 7)).toEqual({
      from: '2026-12-20T22:00:00.000Z',
      to: '2026-12-27T22:00:00.000Z',
    });
  });
});
