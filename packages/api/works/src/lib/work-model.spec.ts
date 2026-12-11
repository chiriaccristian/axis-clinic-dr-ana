import {
  isIsoDate,
  monthRange,
  shiftMonth,
  summarizeWorks,
  validateWorkInput,
  workTotalBani,
} from '@org/models';

describe('work model', () => {
  it('reads dates and months', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('29.02.2028')).toBe(false);
    expect(monthRange('2026-02')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(monthRange('2026-2')).toBeNull();
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });

  it('adds up items, adjustment and payments', () => {
    expect(
      workTotalBani(
        [
          { quantity: 3, unitPriceBani: 30000 },
          { quantity: 1, unitPriceBani: 5000 },
        ],
        -5000,
      ),
    ).toBe(90000);
    expect(
      summarizeWorks([
        { totalBani: 100, paymentStatus: 'paid' },
        { totalBani: 250, paymentStatus: 'unpaid' },
      ]),
    ).toEqual({ count: 2, totalBani: 350, paidBani: 100, unpaidBani: 250 });
  });

  it('cleans a valid work', () => {
    const result = validateWorkInput({
      doctorId: '00000000-0000-4000-8000-000000000001',
      patientName: '  Pacient   Fictiv ',
      receivedOn: '2026-12-01',
      dueOn: '',
      shade: ' b2 ',
      items: [
        {
          serviceId: '00000000-0000-4000-8000-000000000002',
          quantity: 2,
        },
      ],
    });
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        patientName: 'Pacient Fictiv',
        dueOn: null,
        shade: 'B2',
        status: 'received',
        paymentStatus: 'unpaid',
        technicianIds: [],
        adjustmentBani: 0,
        items: [expect.objectContaining({ unitPriceBani: null })],
      }),
    });
  });

  it('refuses more than three technicians', () => {
    const ids = [1, 2, 3, 4].map(
      (n) => `00000000-0000-4000-8000-00000000000${n}`,
    );
    expect(
      validateWorkInput({
        doctorId: ids[0],
        receivedOn: '2026-12-01',
        items: [{ serviceId: ids[0], quantity: 1 }],
        technicianIds: ids,
      }),
    ).toEqual({ ok: false, error: 'invalid_technicians' });
  });
});
