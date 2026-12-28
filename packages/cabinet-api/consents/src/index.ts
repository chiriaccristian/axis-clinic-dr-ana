export { ConsentCrypto } from './lib/consent-crypto';
export { createConsentsRouter } from './lib/http';
export { SignaturesService } from './lib/signatures.service';
export type { SignatureOwner } from './lib/signatures.service';
export { bodyHash, TemplatesService } from './lib/templates.service';
export { DocumentsService } from './lib/documents.service';
export type { ConsentActor } from './lib/documents.service';
export { renderConsentPdf } from './lib/consent-pdf';
export type {
  ConsentFonts,
  ConsentPdfInput,
  ConsentPdfPart,
} from './lib/consent-pdf';
export { ConsentPdfService, readConsentFonts } from './lib/pdf.service';
export { ConsentCopyService, copyMessage } from './lib/copy.service';
export type { CopyEmail, CopyMailer } from './lib/copy.service';
export { RecommendationsService } from './lib/recommendations.service';
export type { StoredRecommendationImage } from './lib/recommendations.service';
export {
  recommendationText,
  renderRecommendationPdf,
} from './lib/recommendation-pdf';
export type { RecommendationPdfInput } from './lib/recommendation-pdf';
