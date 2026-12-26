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
