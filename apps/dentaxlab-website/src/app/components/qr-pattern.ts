/** Side of the QR grid, in modules (a version 2 QR code). */
export const QR_SIZE = 25;

const FINDER_SIZE = 7;

/**
 * Builds a QR-looking grid for the illustrations: the three corner finder
 * squares plus a fixed pseudo-random fill. It is decoration, not a
 * scannable code, so it needs no QR library.
 * Returns the [x, y] of every dark module.
 */
export function qrIllustrationCells(seed = 7): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  const finders: Array<[number, number]> = [
    [0, 0],
    [QR_SIZE - FINDER_SIZE, 0],
    [0, QR_SIZE - FINDER_SIZE],
  ];

  for (const [fx, fy] of finders) {
    for (let i = 0; i < FINDER_SIZE; i++) {
      for (let j = 0; j < FINDER_SIZE; j++) {
        const edge = i === 0 || i === 6 || j === 0 || j === 6;
        const core = i >= 2 && i <= 4 && j >= 2 && j <= 4;
        if (edge || core) cells.push([fx + i, fy + j]);
      }
    }
  }

  // Linear congruential generator: same picture on every render (SSR-safe).
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };

  const inFinderZone = (x: number, y: number) =>
    (x <= FINDER_SIZE && y <= FINDER_SIZE) ||
    (x >= QR_SIZE - FINDER_SIZE - 1 && y <= FINDER_SIZE) ||
    (x <= FINDER_SIZE && y >= QR_SIZE - FINDER_SIZE - 1);

  for (let x = 0; x < QR_SIZE; x++) {
    for (let y = 0; y < QR_SIZE; y++) {
      if (!inFinderZone(x, y) && next() > 0.52) cells.push([x, y]);
    }
  }
  return cells;
}
