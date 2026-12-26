import { nextDigestEvening } from './digest.model.js';

describe('nextDigestEvening', () => {
  // 26 Dec 2026, Bucharest is UTC+2.
  it('is tonight before 22:00', () => {
    expect(nextDigestEvening(new Date('2026-12-26T19:59:00Z'), null)).toBe(
      '2026-12-26',
    );
    expect(
      nextDigestEvening(new Date('2026-12-26T10:00:00Z'), '2026-12-26'),
    ).toBe('2026-12-26');
  });

  it('is tomorrow from 22:00 on', () => {
    expect(nextDigestEvening(new Date('2026-12-26T20:00:00Z'), null)).toBe(
      '2026-12-27',
    );
  });

  it("is tomorrow when tonight's e-mail already went", () => {
    expect(
      nextDigestEvening(new Date('2026-12-26T10:00:00Z'), '2026-12-27'),
    ).toBe('2026-12-27');
  });
});
