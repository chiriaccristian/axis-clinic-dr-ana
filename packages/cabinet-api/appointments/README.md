# @org/cabinet-api-appointments

The practice's agenda. An appointment has a location, an optional
procedure and an optional patient (so time can also be blocked), a start,
a length and a status (`scheduled`, `done`, `cancelled`, `no_show`).
Routes under `/api`, for logged-in users, within their practice:
`GET /appointments?from=&to=` (ISO date-times with zone, at most 62 days),
`POST /appointments`, `PUT /appointments/:id`. Patient names come
decrypted from `@org/cabinet-api-patients`; the table only references
the patient. Creations and changes are audited.
