import {
  parseSignatureImage,
  SIGNATURE_MAX_CHARS,
  SIGNATURE_PREFIX,
} from './signature.model.js';

const png = `${SIGNATURE_PREFIX}iVBORw0KGgoAAAANSUhEUg==`;

describe('parseSignatureImage', () => {
  it('accepts a PNG data URL', () => {
    expect(parseSignatureImage({ image: png })).toEqual({
      ok: true,
      value: png,
    });
  });

  it('refuses anything else', () => {
    const refused = [
      null,
      {},
      { image: 5 },
      { image: 'data:image/jpeg;base64,/9j/4AAQ' },
      { image: `${SIGNATURE_PREFIX}bm90IGEgcG5n` },
      { image: `${SIGNATURE_PREFIX}iVBORw0KGgo<script>` },
      { image: png + 'A'.repeat(SIGNATURE_MAX_CHARS) },
    ];
    for (const input of refused)
      expect(parseSignatureImage(input)).toEqual({
        ok: false,
        code: 'invalid_signature',
      });
  });
});
