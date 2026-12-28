import {
  EMPTY_PRACTICE_PROFILE,
  type ConsentDocument,
} from '@org/cabinet-models';
import { copyMessage } from './copy.service';

const document = {
  createdAt: '2026-12-26T08:00:00.000Z',
  signedAt: '2026-12-26T08:30:00.000Z',
  completedAt: '2026-12-26T09:00:00.000Z',
} as ConsentDocument;

const practice = {
  ...EMPTY_PRACTICE_PROFILE,
  legalName: 'CABINET EXEMPLU S.R.L.',
  phone: '0700 000 000',
  doctorName: 'Dr. Maria Exemplu',
  brandName: 'Clinica Exemplu by Dr. Maria',
  contactEmail: 'contact@example.com',
  signOffName: 'Dr. Maria',
};

describe('copyMessage', () => {
  it('writes the thank-you e-mail from the practice profile', () => {
    const message = copyMessage(document, practice, 'Ioana');
    expect(message.subject).toBe(
      'Documentele vizitei din 26.12.2026 · Clinica Exemplu by Dr. Maria',
    );
    expect(message.text).toBe(
      [
        'Clinica Exemplu by Dr. Maria',
        'Bună ziua, Ioana,\nVă mulțumim pentru încrederea acordată!',
        'În urma vizitei dumneavoastră din 26.12.2026, vă transmitem în atașament următoarele documente:',
        '* Formularele de consimțământ semnate\n* Fișa post-procedură și recomandările de îngrijire',
        'Vă recomandăm să păstrați aceste documente și să consultați cu atenție recomandările primite.\nDacă aveți întrebări sau nelămuriri, vă stăm cu drag la dispoziție.',
        '0700 000 000\ncontact@example.com',
        'Cu drag,\nDr. Maria\nClinica Exemplu by Dr. Maria',
        '---',
        'Acest mesaj a fost generat automat și conține informații confidențiale, destinate exclusiv persoanei căreia îi este adresat. Dacă l-ați primit din eroare, vă rugăm să ne anunțați și să îl ștergeți.',
        'CABINET EXEMPLU S.R.L.',
      ].join('\n\n'),
    );
    // The brand as a header: the name big, "by …" under it.
    expect(message.html).toContain('Clinica Exemplu</div>');
    expect(message.html).toContain('>by Dr. Maria</div>');
    expect(message.html).toContain(
      '<li>Formularele de consimțământ semnate</li>',
    );
    expect(message.files).toEqual({
      consent: 'consimtamant-26.12.2026.pdf',
      post: 'fisa-post-procedura-26.12.2026.pdf',
      recommendations: 'recomandari-26.12.2026.pdf',
    });
    // The form's own sheet, when it has one, is listed third.
    expect(copyMessage(document, practice, 'Ioana', true).text).toContain(
      'îngrijire\n* Fișa cu recomandări după procedură\n\n',
    );
  });

  it('leaves out what the profile does not have, and escapes the rest', () => {
    const bare = copyMessage(
      { ...document, completedAt: null, signedAt: null },
      EMPTY_PRACTICE_PROFILE,
      null,
    );
    expect(bare.subject).toBe('Documentele vizitei din 26.12.2026');
    expect(bare.text.startsWith('Bună ziua,\n')).toBe(true);
    expect(bare.text).toContain('Cu drag,\n\n---');
    expect(bare.html).not.toContain('text-align:center');

    const plain = copyMessage(
      document,
      {
        ...EMPTY_PRACTICE_PROFILE,
        legalName: 'Cabinet <A & B>',
        doctorName: 'Dr. Maria Exemplu',
      },
      'Ana "Maria"',
    );
    // The company stands in for the brand, the doctor for the sign-off.
    expect(plain.subject).toBe(
      'Documentele vizitei din 26.12.2026 · Cabinet <A & B>',
    );
    expect(plain.text).toContain('Cu drag,\nDr. Maria Exemplu\n\n');
    expect(plain.html).toContain('Cabinet &lt;A &amp; B&gt;</div>');
    expect(plain.html).not.toContain('font-style:italic');
    expect(plain.html).toContain('Bună ziua, Ana &quot;Maria&quot;,');

    // A company name that holds "BY" is not split like a brand.
    const company = copyMessage(
      document,
      { ...EMPTY_PRACTICE_PROFILE, legalName: 'CABINET X BY DR Y S.R.L.' },
      null,
    );
    expect(company.html).toContain('>CABINET X BY DR Y S.R.L.</div>');
    expect(company.html).not.toContain('font-style:italic');
  });
});
