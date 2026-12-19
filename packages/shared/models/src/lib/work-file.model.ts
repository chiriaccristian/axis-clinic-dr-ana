/** A photo (impression, model, shade) or a PDF the doctor sent with a work. */
export type WorkFileKind = 'photo' | 'document';

/** File types a work accepts. HEIC is what iPhones save by default. */
export const WORK_FILE_CONTENT_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
];

export const WORK_FILE_MAX_BYTES = 50 * 1024 * 1024;
export const WORK_MAX_FILES = 40;

/** A file of a work, as the API returns it. */
export interface WorkFile {
  id: string;
  kind: WorkFileKind;
  contentType: string;
  sizeBytes: number | null;
  /** Username of who uploaded it; null if unknown. */
  uploadedBy: string | null;
  createdAt: string;
  /** Short-lived link to the private file (minutes). */
  url: string;
  /** The signed-in person may delete it: the uploader or a manager. */
  canDelete: boolean;
}

/** Answer to an upload request: PUT the file to `uploadUrl`, then confirm. */
export interface WorkFileUpload {
  fileId: string;
  uploadUrl: string;
}

/** The kind a content type is stored as, or null when it is not accepted. */
export function workFileKind(contentType: unknown): WorkFileKind | null {
  if (
    typeof contentType !== 'string' ||
    !WORK_FILE_CONTENT_TYPES.includes(contentType)
  )
    return null;
  return contentType === 'application/pdf' ? 'document' : 'photo';
}
