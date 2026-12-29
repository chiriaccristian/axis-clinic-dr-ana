/** Why a picture could not become a signature: an `error.*` translation key. */
export type SignatureImageError =
  'signature_image_unreadable' | 'signature_image_empty';

/** Thrown by signatureFromImage; `code` names the reason. */
export class SignatureImageFailure extends Error {
  constructor(readonly code: SignatureImageError) {
    super(code);
    this.name = 'SignatureImageFailure';
  }
}

/** The ink found in a picture, in its own pixel coordinates. */
export interface InkBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Longest side the picture is read at: a phone photo shrinks a lot. */
export const ANALYSIS_MAX_SIDE = 1600;
/** Size of the saved signature, at most: like a drawn one on a tablet. */
export const OUTPUT_MAX_WIDTH = 900;
export const OUTPUT_MAX_HEIGHT = 300;
/** Fewer ink pixels than this is a blank page or a speck of dust. */
const MIN_INK_PIXELS = 30;
/** Pixels this opaque count when the ink's edges are found. */
const BOX_ALPHA = 64;
/** Room kept around the ink, in pixels of the read picture. */
const MARGIN = 6;

/** The paper is judged in tiles about this fraction of the longer side. */
const TILES_PER_SIDE = 12;

/** The brightness below which `share` of the values lie. */
function percentile(histogram: Uint32Array, total: number, share: number) {
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += histogram[v];
    if (seen >= total * share) return v;
  }
  return 255;
}

/**
 * The brightness of the paper in each tile: its 70th percentile, but never
 * far below the whole picture's median, so a tile filled with thick ink
 * still counts as ink.
 */
function paperTiles(light: Uint8Array, width: number, height: number) {
  const all = new Uint32Array(256);
  for (const value of light) all[value]++;
  const floor = percentile(all, light.length, 0.5) - 60;
  const size = Math.max(8, Math.ceil(Math.max(width, height) / TILES_PER_SIDE));
  const columns = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const tiles = new Float32Array(columns * rows);
  const histogram = new Uint32Array(256);
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      histogram.fill(0);
      let total = 0;
      for (let y = row * size; y < Math.min(height, (row + 1) * size); y++)
        for (
          let x = column * size;
          x < Math.min(width, (column + 1) * size);
          x++
        ) {
          histogram[light[y * width + x]]++;
          total++;
        }
      tiles[row * columns + column] = Math.max(
        floor,
        percentile(histogram, total, 0.7),
      );
    }
  return { size, columns, rows, tiles };
}

/**
 * Turns the paper of a photographed or scanned signature transparent and
 * keeps the ink, in place. The paper's brightness is measured in tiles and
 * blended between them, so shadows, uneven light and grey paper still
 * work; pixels a little darker than the paper around them fade in, dark
 * ones stay solid. A picture that is already transparent keeps only its
 * opaque strokes. Returns where the ink is, or null if there is none.
 */
export function extractInk(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): InkBox | null {
  const count = width * height;
  const light = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const alpha = data[p + 3] / 255;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    // Seen over white, so transparent pixels read as paper.
    light[i] = Math.round(lum * alpha + 255 * (1 - alpha));
  }
  const { size, columns, rows, tiles } = paperTiles(light, width, height);
  const tile = (column: number, row: number) =>
    tiles[
      Math.min(rows - 1, Math.max(0, row)) * columns +
        Math.min(columns - 1, Math.max(0, column))
    ];

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let ink = 0;
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const x = i % width;
    const y = (i - x) / width;
    // Blend the four nearest tile centres.
    const fx = (x + 0.5) / size - 0.5;
    const fy = (y + 0.5) / size - 0.5;
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);
    const tx = fx - cx;
    const ty = fy - cy;
    const paper =
      (tile(cx, cy) * (1 - tx) + tile(cx + 1, cy) * tx) * (1 - ty) +
      (tile(cx, cy + 1) * (1 - tx) + tile(cx + 1, cy + 1) * tx) * ty;
    const fadeStart = paper - 35;
    const solid = Math.max(0, paper - 110);
    const span = Math.max(1, fadeStart - solid);
    const strength = Math.min(1, Math.max(0, (fadeStart - light[i]) / span));
    const alpha = strength < 0.08 ? 0 : Math.round(strength * 255);
    data[p + 3] = alpha;
    if (alpha < BOX_ALPHA) continue;
    ink++;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (ink < MIN_INK_PIXELS) return null;
  const x = Math.max(0, left - MARGIN);
  const y = Math.max(0, top - MARGIN);
  return {
    x,
    y,
    width: Math.min(width, right + MARGIN + 1) - x,
    height: Math.min(height, bottom + MARGIN + 1) - y,
  };
}

/** The scale that fits a width × height inside maxWidth × maxHeight. */
export function fitScale(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): number {
  return Math.min(1, maxWidth / width, maxHeight / height);
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) throw new SignatureImageFailure('signature_image_unreadable');
  return { canvas, context };
}

/**
 * Makes a saved signature out of a photo or scan of one signed on paper:
 * the paper goes transparent, the picture is cropped to the ink and made
 * small, and the result is a PNG data URL of at most `maxChars`
 * characters, like one drawn on the pad. Nothing leaves the browser.
 */
export async function signatureFromImage(
  file: Blob,
  maxChars: number,
): Promise<string> {
  if (typeof createImageBitmap !== 'function')
    throw new SignatureImageFailure('signature_image_unreadable');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new SignatureImageFailure('signature_image_unreadable');
  }
  const scale = fitScale(
    bitmap.width,
    bitmap.height,
    ANALYSIS_MAX_SIDE,
    ANALYSIS_MAX_SIDE,
  );
  const read = canvasOf(bitmap.width * scale, bitmap.height * scale);
  read.context.drawImage(bitmap, 0, 0, read.canvas.width, read.canvas.height);
  bitmap.close();
  const pixels = read.context.getImageData(
    0,
    0,
    read.canvas.width,
    read.canvas.height,
  );
  const box = extractInk(pixels.data, pixels.width, pixels.height);
  if (!box) throw new SignatureImageFailure('signature_image_empty');
  read.context.putImageData(pixels, 0, 0);

  let maxWidth = OUTPUT_MAX_WIDTH;
  let maxHeight = OUTPUT_MAX_HEIGHT;
  for (let attempt = 0; attempt < 6; attempt++) {
    const fit = fitScale(box.width, box.height, maxWidth, maxHeight);
    const out = canvasOf(box.width * fit, box.height * fit);
    out.context.drawImage(
      read.canvas,
      box.x,
      box.y,
      box.width,
      box.height,
      0,
      0,
      out.canvas.width,
      out.canvas.height,
    );
    const url = out.canvas.toDataURL('image/png');
    if (url.length <= maxChars) return url;
    maxWidth *= 0.75;
    maxHeight *= 0.75;
  }
  throw new SignatureImageFailure('signature_image_unreadable');
}
