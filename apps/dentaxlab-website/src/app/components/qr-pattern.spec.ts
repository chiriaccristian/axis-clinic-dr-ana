import { QR_SIZE, qrIllustrationCells } from './qr-pattern';

describe('qrIllustrationCells', () => {
  it('is the same on every call, so server and browser render match', () => {
    expect(qrIllustrationCells()).toEqual(qrIllustrationCells());
  });

  it('keeps every module inside the grid', () => {
    for (const [x, y] of qrIllustrationCells()) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(QR_SIZE);
      expect(y).toBeLessThan(QR_SIZE);
    }
  });

  it('draws the three finder squares with an empty ring inside', () => {
    const dark = new Set(qrIllustrationCells().map(([x, y]) => `${x},${y}`));
    for (const [fx, fy] of [
      [0, 0],
      [QR_SIZE - 7, 0],
      [0, QR_SIZE - 7],
    ]) {
      expect(dark.has(`${fx},${fy}`)).toBe(true);
      expect(dark.has(`${fx + 3},${fy + 3}`)).toBe(true);
      expect(dark.has(`${fx + 1},${fy + 1}`)).toBe(false);
    }
  });
});
