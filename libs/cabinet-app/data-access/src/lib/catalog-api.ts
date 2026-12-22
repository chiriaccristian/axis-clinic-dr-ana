import type {
  Location,
  LocationInput,
  Procedure,
  ProcedureInput,
} from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** Locations and procedures of the practice (Settings). */
export const catalogApi = {
  locations: () => apiRequest<Location[]>('/locations'),
  createLocation: (input: LocationInput) =>
    apiRequest<Location>('/locations', { method: 'POST', body: input }),
  updateLocation: (id: string, input: LocationInput) =>
    apiRequest<Location>(`/locations/${id}`, { method: 'PUT', body: input }),
  procedures: () => apiRequest<Procedure[]>('/procedures'),
  createProcedure: (input: ProcedureInput) =>
    apiRequest<Procedure>('/procedures', { method: 'POST', body: input }),
  updateProcedure: (id: string, input: ProcedureInput) =>
    apiRequest<Procedure>(`/procedures/${id}`, { method: 'PUT', body: input }),
  /** Where the 22:00 e-mail goes; null when it is off. */
  digest: () => apiRequest<{ email: string | null }>('/settings/digest'),
  setDigest: (email: string | null) =>
    apiRequest<{ email: string | null }>('/settings/digest', {
      method: 'PUT',
      body: { email },
    }),
};
