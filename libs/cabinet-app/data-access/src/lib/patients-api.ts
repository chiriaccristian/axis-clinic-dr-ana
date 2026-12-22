import type {
  Patient,
  PatientInput,
  PatientSummary,
} from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** Patient records. The search text goes in the body, never in the URL. */
export const patientsApi = {
  recent: () => apiRequest<PatientSummary[]>('/patients'),
  search: (query: string) =>
    apiRequest<PatientSummary[]>('/patients/search', {
      method: 'POST',
      body: { query },
    }),
  get: (id: string) => apiRequest<Patient>(`/patients/${id}`),
  create: (input: PatientInput) =>
    apiRequest<Patient>('/patients', { method: 'POST', body: input }),
  update: (id: string, input: PatientInput) =>
    apiRequest<Patient>(`/patients/${id}`, { method: 'PUT', body: input }),
};
