import { recallDueOn } from './recall.model.js';

describe('recallDueOn', () => {
  it('counts days from the Bucharest date of the visit', () => {
    expect(recallDueOn('2026-12-15T07:00:00.000Z', 7)).toBe('2026-12-22');
    // 23:30 UTC on 31 Dec is already 1 Jan in Bucharest.
    expect(recallDueOn(new Date('2026-12-31T23:30:00.000Z'), 120)).toBe(
      '2027-05-01',
    );
  });
});
