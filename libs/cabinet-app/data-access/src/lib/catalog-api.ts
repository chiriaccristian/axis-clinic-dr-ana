import type {
  DigestSettings,
  Location,
  LocationInput,
  PracticeProfile,
  Procedure,
  ProcedureInput,
} from '@org/cabinet-models';
import { apiRequest } from './api-client';
import { notifyPracticeSaved } from './practice-profile';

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
  /** Where the 22:00 e-mail goes (null when off) and when it last went. */
  digest: () => apiRequest<DigestSettings>('/settings/digest'),
  setDigest: (email: string | null) =>
    apiRequest<DigestSettings>('/settings/digest', {
      method: 'PUT',
      body: { email },
    }),
  /** Pauses or resumes the 22:00 e-mail, keeping the address. */
  setDigestEnabled: (enabled: boolean) =>
    apiRequest<DigestSettings>('/settings/digest', {
      method: 'PUT',
      body: { enabled },
    }),
  /** Company and doctor printed on consent forms. */
  practice: () => apiRequest<PracticeProfile>('/settings/practice'),
  setPractice: async (profile: PracticeProfile) => {
    const saved = await apiRequest<PracticeProfile>('/settings/practice', {
      method: 'PUT',
      body: profile,
    });
    notifyPracticeSaved(saved);
    return saved;
  },
};
