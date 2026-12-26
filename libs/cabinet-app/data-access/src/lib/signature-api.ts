import type { SignatureSettings } from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** The logged-in user's own signature, placed on the forms they sign. */
export const signatureApi = {
  get: () => apiRequest<SignatureSettings>('/settings/signature'),
  save: (image: string) =>
    apiRequest<SignatureSettings>('/settings/signature', {
      method: 'PUT',
      body: { image },
    }),
  remove: () => apiRequest<void>('/settings/signature', { method: 'DELETE' }),
};
