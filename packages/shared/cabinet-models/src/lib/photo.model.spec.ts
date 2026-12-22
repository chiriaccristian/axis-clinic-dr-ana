import { MAX_PHOTO_BYTES, parsePhotoUploadRequest } from './photo.model.js';

describe('parsePhotoUploadRequest', () => {
  it('accepts an image within the size limit', () => {
    expect(
      parsePhotoUploadRequest({ contentType: 'image/jpeg', sizeBytes: 1000 }),
    ).toEqual({
      ok: true,
      value: { contentType: 'image/jpeg', sizeBytes: 1000 },
    });
  });

  it('refuses other files and sizes', () => {
    expect(
      parsePhotoUploadRequest({ contentType: 'application/pdf', sizeBytes: 1 }),
    ).toEqual({ ok: false, code: 'invalid_photo_type' });
    for (const sizeBytes of [0, MAX_PHOTO_BYTES + 1, 1.5, '10'])
      expect(
        parsePhotoUploadRequest({ contentType: 'image/png', sizeBytes }),
      ).toEqual({ ok: false, code: 'invalid_photo_size' });
  });
});
