/** What the bucket says about an uploaded object. */
export interface StoredPhoto {
  sizeBytes: number;
  contentType: string;
}

/** Private storage for photo files; reached only through signed links. */
export interface PhotoStorage {
  uploadUrl(path: string, contentType: string): Promise<string>;
  viewUrl(path: string): Promise<string>;
  stat(path: string): Promise<StoredPhoto | null>;
  remove(path: string): Promise<void>;
}

/** The parts of a Cloud Storage file this module uses. */
interface FileLike {
  getSignedUrl(config: {
    version: 'v4';
    action: 'read' | 'write';
    expires: number;
    contentType?: string;
  }): Promise<[string, ...unknown[]]>;
  exists(): Promise<[boolean, ...unknown[]]>;
  getMetadata(): Promise<
    [{ size?: string | number; contentType?: string }, ...unknown[]]
  >;
  delete(options: { ignoreNotFound: boolean }): Promise<unknown>;
}

/** The parts of a Cloud Storage bucket this module uses. */
export interface BucketLike {
  file(path: string): FileLike;
}

const UPLOAD_TTL_MS = 10 * 60 * 1000;
const VIEW_TTL_MS = 5 * 60 * 1000;

/**
 * Cloud Storage. On Cloud Run the links are signed by the runtime service
 * account through the IAM API, so no key file exists anywhere.
 */
export class GcsPhotoStorage implements PhotoStorage {
  constructor(
    private readonly bucket: BucketLike,
    private readonly now: () => number = Date.now,
  ) {}

  async uploadUrl(path: string, contentType: string): Promise<string> {
    const [url] = await this.bucket.file(path).getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: this.now() + UPLOAD_TTL_MS,
      contentType,
    });
    return url;
  }

  async viewUrl(path: string): Promise<string> {
    const [url] = await this.bucket.file(path).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: this.now() + VIEW_TTL_MS,
    });
    return url;
  }

  async stat(path: string): Promise<StoredPhoto | null> {
    const file = this.bucket.file(path);
    const [exists] = await file.exists();
    if (!exists) return null;
    const [metadata] = await file.getMetadata();
    return {
      sizeBytes: Number(metadata.size ?? 0),
      contentType: metadata.contentType ?? '',
    };
  }

  async remove(path: string): Promise<void> {
    await this.bucket.file(path).delete({ ignoreNotFound: true });
  }
}
