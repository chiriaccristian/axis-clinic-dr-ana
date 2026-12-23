import type { Recall } from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** Patients due to come back after a procedure with a recall interval. */
export const recallsApi = {
  list: () => apiRequest<Recall[]>('/recalls'),
  dismiss: (appointmentId: string) =>
    apiRequest<void>(`/recalls/${encodeURIComponent(appointmentId)}/dismiss`, {
      method: 'POST',
    }),
};
