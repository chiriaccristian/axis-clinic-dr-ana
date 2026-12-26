# @org/cabinet-api-consents

Digital consent forms of the practice API (`apps/cabinet-api`). Built in
steps (plan: patient consents signed on the clinic tablet, sent as PDF).

So far:

- `ConsentCrypto`: AES-256-GCM sealing of consent data with a key derived
  from `CABINET_DATA_KEY`, each blob bound to the ids it belongs to.
- `SignaturesService` + `GET/PUT/DELETE /api/settings/signature`: each
  user's own handwritten signature (PNG), drawn once in Settings and placed
  on the forms they sign. Only its owner can read or change it; changes
  are audited.
- `TemplatesService` + `/api/consent-templates`: the practice's forms,
  imported as files (`{ key, name, body }`, body = sections of typed blocks,
  see `ConsentTemplateBody` in `@org/cabinet-models`). The same key with a
  changed body becomes a new version; versions are never edited, since
  signed documents point at them. Form texts are data, never code.
- `DocumentsService` + `/api/patients/:id/consents`, `/api/consents/:id`:
  a form filled for a patient on one template version. Status
  `draft` → `signed` (or `refused`) → `completed`. Answers and signature
  images are sealed. A side's answers lock once that side has signed the
  stage; the doctor's block (owner only) takes a copy of her saved
  signature and needs the patient's signatures of the stage first.
- `ConsentPdfService` + `GET /api/consents/:id/pdf`: the signed form as a
  PDF (pdf-lib), made on request from the sealed data, so no plain copy is
  stored. One page per section, the post-procedure sheet only once
  completed, and a last page with the document id, form version, SHA-256
  of the form text, dates and signatures. The file's dates are the
  document's own. Each download is audited as `export`; the file name holds
  only the document id.
- Fonts: Liberation Sans (`fonts/`, SIL OFL, see `fonts/OFL.txt`), for the
  Romanian diacritics. The API build copies them to `dist/fonts`, the
  image to `/app/fonts`.
- `ConsentCopyService` + `PUT /api/consents/:id/copy { email | null }`,
  `POST /api/consents/:id/copy/send`: the patient confirms on the tablet
  where the signed copy goes (sealed). The signature that ends the form
  (refused, or completed) sends it once through Brevo (`BREVO_API_KEY`,
  `MAIL_FROM`), with the PDF attached; refused forms carry only the consent
  part. The message holds no medical data. A failed send is logged by
  document id and can be retried.
