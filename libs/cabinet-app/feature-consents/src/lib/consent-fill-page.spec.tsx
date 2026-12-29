import { SessionProvider } from '@org/cabinet-app-data-access';
import {
  EMPTY_PRACTICE_PROFILE,
  parseConsentTemplateBody,
  type ConsentDocument,
} from '@org/cabinet-models';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ConsentFillPage } from './consent-fill-page';

const fetchMock = vi.fn<typeof fetch>();
const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const fail = (code: string, status = 409) =>
  json(status, { error: { code, message: 'x' } });

const PNG = 'data:image/png;base64,iVBORw0KGgo';

/** A fictional form: doctor plan, patient decision, a post sheet. */
function body() {
  const parsed = parseConsentTemplateBody({
    sections: [
      {
        id: 'consimtamant',
        title: 'Consimțământ',
        intro: 'Citiți cu atenție',
        blocks: [
          { type: 'provider', id: 'furnizor' },
          { type: 'text', id: 'risc', title: 'Riscuri', text: 'Pot apărea.' },
          { type: 'text', id: 'nota', title: null, text: 'Fără titlu.' },
          {
            type: 'field',
            id: 'nume',
            label: 'Pacient',
            by: 'patient',
            stage: 'before',
          },
          {
            type: 'field',
            id: 'plan',
            label: 'Plan',
            by: 'doctor',
            stage: 'before',
            multiline: true,
            required: true,
          },
          {
            type: 'choice',
            id: 'decizie',
            label: 'Decizia',
            by: 'patient',
            stage: 'before',
            required: true,
            options: [
              { id: 'acord', label: 'Accept' },
              { id: 'refuz', label: 'Refuz', refuses: true },
            ],
          },
          {
            type: 'field',
            id: 'cod',
            label: 'Cod fișier/dosar',
            by: 'doctor',
            stage: 'before',
            prefill: 'document.code',
          },
          {
            type: 'signature',
            id: 'semn-p',
            label: 'Semnătura pacientului',
            by: 'patient',
            stage: 'before',
          },
          {
            type: 'signature',
            id: 'semn-m',
            label: 'Semnătura medicului',
            by: 'doctor',
            stage: 'before',
          },
        ],
      },
      {
        id: 'istoric',
        title: 'Istoric medical',
        intro: null,
        blocks: [
          {
            type: 'choice',
            id: 'alergii',
            label: 'Alergii',
            by: 'patient',
            stage: 'before',
            required: true,
            options: [
              { id: 'da', label: 'DA' },
              { id: 'nu', label: 'NU' },
            ],
          },
        ],
      },
      {
        id: 'post',
        title: 'După procedură',
        intro: null,
        blocks: [
          {
            type: 'field',
            id: 'lot',
            label: 'Lot',
            by: 'doctor',
            stage: 'after',
            required: true,
          },
          {
            type: 'multi',
            id: 'zone',
            label: 'Zone',
            by: 'doctor',
            stage: 'after',
            options: [
              { id: 'frunte', label: 'frunte' },
              { id: 'glabela', label: 'glabelă' },
            ],
          },
          {
            type: 'signature',
            id: 'post-p',
            label: 'Am primit recomandările',
            by: 'patient',
            stage: 'after',
          },
          {
            type: 'signature',
            id: 'post-m',
            label: 'Medicul',
            by: 'doctor',
            stage: 'after',
          },
        ],
      },
    ],
  });
  if (!parsed.ok) throw new Error(parsed.code);
  return parsed.value;
}

function newDocument(
  overrides: Partial<ConsentDocument> = {},
): ConsentDocument {
  return {
    id: 'd1',
    code: 'P0042-03',
    patientId: 'p1',
    templateId: 't1',
    templateName: 'Toxină botulinică',
    version: 3,
    sha256: 'a'.repeat(64),
    status: 'draft',
    body: body(),
    answers: { nume: 'Popescu Ioana', cod: 'P0042-03' },
    signatures: [],
    createdAt: '2026-12-27T09:00:00Z',
    signedAt: null,
    completedAt: null,
    copyEmail: null,
    copySentAt: null,
    ...overrides,
  };
}

/** A small stand-in for the API: keeps one document and moves its status. */
function server(
  start: ConsentDocument,
  options: { role?: 'owner' | 'admin'; refuse?: string[] } = {},
) {
  let doc = structuredClone(start);
  const refuse = [...(options.refuse ?? [])];
  const calls: { key: string; body: unknown }[] = [];
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`;
    const sent: unknown = init?.body
      ? JSON.parse(String(init.body))
      : undefined;
    calls.push({ key, body: sent });
    if (key === 'GET /api/auth/me')
      return json(200, {
        data: {
          id: 'u1',
          tenantId: 'x',
          role: options.role ?? 'owner',
          email: 'medic@example.test',
          name: null,
        },
      });
    if (key === 'GET /api/settings/practice')
      return json(200, {
        data: {
          ...EMPTY_PRACTICE_PROFILE,
          legalName: 'Cabinet Exemplu S.R.L.',
          taxId: 'RO1',
          doctorName: 'Dr. Exemplu',
          doctorTitle: 'medic specialist',
        },
      });
    const next = refuse[0];
    if (next && key.startsWith(next.split(' ').slice(0, 2).join(' '))) {
      refuse.shift();
      return fail(next.split(' ')[2]);
    }
    if (key === 'GET /api/consents/d1') return json(200, { data: doc });
    if (key === 'GET /api/patients/p1')
      return json(200, { data: { id: 'p1', email: 'pacient@example.test' } });
    if (key === 'PUT /api/consents/d1/copy') {
      doc = { ...doc, copyEmail: (sent as { email: string | null }).email };
      return json(200, { data: doc });
    }
    if (key === 'POST /api/consents/d1/copy/send') {
      doc = { ...doc, copySentAt: '2026-12-27T11:00:00Z' };
      return json(200, { data: doc });
    }
    if (key === 'DELETE /api/consents/d1') return json(204, undefined);
    if (key === 'PUT /api/consents/d1/answers') {
      const { answers } = sent as { answers: Record<string, string> };
      doc = { ...doc, answers: { ...doc.answers, ...answers } };
      return json(200, { data: doc });
    }
    if (
      key === 'POST /api/consents/d1/signatures' ||
      key === 'POST /api/consents/d1/doctor-signature'
    ) {
      const blockId =
        (sent as { blockId?: string } | undefined)?.blockId ??
        (doc.status === 'draft' ? 'semn-m' : 'post-m');
      doc = {
        ...doc,
        signatures: [
          ...doc.signatures,
          {
            blockId,
            role: blockId.endsWith('-p') ? 'patient' : 'doctor',
            signedAt: '2026-12-27T10:15:00Z',
          },
        ],
      };
      const done = (ids: string[]) =>
        ids.every((id) => doc.signatures.some((s) => s.blockId === id));
      if (doc.status === 'draft' && done(['semn-p', 'semn-m']))
        doc = {
          ...doc,
          status: doc.answers['decizie'] === 'refuz' ? 'refused' : 'signed',
          signedAt: '2026-12-27T10:15:00Z',
        };
      if (doc.status === 'signed' && done(['post-p', 'post-m']))
        doc.status = 'completed';
      if (doc.status === 'completed' && doc.copyEmail)
        doc.copySentAt = '2026-12-27T11:00:00Z';
      return json(201, { data: doc });
    }
    throw new Error(`unexpected ${key}`);
  });
  return calls;
}

function renderIt() {
  const router = createMemoryRouter(
    [
      { path: '/consents/:id', element: <ConsentFillPage /> },
      { path: '/patients/:id', element: <p>fișa pacientului</p> },
    ],
    { initialEntries: ['/consents/d1'] },
  );
  render(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
  );
  return router;
}

/** A stroke on a pad; jsdom cannot draw, so the PNG is faked. */
function draw(name: string) {
  vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({
    scale: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  const pad = screen.getByRole('img', { name });
  fireEvent.pointerDown(pad);
  fireEvent.pointerUp(pad);
}

const button = (name: string) =>
  screen.getByRole('button', { name }) as HTMLButtonElement;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(PNG);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Leaves the pause between the steps. */
async function resume() {
  fireEvent.click(await screen.findByText('Continuă cu fișa post procedură'));
  fireEvent.click(button('Da, continui'));
}

const signedPatient = {
  blockId: 'semn-p',
  role: 'patient' as const,
  signedAt: '2026-12-27T10:00:00Z',
};

describe('ConsentFillPage', () => {
  it('goes page by page, the doctor signs once per step, then the post sheet', async () => {
    const calls = server(newDocument());
    renderIt();

    // Page 1: the consent. Next waits for the page's answers and signature.
    expect(await screen.findByText('Toxină botulinică')).toBeTruthy();
    expect(screen.getByText(/versiunea 3 · pagina 1 din 2/)).toBeTruthy();
    expect(screen.getByText('Furnizor: Cabinet Exemplu S.R.L.')).toBeTruthy();
    expect(
      screen.getByText('Medic: Dr. Exemplu, medic specialist'),
    ).toBeTruthy();
    expect(screen.getByText('Fără titlu.')).toBeTruthy();
    expect(screen.getByText(/semnează medicul la final/)).toBeTruthy();
    expect(screen.queryByText('Dă tableta pacientului')).toBeNull();
    expect(button('Înapoi').disabled).toBe(true);
    expect(button('Următorul').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('note').textContent).toBe('De completat: Decizia');
    // The file code is generated: shown in a box nobody can type in.
    const code = screen.getByLabelText<HTMLInputElement>('Cod fișier/dosar');
    expect(code.value).toBe('P0042-03');
    expect(code.readOnly).toBe(true);
    const plan = screen.getByLabelText(/^Plan/);
    fireEvent.change(plan, { target: { value: 'Glabelă, 20 U' } });
    fireEvent.blur(plan);
    fireEvent.click(screen.getByLabelText('Accept'));
    draw('Semnează aici: Semnătura pacientului');
    await waitFor(() => expect(button('Semnează').disabled).toBe(false));
    fireEvent.click(button('Semnează'));
    expect(await screen.findByText(/Semnat la 12:15/)).toBeTruthy();
    expect((screen.getByLabelText('Accept') as HTMLInputElement).disabled).toBe(
      true,
    );
    // The doctor's own field stays open until she signs.
    expect((screen.getByLabelText(/^Plan/) as HTMLInputElement).disabled).toBe(
      false,
    );

    // Page 2, the last of step 1: the history, then the doctor's signature.
    fireEvent.click(button('Următorul'));
    expect(screen.getByText('Istoric medical')).toBeTruthy();
    expect(screen.getByText(/pagina 2 din 2/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Următorul' })).toBeNull();
    // One count only: the page's note, not again by her signature.
    expect(screen.getAllByText('De completat: Alergii')).toHaveLength(1);
    fireEvent.click(screen.getByLabelText(/Am verificat formularele/));
    // Dimmed but tappable: it marks the missing answer and focuses it.
    const apply = button('Aplică semnătura mea');
    expect(apply.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(apply);
    expect(
      screen
        .getByRole('group', { name: /Alergii/ })
        .getAttribute('aria-invalid'),
    ).toBe('true');
    expect(window.document.activeElement).toBe(screen.getByLabelText('DA'));
    expect(calls.some((c) => c.key.includes('doctor-signature'))).toBe(false);
    fireEvent.click(button('Înapoi'));
    expect(screen.getByText(/pagina 1 din 2/)).toBeTruthy();
    fireEvent.click(button('Următorul'));
    fireEvent.click(screen.getByLabelText('NU'));
    fireEvent.click(screen.getByLabelText(/Am verificat formularele/));
    fireEvent.click(button('Aplică semnătura mea'));

    // The pause while the procedure is done, with the consent's PDF,
    // shown over the page and closed with Închide (no new tab).
    expect(await screen.findByText('Procedură în curs')).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toMatch(
      /^Semnat la 12:15 · acum \d+ (h \d+ )?min$/,
    );
    fireEvent.click(button('Deschide PDF-ul semnat'));
    expect(
      screen.getByTitle('Consimțământ semnat (PDF)').getAttribute('src'),
    ).toBe('/api/consents/d1/pdf');
    fireEvent.click(button('Închide'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Procedură în curs')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Închide, revin mai târziu' })
        .getAttribute('href'),
    ).toBe('/patients/p1');
    fireEvent.click(button('Continuă cu fișa post procedură'));
    fireEvent.click(button('Nu încă'));
    expect(screen.queryByText('Procedura s-a încheiat?')).toBeNull();
    fireEvent.click(button('Continuă cu fișa post procedură'));
    expect(screen.getByText('Procedura s-a încheiat?')).toBeTruthy();
    fireEvent.click(button('Da, continui'));

    // Step 2: the post sheet, with the consent's PDF ready.
    expect(await screen.findByText('După procedură')).toBeTruthy();
    expect(
      screen.getByText(/Fișa de după procedură · pagina 1 din 1/),
    ).toBeTruthy();
    fireEvent.click(button('Deschide PDF-ul semnat'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('După procedură')).toBeTruthy();
    expect(screen.queryByText('Renunță la formular')).toBeNull();
    const lot = screen.getByLabelText(/^Lot/);
    fireEvent.change(lot, { target: { value: 'L-123' } });
    fireEvent.blur(lot);
    fireEvent.click(screen.getByLabelText('frunte'));
    fireEvent.click(screen.getByLabelText('glabelă'));
    fireEvent.click(screen.getByLabelText('frunte'));
    // The copy is wanted from the start, to the record's address.
    const want = screen.getByLabelText(
      /Doresc să primesc pe e-mail/,
    ) as HTMLInputElement;
    expect(want.checked).toBe(true);
    const address = screen.getByLabelText(
      'Adresa de e-mail',
    ) as HTMLInputElement;
    expect(address.value).toBe('pacient@example.test');
    fireEvent.change(address, { target: { value: 'alt@example.test' } });
    expect(
      screen.getByText('Pacientul semnează primul, pe fiecare pagină.'),
    ).toBeTruthy();
    draw('Semnează aici: Am primit recomandările');
    await waitFor(() => expect(button('Semnează').disabled).toBe(false));
    fireEvent.click(button('Semnează'));
    fireEvent.click(await screen.findByLabelText(/Am verificat formularele/));
    fireEvent.click(button('Aplică semnătura mea'));
    expect(
      await screen.findByText('Formularul este complet și semnat.'),
    ).toBeTruthy();
    expect(
      screen.getByText(/Copia a fost trimisă la alt@example.test/),
    ).toBeTruthy();

    const sent = calls
      .filter((c) => c.key.startsWith('PUT') || c.key.startsWith('POST'))
      .map((c) => [c.key.split(' ')[1].split('/').pop(), c.body]);
    expect(sent).toEqual([
      ['answers', { stage: 'before', answers: { plan: 'Glabelă, 20 U' } }],
      ['answers', { stage: 'before', answers: { decizie: 'acord' } }],
      ['signatures', { blockId: 'semn-p', image: PNG }],
      ['answers', { stage: 'before', answers: { alergii: 'nu' } }],
      ['doctor-signature', undefined],
      ['answers', { stage: 'after', answers: { lot: 'L-123' } }],
      ['answers', { stage: 'after', answers: { zone: ['frunte'] } }],
      ['answers', { stage: 'after', answers: { zone: ['frunte', 'glabela'] } }],
      ['answers', { stage: 'after', answers: { zone: ['glabela'] } }],
      ['copy', { email: 'alt@example.test' }],
      ['signatures', { blockId: 'post-p', image: PNG }],
      ['doctor-signature', undefined],
    ]);
  });

  it('Următorul stays tappable: it highlights what is missing and focuses it', async () => {
    const calls = server(newDocument());
    renderIt();
    await screen.findByText('Toxină botulinică');
    const decision = screen.getByRole('group', { name: /Decizia/ });
    expect(decision.getAttribute('aria-invalid')).toBeNull();

    fireEvent.click(button('Următorul'));
    // Still on page 1, the decision marked and the cursor on its first option.
    expect(screen.getByText(/pagina 1 din 2/)).toBeTruthy();
    expect(decision.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Alege un răspuns.')).toBeTruthy();
    expect(window.document.activeElement).toBe(screen.getByLabelText('Accept'));
    expect(
      screen.getByText('Semnează aici înainte de a merge mai departe.'),
    ).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/Am evidențiat/);
    // The patient's own optional field is not marked.
    expect(
      screen.getByLabelText('Pacient').getAttribute('aria-invalid'),
    ).toBeNull();

    // Signing before answering only points at the answer again.
    draw('Semnează aici: Semnătura pacientului');
    await waitFor(() => expect(button('Semnează').disabled).toBe(false));
    fireEvent.click(button('Semnează'));
    expect(calls.some((c) => c.key.includes('/signatures'))).toBe(false);

    // Answering clears the mark at once; the signature is still asked.
    fireEvent.click(screen.getByLabelText('Accept'));
    expect(decision.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByText('Alege un răspuns.')).toBeNull();
    fireEvent.click(button('Semnează'));
    expect(await screen.findByText(/Semnat la 12:15/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Următorul').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(button('Următorul'));
    expect(screen.getByText(/pagina 2 din 2/)).toBeTruthy();
  });

  it('marks a missing text answer the same way', async () => {
    const many = body();
    many.sections[0].blocks.push({
      type: 'field',
      id: 'q1',
      label: 'Întrebarea 1',
      by: 'patient',
      stage: 'before',
      multiline: true,
      required: true,
      prefill: null,
      defaultValue: null,
      toMedicalNotes: false,
      showIf: null,
    });
    const calls = server(newDocument({ body: many }));
    renderIt();
    await screen.findByText('Toxină botulinică');
    fireEvent.click(screen.getByLabelText('Accept'));
    await waitFor(() =>
      expect(calls.some((c) => c.key.includes('/answers'))).toBe(true),
    );
    fireEvent.click(button('Următorul'));
    const box = screen.getByLabelText(/Întrebarea 1/);
    expect(box.getAttribute('aria-invalid')).toBe('true');
    expect(window.document.activeElement).toBe(box);
    expect(
      window.document.getElementById(box.getAttribute('aria-describedby') ?? '')
        ?.textContent,
    ).toBe('Completează acest câmp.');
    fireEvent.change(box, { target: { value: 'Nu' } });
    expect(box.getAttribute('aria-invalid')).toBeNull();
  });

  it('Aplică semnătura mea opens the page of a missing answer, then asks for the tick', async () => {
    const calls = server(
      newDocument({
        answers: { nume: 'Popescu Ioana', cod: 'P0042-03', decizie: 'acord' },
        signatures: [signedPatient],
      }),
    );
    renderIt();
    await screen.findByText('Toxină botulinică');
    fireEvent.click(button('Următorul'));
    fireEvent.click(screen.getByLabelText('NU'));
    // Only her plan, on page 1, is missing: named here, as it is not above.
    expect(screen.getByText('De completat: Plan')).toBeTruthy();
    fireEvent.click(button('Aplică semnătura mea'));
    expect(screen.getByText(/pagina 1 din 2/)).toBeTruthy();
    const plan = screen.getByLabelText(/^Plan/);
    await waitFor(() => expect(window.document.activeElement).toBe(plan));
    expect(plan.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toMatch(/Am evidențiat/);
    fireEvent.change(plan, { target: { value: 'Buza superioară, 1 ml' } });
    fireEvent.blur(plan);
    expect(plan.getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    // Back on the last page, a tap without the tick marks the tick.
    fireEvent.click(button('Următorul'));
    fireEvent.click(button('Aplică semnătura mea'));
    const tick = screen.getByLabelText(/Am verificat formularele/);
    expect(tick.getAttribute('aria-invalid')).toBe('true');
    expect(window.document.activeElement).toBe(tick);
    expect(
      screen.getByText('Bifează confirmarea înainte de a semna.'),
    ).toBeTruthy();
    expect(calls.some((c) => c.key.includes('doctor-signature'))).toBe(false);
    fireEvent.click(tick);
    expect(tick.getAttribute('aria-invalid')).toBeNull();
    expect(
      button('Aplică semnătura mea').getAttribute('aria-disabled'),
    ).toBeNull();
    fireEvent.click(button('Aplică semnătura mea'));
    await waitFor(() =>
      expect(calls.some((c) => c.key.includes('doctor-signature'))).toBe(true),
    );
  });

  it('counts the missing answers when there are many', async () => {
    const many = body();
    const section = many.sections[0];
    for (const n of [1, 2, 3])
      section.blocks.push({
        type: 'field',
        id: `q${n}`,
        label: `Întrebarea ${n}`,
        by: 'patient',
        stage: 'before',
        multiline: false,
        required: true,
        prefill: null,
        defaultValue: null,
        toMedicalNotes: false,
        showIf: null,
      });
    server(newDocument({ body: many }));
    renderIt();
    expect((await screen.findByRole('note')).textContent).toMatch(
      /Mai sunt 4 întrebări obligatorii/,
    );
  });

  it('shows the details under an answer only while it is picked', async () => {
    const withDetails = body();
    withDetails.sections[0].blocks.push({
      type: 'field',
      id: 'decizie-detalii',
      label: 'Detalii de la medic',
      by: 'doctor',
      stage: 'before',
      multiline: true,
      required: false,
      prefill: null,
      defaultValue: null,
      toMedicalNotes: true,
      showIf: { block: 'decizie', option: 'acord' },
    });
    server(newDocument({ body: withDetails }));
    renderIt();
    expect(await screen.findByText('Toxină botulinică')).toBeTruthy();
    expect(screen.queryByLabelText('Detalii de la medic')).toBeNull();
    fireEvent.click(screen.getByLabelText('Accept'));
    expect(screen.getByLabelText('Detalii de la medic')).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Refuz/));
    expect(screen.queryByLabelText('Detalii de la medic')).toBeNull();
  });

  it('ends at refused: the PDF, no post sheet and no copy', async () => {
    server(
      newDocument({
        answers: { decizie: 'refuz', plan: 'x', alergii: 'nu' },
        signatures: [signedPatient],
      }),
    );
    renderIt();
    fireEvent.click(await screen.findByText('Următorul'));
    fireEvent.click(screen.getByLabelText(/Am verificat formularele/));
    fireEvent.click(button('Aplică semnătura mea'));
    expect(
      await screen.findByText(/Pacientul a refuzat procedura/),
    ).toBeTruthy();
    expect(button('Deschide PDF-ul semnat')).toBeTruthy();
    expect(screen.queryByText(/fișa post procedură \(PDF\)/)).toBeNull();
    expect(screen.queryByText('Copie pe e-mail')).toBeNull();
  });

  it('sends the copy later from a completed form', async () => {
    server(newDocument({ status: 'completed', answers: { decizie: 'acord' } }));
    renderIt();
    expect(
      await screen.findByText('Pacientul nu a cerut o copie pe e-mail.'),
    ).toBeTruthy();
    fireEvent.click(button('Deschide fișa post procedură (PDF)'));
    expect(
      screen.getByTitle('Fișă post procedură (PDF)').getAttribute('src'),
    ).toBe('/api/consents/d1/pdf?part=post');
    expect(
      screen.getByRole('link', { name: 'Descarcă' }).getAttribute('href'),
    ).toBe('/api/consents/d1/pdf?part=post');
    fireEvent.click(button('Închide'));
    const address = screen.getByLabelText('Adresa de e-mail');
    fireEvent.change(address, { target: { value: '' } });
    expect(button('Trimite copia').disabled).toBe(true);
    fireEvent.change(address, { target: { value: 'p@example.test' } });
    fireEvent.click(button('Trimite copia'));
    expect(
      await screen.findByText(/Copia a fost trimisă la p@example.test/),
    ).toBeTruthy();
  });

  it('says when the copy could not be sent', async () => {
    server(
      newDocument({
        status: 'completed',
        copyEmail: 'p@example.test',
        answers: { decizie: 'acord' },
      }),
      {
        refuse: [
          'GET /api/patients/p1 internal_error',
          'POST /api/consents/d1/copy/send copy_send_failed',
        ],
      },
    );
    renderIt();
    expect(await screen.findByText('Copia nu a plecat încă.')).toBeTruthy();
    fireEvent.click(button('Trimite copia'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Copia nu a putut fi trimisă. Încearcă din nou.',
    );
  });

  it('on the post sheet, an unticked copy sends no address; a bad one stops the signature', async () => {
    const calls = server(
      newDocument({
        status: 'signed',
        answers: { decizie: 'acord', lot: 'L-1' },
        signatures: [signedPatient],
      }),
      { refuse: ['PUT /api/consents/d1/copy invalid_email'] },
    );
    renderIt();
    await resume();
    await screen.findByText('După procedură');
    draw('Semnează aici: Am primit recomandările');
    await waitFor(() => expect(button('Semnează').disabled).toBe(false));
    fireEvent.click(button('Semnează'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Adresa de e-mail nu este validă.',
    );
    fireEvent.click(screen.getByLabelText(/Doresc să primesc pe e-mail/));
    expect(screen.queryByLabelText('Adresa de e-mail')).toBeNull();
    fireEvent.click(button('Semnează'));
    expect(await screen.findByText(/Semnat la 12:15/)).toBeTruthy();
    expect(
      calls.filter((c) => c.key.endsWith('/copy')).map((c) => c.body),
    ).toEqual([{ email: 'pacient@example.test' }, { email: null }]);
  });

  it('pauses between the steps: time counted up, the screen kept on', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request },
    });
    let tick: () => void = () => undefined;
    vi.spyOn(window, 'setInterval').mockImplementation(((fn: () => void) => {
      tick = fn;
      return 1;
    }) as typeof window.setInterval);
    const started = new Date(Date.now() - 95 * 60_000).toISOString();
    server(
      newDocument({
        status: 'signed',
        signedAt: started,
        signatures: [signedPatient],
      }),
    );
    const router = renderIt();
    expect((await screen.findByRole('timer')).textContent).toMatch(
      /acum 1 h 3[45] min$/,
    );
    act(() => tick());
    expect(screen.getByRole('timer').textContent).toMatch(
      /acum 1 h 3[45] min$/,
    );
    await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    // Hidden: the browser drops the lock and none is asked for.
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(request).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    await act(() => router.navigate('/patients/p1'));
    expect(release).toHaveBeenCalled();
    Reflect.deleteProperty(navigator, 'wakeLock');
  });

  it('pauses without a wake lock, and drops one that comes too late', async () => {
    const release = vi.fn(() => Promise.resolve());
    let grant: (lock: { release: () => Promise<void> }) => void = () =>
      undefined;
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: () =>
          new Promise((resolve) => {
            grant = resolve;
          }),
      },
    });
    server(newDocument({ status: 'signed', signatures: [signedPatient] }));
    const router = renderIt();
    expect((await screen.findByRole('timer')).textContent).toMatch(
      /^Semnat la 11:00/,
    );
    await act(() => router.navigate('/patients/p1'));
    await act(async () => grant({ release }));
    expect(release).toHaveBeenCalled();
    Reflect.deleteProperty(navigator, 'wakeLock');
    // No wake lock in the browser: the pause works all the same.
    renderIt();
    expect(await screen.findAllByText('Procedură în curs')).toBeTruthy();
  });

  it('shows a spinner while the doctor signs, and while the copy is e-mailed', async () => {
    server(
      newDocument({
        status: 'signed',
        signedAt: '2026-12-27T10:15:00Z',
        answers: { decizie: 'acord', plan: 'x', alergii: 'nu', lot: 'L-1' },
        signatures: [
          signedPatient,
          {
            blockId: 'semn-m',
            role: 'doctor',
            signedAt: '2026-12-27T10:15:00Z',
          },
          {
            blockId: 'post-p',
            role: 'patient',
            signedAt: '2026-12-27T11:00:00Z',
          },
        ],
        copyEmail: 'pacient@example.test',
      }),
    );
    // The signature (and the e-mail) answer only when the test says so.
    const answer = fetchMock.getMockImplementation();
    let release = () => undefined as void;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).endsWith('/doctor-signature'))
        await new Promise<void>((done) => (release = done));
      return answer ? answer(input, init) : json(500, undefined);
    });
    renderIt();
    await resume();
    fireEvent.click(await screen.findByLabelText(/Am verificat formularele/));
    fireEvent.click(button('Aplică semnătura mea'));
    const waiting = await screen.findByRole('button', {
      name: 'Se trimite e-mailul…',
    });
    expect(waiting.getAttribute('aria-busy')).toBe('true');
    expect((waiting as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toMatch(/Nu închide/);
    await act(async () => release());
    expect(
      await screen.findByText('Formularul este complet și semnat.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Nu închide/)).toBeNull();
  });

  it('says only "Se semnează" when no e-mail goes out', async () => {
    server(
      newDocument({
        answers: { decizie: 'acord', plan: 'x', alergii: 'nu' },
        signatures: [signedPatient],
      }),
    );
    const answer = fetchMock.getMockImplementation();
    let release = () => undefined as void;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).endsWith('/doctor-signature'))
        await new Promise<void>((done) => (release = done));
      return answer ? answer(input, init) : json(500, undefined);
    });
    renderIt();
    fireEvent.click(await screen.findByText('Următorul'));
    fireEvent.click(screen.getByLabelText(/Am verificat formularele/));
    fireEvent.click(button('Aplică semnătura mea'));
    expect(
      await screen.findByRole('button', { name: 'Se semnează…' }),
    ).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(
      'Așteaptă câteva secunde.',
    );
    await act(async () => release());
    expect(await screen.findByText('Procedură în curs')).toBeTruthy();
  });

  it('keeps the doctor signature to the owner', async () => {
    server(
      newDocument({
        answers: { decizie: 'acord', plan: 'x', alergii: 'nu' },
        signatures: [signedPatient],
      }),
      { role: 'admin' },
    );
    renderIt();
    fireEvent.click(await screen.findByText('Următorul'));
    expect(
      screen.getByText('Doar medicul își poate aplica semnătura.'),
    ).toBeTruthy();
  });

  it('says why a signature or a save failed', async () => {
    server(
      newDocument({
        answers: { decizie: 'acord', plan: 'x', alergii: 'nu' },
        signatures: [signedPatient],
      }),
      {
        refuse: [
          'POST /api/consents/d1/doctor-signature doctor_signature_missing',
          'PUT /api/consents/d1/answers consent_locked',
        ],
      },
    );
    renderIt();
    fireEvent.click(await screen.findByText('Următorul'));
    fireEvent.click(screen.getByLabelText(/Am verificat formularele/));
    fireEvent.click(button('Aplică semnătura mea'));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Nu ai o semnătură salvată/,
    );
    fireEvent.click(button('Înapoi'));
    const plan = screen.getByLabelText(/^Plan/);
    fireEvent.change(plan, { target: { value: 'y' } });
    fireEvent.blur(plan);
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/e semnată/),
    );
  });

  it('throws away an unsigned draft after asking', async () => {
    const calls = server(newDocument(), {
      refuse: ['DELETE /api/consents/d1 internal_error'],
    });
    const router = renderIt();
    fireEvent.click(await screen.findByText('Renunță la formular'));
    fireEvent.click(button('Nu'));
    fireEvent.click(screen.getByText('Renunță la formular'));
    fireEvent.click(button('Da, renunță'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A apărut o eroare. Încearcă din nou.',
    );
    fireEvent.click(button('Da, renunță'));
    expect(await screen.findByText('fișa pacientului')).toBeTruthy();
    expect(router.state.location.pathname).toBe('/patients/p1');
    expect(calls.filter((c) => c.key.startsWith('DELETE'))).toHaveLength(2);
  });

  it('shows why it could not load', async () => {
    server(newDocument(), { refuse: ['GET /api/consents/d1 not_found'] });
    renderIt();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nu am găsit ce ai căutat.',
    );
  });
});
