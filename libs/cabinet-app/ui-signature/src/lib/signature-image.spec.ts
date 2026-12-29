import {
  extractInk,
  fitScale,
  OUTPUT_MAX_WIDTH,
  SignatureImageFailure,
  signatureFromImage,
} from './signature-image';

/** A width × height picture of one colour, as RGBA bytes. */
function picture(
  width: number,
  height: number,
  [r, g, b, a]: [number, number, number, number],
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([r, g, b, a], i * 4);
  return data;
}

/** Paints a rectangle into a picture. */
function paint(
  data: Uint8ClampedArray,
  width: number,
  box: { x: number; y: number; w: number; h: number },
  rgba: [number, number, number, number],
) {
  for (let y = box.y; y < box.y + box.h; y++)
    for (let x = box.x; x < box.x + box.w; x++)
      data.set(rgba, (y * width + x) * 4);
}

const alphaAt = (
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
) => data[(y * width + x) * 4 + 3];

describe('extractInk', () => {
  it('makes grey paper transparent, keeps the ink and crops to it', () => {
    const data = picture(100, 50, [200, 200, 195, 255]);
    paint(data, 100, { x: 20, y: 10, w: 30, h: 5 }, [20, 30, 120, 255]);
    // A slightly darker shadow on the paper is not ink.
    paint(data, 100, { x: 70, y: 30, w: 10, h: 10 }, [180, 180, 175, 255]);
    const box = extractInk(data, 100, 50);
    expect(box).toEqual({ x: 14, y: 4, width: 42, height: 17 });
    expect(alphaAt(data, 100, 25, 12)).toBe(255);
    expect(alphaAt(data, 100, 5, 5)).toBe(0);
    expect(alphaAt(data, 100, 75, 35)).toBe(0);
    // The ink keeps its own colour.
    expect(
      Array.from(data.slice((12 * 100 + 25) * 4, (12 * 100 + 25) * 4 + 3)),
    ).toEqual([20, 30, 120]);
  });

  it('fades in pen strokes between paper and ink', () => {
    const data = picture(40, 40, [250, 250, 250, 255]);
    paint(data, 40, { x: 0, y: 5, w: 40, h: 2 }, [180, 180, 180, 255]);
    paint(data, 40, { x: 10, y: 20, w: 1, h: 1 }, [210, 210, 210, 255]);
    extractInk(data, 40, 40);
    const half = alphaAt(data, 40, 2, 5);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(255);
    // Barely darker than the paper: dropped.
    expect(alphaAt(data, 40, 10, 20)).toBe(0);
  });

  it('keeps the margin inside the picture', () => {
    const data = picture(20, 20, [255, 255, 255, 255]);
    paint(data, 20, { x: 0, y: 0, w: 20, h: 3 }, [0, 0, 0, 255]);
    expect(extractInk(data, 20, 20)).toEqual({
      x: 0,
      y: 0,
      width: 20,
      height: 9,
    });
  });

  it('reads transparent pixels as paper', () => {
    const data = picture(30, 30, [0, 0, 0, 0]);
    paint(data, 30, { x: 5, y: 5, w: 10, h: 10 }, [0, 0, 0, 255]);
    expect(extractInk(data, 30, 30)).toEqual({
      x: 0,
      y: 0,
      width: 21,
      height: 21,
    });
    expect(alphaAt(data, 30, 25, 25)).toBe(0);
  });

  it('finds nothing on a blank page or a speck', () => {
    expect(
      extractInk(picture(20, 20, [255, 255, 255, 255]), 20, 20),
    ).toBeNull();
    const speck = picture(20, 20, [255, 255, 255, 255]);
    paint(speck, 20, { x: 3, y: 3, w: 2, h: 2 }, [0, 0, 0, 255]);
    expect(extractInk(speck, 20, 20)).toBeNull();
  });

  it('ignores a shadow over one corner of the paper', () => {
    const data = picture(120, 120, [235, 235, 235, 255]);
    paint(data, 120, { x: 80, y: 80, w: 40, h: 40 }, [150, 150, 150, 255]);
    paint(data, 120, { x: 10, y: 10, w: 50, h: 2 }, [20, 20, 20, 255]);
    // A stroke inside the shadow still counts.
    paint(data, 120, { x: 90, y: 100, w: 20, h: 2 }, [40, 40, 40, 255]);
    expect(extractInk(data, 120, 120)).toEqual({
      x: 4,
      y: 4,
      width: 112,
      height: 104,
    });
    expect(alphaAt(data, 120, 115, 85)).toBe(0);
  });

  it('copes with a dark photo', () => {
    const data = picture(20, 20, [60, 60, 60, 255]);
    paint(data, 20, { x: 0, y: 0, w: 10, h: 10 }, [0, 0, 0, 255]);
    expect(extractInk(data, 20, 20)).not.toBeNull();
  });
});

describe('fitScale', () => {
  it('only ever shrinks', () => {
    expect(fitScale(100, 50, 900, 300)).toBe(1);
    expect(fitScale(1800, 300, 900, 300)).toBe(0.5);
    expect(fitScale(900, 600, 900, 300)).toBe(0.5);
  });
});

describe('signatureFromImage', () => {
  const file = new Blob(['x'], { type: 'image/jpeg' });
  let drawn: { width: number; height: number }[];
  let urls: string[];

  /** A fake 2D canvas whose picture is `image`. */
  function stubCanvas(image: Uint8ClampedArray, width: number, height: number) {
    drawn = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      function (this: HTMLCanvasElement) {
        return {
          drawImage: vi.fn(() =>
            drawn.push({ width: this.width, height: this.height }),
          ),
          getImageData: vi.fn(() => ({ data: image, width, height })),
          putImageData: vi.fn(),
        } as unknown as CanvasRenderingContext2D;
      } as unknown as HTMLCanvasElement['getContext'],
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      () => urls.shift() ?? 'data:image/png;base64,small',
    );
  }

  function stubBitmap(width: number, height: number) {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width, height, close })),
    );
    return close;
  }

  beforeEach(() => {
    urls = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('crops, shrinks and returns a PNG', async () => {
    const image = picture(200, 100, [240, 240, 240, 255]);
    paint(image, 200, { x: 10, y: 10, w: 180, h: 40 }, [10, 10, 10, 255]);
    stubCanvas(image, 200, 100);
    const close = stubBitmap(4000, 2000);
    await expect(signatureFromImage(file, 1000)).resolves.toBe(
      'data:image/png;base64,small',
    );
    expect(close).toHaveBeenCalled();
    // Read at most 1600 px wide, saved cropped around the ink.
    expect(drawn[0]).toEqual({ width: 1600, height: 800 });
    expect(drawn[1]).toEqual({ width: 192, height: 52 });
  });

  it('shrinks more until the PNG is small enough', async () => {
    const image = picture(2000, 400, [255, 255, 255, 255]);
    paint(image, 2000, { x: 0, y: 0, w: 2000, h: 100 }, [0, 0, 0, 255]);
    stubCanvas(image, 2000, 400);
    stubBitmap(2000, 400);
    urls = ['x'.repeat(50), 'x'.repeat(50), 'ok'];
    await expect(signatureFromImage(file, 10)).resolves.toBe('ok');
    expect(drawn[1].width).toBe(OUTPUT_MAX_WIDTH);
    expect(drawn[3].width).toBeLessThan(OUTPUT_MAX_WIDTH * 0.6);
  });

  it('gives up when it never gets small enough', async () => {
    const image = picture(100, 100, [255, 255, 255, 255]);
    paint(image, 100, { x: 0, y: 0, w: 50, h: 50 }, [0, 0, 0, 255]);
    stubCanvas(image, 100, 100);
    stubBitmap(100, 100);
    urls = Array.from({ length: 6 }, () => 'x'.repeat(50));
    await expect(signatureFromImage(file, 10)).rejects.toEqual(
      new SignatureImageFailure('signature_image_unreadable'),
    );
  });

  it('says when the picture has no signature', async () => {
    stubCanvas(picture(10, 10, [255, 255, 255, 255]), 10, 10);
    stubBitmap(10, 10);
    await expect(signatureFromImage(file, 1000)).rejects.toMatchObject({
      code: 'signature_image_empty',
    });
  });

  it('says when the picture cannot be read', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('bad');
      }),
    );
    await expect(signatureFromImage(file, 1000)).rejects.toMatchObject({
      code: 'signature_image_unreadable',
    });
    vi.stubGlobal('createImageBitmap', undefined);
    await expect(signatureFromImage(file, 1000)).rejects.toMatchObject({
      code: 'signature_image_unreadable',
    });
    stubBitmap(10, 10);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(signatureFromImage(file, 1000)).rejects.toMatchObject({
      code: 'signature_image_unreadable',
    });
  });
});
