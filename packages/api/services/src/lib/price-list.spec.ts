import {
  parsePriceList,
  parsePriceToBani,
  planPriceListImport,
  serviceNameKey,
  validateServiceInput,
} from '@org/models';

describe('serviceNameKey', () => {
  it('ignores case, spacing and diacritics', () => {
    expect(serviceNameKey('CMC pe  Impl.')).toBe(
      serviceNameKey('Cmc pe impl.'),
    );
    expect(serviceNameKey('Zirc.full molar')).toBe(
      serviceNameKey('Zirc. full molar'),
    );
    expect(serviceNameKey('Proteză')).toBe(serviceNameKey('proteza'));
    expect(serviceNameKey('CMC')).not.toBe(serviceNameKey('CMC pe impl.'));
  });
});

describe('parsePriceToBani', () => {
  it.each([
    ['210', 21000],
    ['210,50', 21050],
    ['1500.0', 150000],
    ['1.500', 150000],
    ['1.500,25', 150025],
    ['6 500 lei', 650000],
    ['0', 0],
  ])('reads %s', (text, bani) => {
    expect(parsePriceToBani(text)).toBe(bani);
  });

  it.each(['', 'abc', '12,345', '-5', '1,2,3'])('refuses %s', (text) => {
    expect(parsePriceToBani(text)).toBeNull();
  });
});

describe('parsePriceList', () => {
  it('reads tab-separated lines copied from a spreadsheet', () => {
    const parsed = parsePriceList(
      [
        'Lista Preturi',
        'Model de studiu\t20',
        '',
        'Cmc\t180',
        'Zirc. full \t250',
        'CMC\t210',
        'Fatete- e.Max;400',
        'All on x provizoriu 1500',
      ].join('\n'),
    );
    expect(
      parsed.items.map(({ name, priceBani }) => [name, priceBani]),
    ).toEqual([
      ['Model de studiu', 2000],
      ['Zirc. full', 25000],
      ['CMC', 21000],
      ['Fatete- e.Max', 40000],
      ['All on x provizoriu', 150000],
    ]);
    expect(parsed.duplicates).toEqual([
      { line: 4, name: 'Cmc', priceBani: 18000, keptLine: 6 },
    ]);
    expect(parsed.issues).toEqual([
      { line: 1, text: 'Lista Preturi', reason: 'no_price' },
    ]);
  });
});

describe('planPriceListImport', () => {
  const catalog = [
    { id: '1', name: 'CMC', priceBani: 18000, active: true },
    { id: '2', name: 'Gutiere', priceBani: 15000, active: true },
    { id: '3', name: 'Lingura', priceBani: 4000, active: false },
  ];

  it('creates, updates and leaves alone', () => {
    const plan = planPriceListImport(catalog, [
      { name: 'cmc', priceBani: 21000 },
      { name: 'Gutiere', priceBani: 15000 },
      { name: 'Lingura', priceBani: 4000 },
      { name: 'Bara metal', priceBani: 30000 },
      { name: 'BARA METAL', priceBani: 32000 },
    ]);
    expect(plan.create).toEqual([{ name: 'BARA METAL', priceBani: 32000 }]);
    expect(plan.update.map((u) => [u.service.id, u.item.priceBani])).toEqual([
      ['1', 21000],
      ['3', 4000],
    ]);
    expect(plan.unchanged.map((s) => s.id)).toEqual(['2']);
  });
});

describe('validateServiceInput', () => {
  it('cleans text and requires a name unless partial', () => {
    expect(
      validateServiceInput({
        name: ' A  b ',
        description: ' ',
        priceBani: null,
      }),
    ).toEqual({
      ok: true,
      value: { name: 'A b', description: null, priceBani: null },
    });
    expect(validateServiceInput({})).toEqual({
      ok: false,
      error: 'invalid_name',
    });
    expect(validateServiceInput({ active: false }, { partial: true })).toEqual({
      ok: true,
      value: { active: false },
    });
    expect(validateServiceInput({ priceBani: -1 }, { partial: true })).toEqual({
      ok: false,
      error: 'invalid_price',
    });
  });
});
