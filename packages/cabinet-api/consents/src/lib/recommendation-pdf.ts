import fontkit from '@pdf-lib/fontkit';
import {
  answerableBlocks,
  dateKey,
  isShown,
  type ConsentDocument,
  type RecommendationField,
  type RecommendationImageType,
  type RecommendationLayout,
} from '@org/cabinet-models';
import { PDFDocument, rgb, type PDFFont, type PDFImage } from 'pdf-lib';
import type { ConsentFonts } from './consent-pdf';

export interface RecommendationPdfInput {
  document: ConsentDocument;
  layout: RecommendationLayout;
  image: { contentType: RecommendationImageType; data: Uint8Array };
  /** Signature images (PNG data URLs) by block id. */
  signatures: Map<string, string>;
}

/** The page is as wide as A4; its height follows the picture. */
const PAGE_WIDTH = 595.28;
const INK = rgb(0.13, 0.16, 0.3);
const SIZE = 8.5;
const MIN_SIZE = 6;

/** "28.12.2026", the day the post-procedure sheet was signed. */
function printedDay(document: ConsentDocument): string {
  const [y, m, d] = dateKey(
    document.completedAt ?? document.signedAt ?? document.createdAt,
  ).split('-');
  return `${d}.${m}.${y}`;
}

/** What one line of the details box says; '' leaves the line empty. */
export function recommendationText(
  field: RecommendationField,
  document: ConsentDocument,
): string {
  const { answers, body } = document;
  if (field.value === 'document.date') return printedDay(document);
  if (field.value === 'document.code') return document.code;
  const blocks = answerableBlocks(body);
  const block =
    field.value === 'patient.name'
      ? blocks.find((b) => b.type === 'field' && b.prefill === 'patient.name')
      : blocks.find((b) => b.id === field.block);
  if (!block || !isShown(block, answers)) return '';
  const answer = answers[block.id];
  if (block.type === 'field') return typeof answer === 'string' ? answer : '';
  const picked = Array.isArray(answer) ? answer : answer ? [answer] : [];
  if (field.option !== undefined)
    return picked.includes(field.option) ? 'X' : '';
  return block.options
    .filter((o) => picked.includes(o.id))
    .map((o) => o.label)
    .join(', ');
}

/** One line: smaller type when long, then cut with "…" so it never spills. */
function fit(
  text: string,
  font: PDFFont,
  width: number,
): { text: string; size: number } {
  const flat = text.replace(/\s+/g, ' ').trim();
  for (let size = SIZE; size >= MIN_SIZE; size -= 0.5)
    if (font.widthOfTextAtSize(flat, size) <= width)
      return { text: flat, size };
  let cut = flat;
  while (cut && font.widthOfTextAtSize(`${cut}…`, MIN_SIZE) > width)
    cut = cut.slice(0, -1);
  return { text: `${cut.trimEnd()}…`, size: MIN_SIZE };
}

async function embedImage(
  pdf: PDFDocument,
  image: RecommendationPdfInput['image'],
): Promise<PDFImage> {
  return image.contentType === 'image/png'
    ? pdf.embedPng(image.data)
    : pdf.embedJpg(image.data);
}

/**
 * The practice's recommendations sheet as one page: its picture, with the
 * procedure's details written on the lines of its details box and the
 * doctor's signature in its signature box. Dates are the document's own.
 */
export async function renderRecommendationPdf(
  input: RecommendationPdfInput,
  fonts: ConsentFonts,
): Promise<Uint8Array> {
  const { document, layout } = input;
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(fonts.regular, { subset: true });
  const picture = await embedImage(pdf, input.image);
  const height = (PAGE_WIDTH * picture.height) / picture.width;
  const page = pdf.addPage([PAGE_WIDTH, height]);
  page.drawImage(picture, { x: 0, y: 0, width: PAGE_WIDTH, height });

  // Layout positions are pixels of the picture it was measured on, top down.
  const sx = PAGE_WIDTH / layout.width;
  const sy = height / layout.height;
  for (const field of layout.fields) {
    const value = recommendationText(field, document);
    if (!value) continue;
    const width = field.width * sx - 4;
    const line = fit(value, font, width);
    page.drawText(line.text, {
      x: field.x * sx + 2,
      y: height - field.y * sy + 2.5,
      size: line.size,
      font,
      color: INK,
    });
  }

  const box = layout.signature;
  const image = box && input.signatures.get(box.block);
  if (box && image) {
    const png = await pdf.embedPng(image).catch(() => null);
    if (png) {
      const w = box.width * sx;
      const h = box.height * sy;
      const scale = Math.min(w / png.width, h / png.height);
      page.drawImage(png, {
        x: box.x * sx + (w - png.width * scale) / 2,
        y: height - (box.y + box.height) * sy + (h - png.height * scale) / 2,
        width: png.width * scale,
        height: png.height * scale,
      });
    }
  }

  const fixed = new Date(
    document.completedAt ?? document.signedAt ?? document.createdAt,
  );
  pdf.setTitle(`${document.templateName} – recomandări după procedură`);
  pdf.setProducer('cabinet');
  pdf.setCreator('cabinet');
  pdf.setCreationDate(fixed);
  pdf.setModificationDate(fixed);
  return pdf.save({ useObjectStreams: false });
}
