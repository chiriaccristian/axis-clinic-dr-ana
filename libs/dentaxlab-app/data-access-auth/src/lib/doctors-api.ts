import type {
  DoctorInput,
  DoctorListImportResult,
  LabDoctor,
} from '@org/models';
import { apiRequest } from './api-client';

/** `tenantId` is needed only by a super admin, who belongs to no laboratory. */
function path(base: string, tenantId?: string, all?: boolean): string {
  const params = new URLSearchParams();
  if (tenantId) params.set('tenantId', tenantId);
  if (all) params.set('all', '1');
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export const doctorsApi = {
  list: (options: { tenantId?: string; includeInactive?: boolean } = {}) =>
    apiRequest<LabDoctor[]>(
      path('/doctors', options.tenantId, options.includeInactive),
    ),

  create: (input: DoctorInput, tenantId?: string) =>
    apiRequest<LabDoctor>(path('/doctors', tenantId), {
      method: 'POST',
      body: input,
    }),

  update: (id: string, patch: Partial<DoctorInput>, tenantId?: string) =>
    apiRequest<LabDoctor>(
      path(`/doctors/${encodeURIComponent(id)}`, tenantId),
      {
        method: 'PUT',
        body: patch,
      },
    ),

  importNames: (names: string[], tenantId?: string) =>
    apiRequest<DoctorListImportResult>(path('/doctors/import', tenantId), {
      method: 'POST',
      body: { names },
    }),
};
