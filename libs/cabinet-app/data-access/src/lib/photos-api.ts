import type { PatientPhoto, PhotoUpload } from '@org/cabinet-models';
import { ApiError, apiRequest } from './api-client';

const base = (patientId: string) =>
  `/patients/${encodeURIComponent(patientId)}/photos`;

/** Clinical photos of a patient, with links valid for a few minutes. */
export const photosApi = {
  list: (patientId: string) => apiRequest<PatientPhoto[]>(base(patientId)),

  /**
   * Asks for a signed link, sends the image straight to the private
   * bucket, then confirms it. `upload_failed` if the bucket refused it.
   */
  async upload(
    patientId: string,
    image: Blob,
    contentType: string,
  ): Promise<PatientPhoto> {
    const { id, uploadUrl } = await apiRequest<PhotoUpload>(base(patientId), {
      method: 'POST',
      body: { contentType, sizeBytes: image.size },
    });
    let response: Response;
    try {
      response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: image,
      });
    } catch {
      throw new ApiError(0, 'upload_failed');
    }
    if (!response.ok) throw new ApiError(response.status, 'upload_failed');
    return apiRequest<PatientPhoto>(
      `${base(patientId)}/${encodeURIComponent(id)}/confirm`,
      { method: 'POST' },
    );
  },

  remove: (patientId: string, id: string) =>
    apiRequest<void>(`${base(patientId)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
