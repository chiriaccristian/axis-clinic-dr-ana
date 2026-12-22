import { asRecord, fail, ok, wholeNumber, type Parsed } from './validation.js';

/** Image types the app uploads; the browser converts photos to JPEG. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

/** 15 MB per photo, after the browser has shrunk it. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
/** Photos kept per patient. */
export const MAX_PHOTOS_PER_PATIENT = 300;

/** A clinical photo in a patient's record. */
export interface PatientPhoto {
  id: string;
  contentType: PhotoType;
  sizeBytes: number;
  /** When it was uploaded (ISO date-time). */
  takenAt: string;
  /** A signed link that works for a few minutes. */
  url: string;
}

export interface PhotoUploadRequest {
  contentType: PhotoType;
  sizeBytes: number;
}

/** The answer to an upload request: PUT the file to `uploadUrl`, then confirm. */
export interface PhotoUpload {
  id: string;
  uploadUrl: string;
}

export function parsePhotoUploadRequest(
  input: unknown,
): Parsed<PhotoUploadRequest> {
  const body = asRecord(input);
  const contentType = body['contentType'];
  if (!PHOTO_TYPES.includes(contentType as PhotoType))
    return fail('invalid_photo_type');
  const sizeBytes = wholeNumber(body['sizeBytes'], 1, MAX_PHOTO_BYTES);
  if (sizeBytes === null) return fail('invalid_photo_size');
  return ok({ contentType: contentType as PhotoType, sizeBytes });
}
