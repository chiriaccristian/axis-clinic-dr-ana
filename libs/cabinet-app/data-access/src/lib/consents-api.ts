import type {
  ConsentAnswers,
  ConsentDocument,
  ConsentDocumentSummary,
  ConsentStage,
  ConsentTemplate,
  ConsentTemplateDetail,
  ImageConsent,
  RecommendationImage,
} from '@org/cabinet-models';
import { apiRequest } from './api-client';

/** The signed files of a form: consent, post sheet, recommendations sheet. */
export type ConsentPdfPart = 'consent' | 'post' | 'recommendations';

/** Whether a form places details on a sheet, and the sheet's picture. */
export interface RecommendationsInfo {
  layout: boolean;
  image: RecommendationImage | null;
}

const partQuery = (part: ConsentPdfPart) =>
  part === 'consent' ? '' : `?part=${part}`;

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

  /** The form's recommendations sheet: layout in the form, picture apart. */
  recommendations: (id: string) =>
    apiRequest<RecommendationsInfo>(`/consent-templates/${id}/recommendations`),
  /** Puts (or replaces) the sheet's picture, a JPEG or PNG file. */
  uploadRecommendationImage: (id: string, file: Blob) =>
    apiRequest<RecommendationImage>(
      `/consent-templates/${id}/recommendations/image`,
      { method: 'PUT', file },
    ),
  removeRecommendationImage: (id: string) =>
    apiRequest<void>(`/consent-templates/${id}/recommendations/image`, {
      method: 'DELETE',
    }),
  /** The sheet's picture, as uploaded, for a preview. */
  recommendationImageUrl: (id: string) =>
    `/api/consent-templates/${id}/recommendations/image`,

  /** May the patient's images be published; null before any signed form. */
  imageConsent: (patientId: string) =>
    apiRequest<ImageConsent | null>(`/patients/${patientId}/image-consent`),
  /** A patient's filled forms, newest first. */
  forPatient: (patientId: string) =>
    apiRequest<ConsentDocumentSummary[]>(`/patients/${patientId}/consents`),
  /** Starts a form for a patient on the template's latest version. */
  start: (patientId: string, templateId: string) =>
    apiRequest<ConsentDocument>(`/patients/${patientId}/consents`, {
      method: 'POST',
      body: { templateId },
    }),
  document: (id: string) => apiRequest<ConsentDocument>(`/consents/${id}`),
  /** Saves the answers given; an empty value clears one. */
  saveAnswers: (id: string, stage: ConsentStage, answers: ConsentAnswers) =>
    apiRequest<ConsentDocument>(`/consents/${id}/answers`, {
      method: 'PUT',
      body: { stage, answers },
    }),
  /** The patient signs one place with a drawing. */
  sign: (id: string, blockId: string, image: string) =>
    apiRequest<ConsentDocument>(`/consents/${id}/signatures`, {
      method: 'POST',
      body: { blockId, image },
    }),
  /** The doctor's saved signature on every doctor place of the open step. */
  signAsDoctor: (id: string) =>
    apiRequest<ConsentDocument>(`/consents/${id}/doctor-signature`, {
      method: 'POST',
    }),
  /** Where the patient wants the signed copy; null for none. */
  setCopy: (id: string, email: string | null) =>
    apiRequest<ConsentDocument>(`/consents/${id}/copy`, {
      method: 'PUT',
      body: { email },
    }),
  /** Sends the copy now (it also goes by itself when the form ends). */
  sendCopy: (id: string) =>
    apiRequest<ConsentDocument>(`/consents/${id}/copy/send`, {
      method: 'POST',
    }),
  /** Throws away a draft nobody signed yet. */
  discard: (id: string) =>
    apiRequest<void>(`/consents/${id}`, { method: 'DELETE' }),
  /** Where a signed file opens: consent, post sheet or recommendations. */
  pdfUrl: (id: string, part: ConsentPdfPart = 'consent') =>
    `/api/consents/${id}/pdf${partQuery(part)}`,
  /** The app page that shows a signed file, with a way back (Închide). */
  viewerPath: (id: string, part: ConsentPdfPart = 'consent') =>
    `/consents/${id}/pdf${partQuery(part)}`,
};
