/** Longest side of a photo after shrinking: enough for clinical detail. */
export const PHOTO_MAX_SIDE = 2400;
const JPEG_QUALITY = 0.88;

/**
 * Re-draws a photo as a JPEG of at most PHOTO_MAX_SIDE pixels before
 * upload: faster on mobile data, and it drops the EXIF metadata (GPS
 * location included). A photo the browser cannot decode (HEIC outside
 * Safari) goes up unchanged and the server refuses its type clearly.
 */
export async function shrinkForUpload(
  file: File,
): Promise<{ blob: Blob; contentType: string }> {
  const original = { blob: file as Blob, contentType: file.type };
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
