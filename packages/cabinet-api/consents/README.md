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
  a form filled for a patient on one template version. Two steps: the
  consent before the procedure, the post-procedure sheet after it. Status
  `draft` → `signed` (or `refused`, final) → `completed`. Answers and
  signature images are sealed.
- Signing (Cristian, 2026-12-27): the patient signs each page (section) on
  its own, `POST /api/consents/:id/signatures`, once that page's required
  answers are in; the page's patient answers then lock. The doctor signs
  each step once, `POST /api/consents/:id/doctor-signature` (owner only):
  her saved signature goes on every doctor place of the step, it needs all
  required answers and patient signatures, and it closes the step.
- `ConsentPdfService` + `GET /api/consents/:id/pdf[?part=post]`: two PDFs
  (pdf-lib), made on request from the sealed data, so no plain copy is
  stored. The consent holds the forms signed before the procedure, the
  post-procedure sheet its own page; each ends with a verification page
  (document id, form version, SHA-256 of the form text, dates, signatures).
  The file's dates are the document's own. Each download is audited as
  `export`; the file name holds only the document id.
- Fonts: Liberation Sans (`fonts/`, SIL OFL, see `fonts/OFL.txt`), for the
  Romanian diacritics. The API build copies them to `dist/fonts`, the
  image to `/app/fonts`.
- `ConsentCopyService` + `PUT /api/consents/:id/copy { email | null }`,
  `POST /api/consents/:id/copy/send`: the patient confirms on the tablet
  where the signed copy goes (sealed). The doctor's signature on the post
  sheet sends it once through Brevo (`BREVO_API_KEY`,
  `MAIL_FROM`), with both PDFs attached. A refused form means no procedure:
  no e-mail. The message holds no medical data. A failed send is logged by
  document id and can be retried.
