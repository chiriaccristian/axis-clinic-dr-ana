import type {
  ConsentTemplate,
  ConsentTemplateDetail,
} from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** The practice's consent forms. */
export const consentsApi = {
  templates: () => apiRequest<ConsentTemplate[]>('/consent-templates'),
  template: (id: string) =>
    apiRequest<ConsentTemplateDetail>(`/consent-templates/${id}`),
  /** A form file as exported: { key, name, body }. Checked by the API. */
  importTemplate: (input: unknown) =>
    apiRequest<ConsentTemplateDetail>('/consent-templates', {
      method: 'POST',
      body: input,
    }),
  setTemplateActive: (id: string, active: boolean) =>
    apiRequest<ConsentTemplateDetail>(`/consent-templates/${id}/active`, {
      method: 'PUT',
      body: { active },
    }),
};
