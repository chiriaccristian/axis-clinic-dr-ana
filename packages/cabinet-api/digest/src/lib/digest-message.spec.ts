import { digestMessage } from './digest-message';

const item = {
  startsAt: new Date('2026-12-23T07:30:00.000Z'),
  endsAt: new Date('2026-12-23T08:15:00.000Z'),
  procedure: 'Extracție',
  line: 'surgery' as const,
  location: 'Clinica <Alfa>',
  address: 'Str. Exemplu 1',
  mapsUrl: 'https://maps.example.com/?a=1&b=2',
};

describe('digestMessage', () => {
  it('says so when the day is empty', () => {
    expect(digestMessage('miercuri, 23 decembrie', [])).toEqual({
      subject: 'Mâine, miercuri, 23 decembrie: nicio programare',
      text: 'Mâine nu ai programări.\n',
      html: '<p>Mâine nu ai programări.</p>',
    });
  });

  it('lists time, procedure and place, escaped in HTML', () => {
    const one = digestMessage('miercuri, 23 decembrie', [item]);
    expect(one.subject).toBe('Mâine, miercuri, 23 decembrie: o programare');
    expect(one.text).toContain('09:30–10:15  Extracție (chirurgie)');
    expect(one.text).toContain('   Clinica <Alfa>, Str. Exemplu 1');
    expect(one.text).toContain('   https://maps.example.com/?a=1&b=2');
    expect(one.html).toContain('Clinica &lt;Alfa&gt;');
    expect(one.html).toContain('href="https://maps.example.com/?a=1&amp;b=2"');
  });

  it('handles blocked time, aesthetics and missing address', () => {
    const two = digestMessage('joi', [
      { ...item, procedure: null, line: null, address: null, mapsUrl: null },
      { ...item, procedure: 'Acid "hialuronic"', line: 'aesthetic' },
    ]);
    expect(two.subject).toBe('Mâine, joi: 2 programări');
    expect(two.text).toContain('Timp rezervat\n   Clinica <Alfa>\n');
    expect(two.html).toContain(
      'Acid &quot;hialuronic&quot; <em>(estetică)</em>',
    );
  });
});
