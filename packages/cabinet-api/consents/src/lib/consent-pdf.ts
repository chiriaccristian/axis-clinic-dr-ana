import fontkit from '@pdf-lib/fontkit';
import {
  dateKey,
  isShown,
  timeKey,
  type ConsentAnswers,
  type ConsentBlock,
  type ConsentDocument,
  type ConsentSection,
  type PracticeProfile,
} from '@org/cabinet-models';
import {
  PDFDocument,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';

/** The two faces every form is set in (a TTF with Romanian letters). */
export interface ConsentFonts {
  regular: Uint8Array;
  bold: Uint8Array;
}

export interface ConsentPdfInput {
  document: ConsentDocument;
  practice: PracticeProfile;
  /** Signature images (PNG data URLs) by block id. */
  signatures: Map<string, string>;
  /**
   * Which file: the consent (the forms signed before the procedure) or the
   * post-procedure sheet. Each is its own PDF (Cristian, 2026-12-27).
   */
  part: ConsentPdfPart;
}

export type ConsentPdfPart = 'consent' | 'post';

/** A section belongs to the post sheet when it has blocks filled after. */
function partOf(section: ConsentSection): ConsentPdfPart {
  return section.blocks.some((b) => 'stage' in b && b.stage === 'after')
    ? 'post'
    : 'consent';
}

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const WIDTH = PAGE.width - 2 * MARGIN;
const INK = rgb(0.12, 0.1, 0.11);
const MUTED = rgb(0.42, 0.4, 0.41);
const LINE = rgb(0.8, 0.78, 0.78);
const ROLE: Record<'patient' | 'doctor', string> = {
  patient: 'pacient',
  doctor: 'medic',
};

/** "27.12.2026, 14:05" in Bucharest. */
function when(at: string): string {
  const [y, m, d] = dateKey(at).split('-');
  return `${d}.${m}.${y}, ${timeKey(at)}`;
}

/** Lays text out top to bottom, starting a new page when one is full. */
class Writer {
  page!: PDFPage;
  y = 0;
  readonly pages: PDFPage[] = [];

  constructor(
    private readonly pdf: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
    private readonly header: string,
  ) {}

  newPage() {
    this.page = this.pdf.addPage([PAGE.width, PAGE.height]);
    this.pages.push(this.page);
    this.page.drawText(this.header, {
      x: MARGIN,
      y: PAGE.height - 30,
      size: 7.5,
      font: this.bold,
      color: MUTED,
    });
    this.y = PAGE.height - 56;
  }

  /** Makes room for `height` points, on a new page if needed. */
  room(height: number) {
    if (this.y - height < MARGIN + 24) this.newPage();
  }

  lines(text: string, font: PDFFont, size: number, width = WIDTH): string[] {
    const out: string[] = [];
    for (const paragraph of text.split('\n')) {
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && font.widthOfTextAtSize(next, size) > width) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  }

  text(
    value: string,
    options: {
      size?: number;
      bold?: boolean;
      color?: typeof INK;
      x?: number;
    } = {},
  ) {
    const size = options.size ?? 9.5;
    const font = options.bold ? this.bold : this.regular;
    const x = options.x ?? MARGIN;
    for (const line of this.lines(value, font, size, WIDTH - (x - MARGIN))) {
      this.room(size * 1.4);
      this.page.drawText(line, {
        x,
        y: this.y - size,
        size,
        font,
        color: options.color ?? INK,
      });
      this.y -= size * 1.4;
    }
  }

  gap(points: number) {
    this.y -= points;
  }

  /** A small box, crossed when picked, with its label beside it. */
  option(label: string, picked: boolean) {
    const size = 9.5;
    const lines = this.lines(label, this.regular, size, WIDTH - 18);
    this.room(lines.length * size * 1.4);
    const top = this.y - 1;
    this.page.drawRectangle({
      x: MARGIN,
      y: top - 9,
      width: 9,
      height: 9,
      borderColor: INK,
      borderWidth: 0.8,
    });
    if (picked) {
      this.page.drawLine({
        start: { x: MARGIN + 1.5, y: top - 7.5 },
        end: { x: MARGIN + 7.5, y: top - 1.5 },
        thickness: 1.2,
        color: INK,
      });
      this.page.drawLine({
        start: { x: MARGIN + 1.5, y: top - 1.5 },
        end: { x: MARGIN + 7.5, y: top - 7.5 },
        thickness: 1.2,
        color: INK,
      });
    }
    this.text(label, { x: MARGIN + 16, bold: picked });
  }

  rule() {
    this.room(8);
    this.page.drawLine({
      start: { x: MARGIN, y: this.y - 3 },
      end: { x: PAGE.width - MARGIN, y: this.y - 3 },
      thickness: 0.5,
      color: LINE,
    });
    this.y -= 8;
  }

  image(image: PDFImage, width: number, height: number) {
    this.room(height + 4);
    const scale = Math.min(width / image.width, height / image.height);
    this.page.drawImage(image, {
      x: MARGIN,
      y: this.y - image.height * scale,
      width: image.width * scale,
      height: image.height * scale,
    });
    this.y -= height + 4;
  }

  /** "Pagina x / n" at the foot of every page. */
  footers(footer: string) {
    this.pages.forEach((page, index) => {
      page.drawText(`${footer} • PAGINA ${index + 1} / ${this.pages.length}`, {
        x: MARGIN,
        y: 24,
        size: 7,
        font: this.regular,
        color: MUTED,
      });
    });
  }
}

function provider(w: Writer, practice: PracticeProfile) {
  w.text('Furnizorul serviciului medical', { bold: true, size: 10.5 });
  const pairs: [string, string | null][] = [
    ['Furnizor', practice.legalName],
    ['CIF', practice.taxId],
    ['Reg. com.', practice.tradeRegister],
    ['Telefon', practice.phone],
    ['Adresă', practice.address],
  ];
  for (const [label, value] of pairs) if (value) w.text(`${label}: ${value}`);
  if (practice.doctorName)
    w.text(
      `Medic: ${practice.doctorName}${practice.doctorTitle ? `, ${practice.doctorTitle}` : ''}.`,
    );
  w.gap(4);
}

async function block(
  w: Writer,
  pdf: PDFDocument,
  item: ConsentBlock,
  input: ConsentPdfInput,
) {
  const answers: ConsentAnswers = input.document.answers;
  switch (item.type) {
    case 'text':
      if (item.title) w.text(item.title, { bold: true, size: 10.5 });
      w.text(item.text);
      w.gap(4);
      return;
    case 'provider':
      return provider(w, input.practice);
    case 'field': {
      if (!isShown(item, answers)) return;
      const value = answers[item.id];
      w.text(item.label, { bold: true, size: 9 });
      w.text(typeof value === 'string' && value ? value : '—');
      w.gap(4);
      return;
    }
    case 'choice':
    case 'multi': {
      const value = answers[item.id];
      const picked = Array.isArray(value) ? value : value ? [value] : [];
      w.text(item.label, { bold: true, size: 9 });
      for (const option of item.options)
        w.option(option.label, picked.includes(option.id));
      w.gap(4);
      return;
    }
    case 'signature': {
      const signed = input.document.signatures.find(
        (s) => s.blockId === item.id,
      );
      const image = input.signatures.get(item.id);
      // Keep the label, the image and its date on one page.
      w.room(signed && image ? 90 : 30);
      w.text(item.label, { bold: true, size: 9 });
      if (signed && image) {
        const png = await embed(pdf, image);
        if (png) w.image(png, 170, 56);
        else
          w.text('imaginea semnăturii nu poate fi afișată', { color: MUTED });
        w.text(`Semnat la ${when(signed.signedAt)}`, {
          size: 8,
          color: MUTED,
        });
      } else w.text('nesemnat', { color: MUTED });
      w.gap(6);
      return;
    }
  }
}

/** A stored image that does not decode still leaves a readable file. */
async function embed(
  pdf: PDFDocument,
  image: string,
): Promise<PDFImage | null> {
  try {
    return await pdf.embedPng(image);
  } catch {
    return null;
  }
}

/** Sections after the procedure are printed only once it is completed. */
function printed(section: ConsentSection, input: ConsentPdfInput): boolean {
  return partOf(section) === input.part;
}

function verification(w: Writer, input: ConsentPdfInput) {
  const { document } = input;
  const labels = new Map(
    document.body.sections
      .filter((s) => printed(s, input))
      .flatMap((s) => s.blocks)
      .map((b) => [b.id, 'label' in b ? b.label : b.id] as const),
  );
  w.newPage();
  w.text('Rezumat de verificare', { bold: true, size: 14 });
  w.gap(6);
  w.text(
    'Document semnat electronic pe tableta cabinetului. Datele de mai jos identifică documentul și textul pe care l-a citit pacientul.',
    { color: MUTED },
  );
  w.gap(6);
  w.text(`Cod document: ${document.id}`);
  w.text(`Formular: ${document.templateName}, versiunea ${document.version}`);
  w.text(`Amprenta textului formularului (SHA-256): ${document.sha256}`);
  if (input.part === 'consent') {
    w.text(`Început la: ${when(document.createdAt)}`);
    if (document.signedAt)
      w.text(`Consimțământ semnat la: ${when(document.signedAt)}`);
    if (document.status === 'refused') w.text('Pacientul a refuzat procedura.');
  } else if (document.completedAt) {
    w.text(`Fișa post procedură semnată la: ${when(document.completedAt)}`);
  }
  w.gap(8);
  w.text('Semnături', { bold: true, size: 10.5 });
  for (const signature of document.signatures.filter((s) =>
    labels.has(s.blockId),
  ))
    w.text(
      `${labels.get(signature.blockId)} (${ROLE[signature.role]}): ${when(signature.signedAt)}`,
    );
}

/**
 * The signed form as a PDF, laid out like the printed one: one section
 * per page, answers as crossed boxes and text, signatures as images, and a
 * last page that identifies the document. The file's dates are the
 * document's own, not the moment it was printed.
 */
export async function renderConsentPdf(
  input: ConsentPdfInput,
  fonts: ConsentFonts,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(fonts.regular, { subset: true });
  const bold = await pdf.embedFont(fonts.bold, { subset: true });
  const company = (input.practice.legalName ?? '').toUpperCase();
  const kind =
    input.part === 'post' ? 'FIȘĂ POST PROCEDURĂ' : 'CONSIMȚĂMÂNT INFORMAT';
  const w = new Writer(
    pdf,
    regular,
    bold,
    company ? `${company} | ${kind}` : kind,
  );

  for (const section of input.document.body.sections) {
    if (!printed(section, input)) continue;
    w.newPage();
    w.text(section.title, { bold: true, size: 15 });
    if (section.intro) w.text(section.intro, { color: MUTED });
    w.rule();
    for (const item of section.blocks) await block(w, pdf, item, input);
  }
  verification(w, input);
  w.footers(company || 'FORMULAR MEDICAL');

  const { document } = input;
  const fixed = new Date(
    (input.part === 'post' ? document.completedAt : document.signedAt) ??
      document.createdAt,
  );
  pdf.setTitle(
    input.part === 'post'
      ? `${document.templateName} – fișa post procedură`
      : document.templateName,
  );
  pdf.setProducer('cabinet');
  pdf.setCreator('cabinet');
  pdf.setCreationDate(fixed);
  pdf.setModificationDate(fixed);
  return pdf.save({ useObjectStreams: false });
}
