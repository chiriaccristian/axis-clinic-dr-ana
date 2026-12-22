import { GcsPhotoStorage, type BucketLike } from './photo-storage';

function fakeBucket(
  exists: boolean,
  metadata: { size?: string; contentType?: string },
) {
  const calls: unknown[] = [];
  const bucket: BucketLike = {
    file: (path) => ({
      getSignedUrl: async (config) => {
        calls.push({ path, ...config });
        return [`https://signed.test/${path}`];
      },
      exists: async () => [exists],
      getMetadata: async () => [metadata],
      delete: async (options) => {
        calls.push({ path, delete: options });
        return [];
      },
    }),
  };
  return { bucket, calls };
}

describe('GcsPhotoStorage', () => {
  const now = () => 1_000_000;

  it('signs upload and view links that expire', async () => {
    const { bucket, calls } = fakeBucket(true, {});
    const storage = new GcsPhotoStorage(bucket, now);
    expect(await storage.uploadUrl('t/p/1.jpg', 'image/jpeg')).toBe(
      'https://signed.test/t/p/1.jpg',
    );
    await storage.viewUrl('t/p/1.jpg');
    expect(calls).toEqual([
      {
        path: 't/p/1.jpg',
        version: 'v4',
        action: 'write',
        expires: 1_000_000 + 600_000,
        contentType: 'image/jpeg',
      },
      { path: 't/p/1.jpg', version: 'v4', action: 'read', expires: 1_300_000 },
    ]);
  });

  it('reads what was uploaded, and nothing when it is missing', async () => {
    const present = new GcsPhotoStorage(
      fakeBucket(true, { size: '1234', contentType: 'image/png' }).bucket,
    );
    expect(await present.stat('a')).toEqual({
      sizeBytes: 1234,
      contentType: 'image/png',
    });
    const bare = new GcsPhotoStorage(fakeBucket(true, {}).bucket);
    expect(await bare.stat('a')).toEqual({ sizeBytes: 0, contentType: '' });
    const missing = new GcsPhotoStorage(fakeBucket(false, {}).bucket);
    expect(await missing.stat('a')).toBeNull();
  });

  it('removes a file, ignoring one already gone', async () => {
    const { bucket, calls } = fakeBucket(true, {});
    await new GcsPhotoStorage(bucket).remove('t/p/1.jpg');
    expect(calls).toEqual([
      { path: 't/p/1.jpg', delete: { ignoreNotFound: true } },
    ]);
  });
});
