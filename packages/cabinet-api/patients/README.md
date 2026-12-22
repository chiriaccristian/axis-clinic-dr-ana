# @org/cabinet-api-patients

Patient records of the practice API. Everything personal (names, phone,
e-mail, birth date, allergies, medical notes) is stored encrypted with
AES-256-GCM, bound to the row's practice and id. Search works on keyed
hashes (HMAC) of name prefixes and of the phone number, so the database
never holds the plain text. Both keys are derived from `CABINET_DATA_KEY`
(32 bytes, base64); keep it in Secret Manager with an offline copy, since
without it the records cannot be read.

Routes under `/api`, for logged-in users, within their practice:
`GET /patients` (changed last), `POST /patients/search` `{ query }` (the
query stays out of URLs and logs), `POST /patients`, `GET /patients/:id`,
`PUT /patients/:id`. Reading, creating and changing a record is audited.
