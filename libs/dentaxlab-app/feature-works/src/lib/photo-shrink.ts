/** Longest side of a photo after shrinking: plenty to see a margin line. */
export const PHOTO_MAX_SIDE = 2000;
const JPEG_QUALITY = 0.85;

/**
 * The type the server should get for a picked file. Some Android pickers
 * leave HEIC files without a type; anything unknown stays as it is and the
 * server refuses it with a clear message.
 */
export function fileContentType(file: File): string {
  if (file.type) return file.type;
  return /\.hei[cf]$/i.test(file.name) ? 'image/heic' : '';
}

/**
 * Re-draws a photo as a JPEG of at most PHOTO_MAX_SIDE pixels before upload:
 * faster on mobile data, cheaper to store, and it drops the EXIF metadata
 * (GPS location included). PDFs, and photos the browser cannot decode
 * (HEIC outside Safari), go up unchanged.
 */
export async function shrinkForUpload(
  file: File,
): Promise<{ blob: Blob; contentType: string }> {
  const original = { blob: file, contentType: fileContentType(file) };
  if (!original.contentType.startsWith('image/')) return original;
  if (typeof createImageBitmap !== 'function') return original;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return original;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
    );
    return blob ? { blob, contentType: 'image/jpeg' } : original;
  } catch {
    return original;
  }
}
