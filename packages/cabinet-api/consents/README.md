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
