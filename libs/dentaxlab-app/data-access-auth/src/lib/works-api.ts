import type {
  LabWork,
  WorkFile,
  WorkFileUpload,
  WorkInput,
  WorkStatus,
  WorkTeamMember,
} from '@org/models';
import { ApiError, apiRequest } from './api-client';

/**
 * `tenantId` is needed only by a super admin, who belongs to no laboratory.
 * Only ids and the month go in the URL, never a patient name.
 */
function path(base: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params))
    if (value) query.set(key, value);
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

const workPath = (id: string, suffix = '') =>
  `/works/${encodeURIComponent(id)}${suffix}`;

export const worksApi = {
  /** Works received in a YYYY-MM month, newest first. */
  listMonth: (month: string, tenantId?: string) =>
    apiRequest<LabWork[]>(path('/works', { month, tenantId })),

  get: (id: string, tenantId?: string) =>
    apiRequest<LabWork>(path(workPath(id), { tenantId })),

  team: (tenantId?: string) =>
    apiRequest<WorkTeamMember[]>(path('/works/team', { tenantId })),

  create: (input: WorkInput, tenantId?: string) =>
    apiRequest<LabWork>(path('/works', { tenantId }), {
      method: 'POST',
      body: input,
    }),

  update: (id: string, input: WorkInput, tenantId?: string) =>
    apiRequest<LabWork>(path(workPath(id), { tenantId }), {
      method: 'PUT',
      body: input,
    }),

  setStatus: (id: string, status: WorkStatus, tenantId?: string) =>
    apiRequest<LabWork>(path(workPath(id, '/status'), { tenantId }), {
      method: 'PUT',
      body: { status },
    }),

  /** Puts the signed-in person on the work, after those already on it. */
  join: (id: string, tenantId?: string) =>
    apiRequest<LabWork>(path(workPath(id, '/technicians/me'), { tenantId }), {
      method: 'POST',
    }),

  /** Takes the signed-in person off the work. */
  leave: (id: string, tenantId?: string) =>
    apiRequest<LabWork>(path(workPath(id, '/technicians/me'), { tenantId }), {
      method: 'DELETE',
    }),

  delete: (id: string, tenantId?: string) =>
    apiRequest<void>(path(workPath(id), { tenantId }), { method: 'DELETE' }),

  /** Photos and PDFs of a work, with links valid for a few minutes. */
  files: (id: string, tenantId?: string) =>
    apiRequest<WorkFile[]>(path(workPath(id, '/files'), { tenantId })),

  /**
   * Asks for a signed link, sends the file straight to the private bucket,
   * then confirms it. Fails with `upload_failed` if the bucket refused it.
   */
  async uploadFile(
    id: string,
    file: Blob,
    contentType: string,
    tenantId?: string,
  ): Promise<WorkFile> {
    const { fileId, uploadUrl } = await apiRequest<WorkFileUpload>(
      path(workPath(id, '/files'), { tenantId }),
      { method: 'POST', body: { contentType } },
    );
    let response: Response;
    try {
      response = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: file,
      });
    } catch {
      throw new ApiError(0, 'upload_failed');
    }
    if (!response.ok) throw new ApiError(response.status, 'upload_failed');
    return apiRequest<WorkFile>(
      path(workPath(id, `/files/${encodeURIComponent(fileId)}/confirm`), {
        tenantId,
      }),
      { method: 'POST' },
    );
  },

  deleteFile: (id: string, fileId: string, tenantId?: string) =>
    apiRequest<void>(
      path(workPath(id, `/files/${encodeURIComponent(fileId)}`), { tenantId }),
      { method: 'DELETE' },
    ),
};
