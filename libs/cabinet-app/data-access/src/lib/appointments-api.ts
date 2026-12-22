import type { Appointment, AppointmentInput } from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** The agenda. Only dates travel in the URL. */
export const appointmentsApi = {
  list: (from: string, to: string) =>
    apiRequest<Appointment[]>(
      `/appointments?${new URLSearchParams({ from, to }).toString()}`,
    ),
  create: (input: AppointmentInput) =>
    apiRequest<Appointment>('/appointments', { method: 'POST', body: input }),
  /** One patient's visits, newest first (the record's history). */
  forPatient: (patientId: string) =>
    apiRequest<Appointment[]>(
      `/patients/${encodeURIComponent(patientId)}/appointments`,
    ),
  update: (id: string, input: AppointmentInput) =>
    apiRequest<Appointment>(`/appointments/${id}`, {
      method: 'PUT',
      body: input,
    }),
};
