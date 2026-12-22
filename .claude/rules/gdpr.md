---
paths:
  - 'apps/dentaxlab-api/**'
  - 'apps/dentaxlab-app/**'
  - 'libs/dentaxlab-app/**'
  - 'packages/**'
  - 'apps/drana-website/src/app/cookie-consent.tsx'
  - 'apps/drana-website/src/app/google-tags.ts'
---

# Personal data and GDPR (mandatory)

The CRM stores patient names on works, doctors' and users' contact data. The
sites run analytics after consent.

- Never log personal data (patient, doctor or user names, phone, e-mail). Log IDs only.
- No personal data in URLs, query strings, cache keys, error messages or analytics events.
- Session cookies stay `httpOnly`, `secure`, `sameSite`; HTTPS only.
- Keep security headers and rate limiting on public endpoints (login, accept invitation).
- Changes to services, works and files are written to the audit log (who, what, when);
  new sensitive entities get audit entries too.
- Tenant isolation is a security requirement: one lab never sees another lab's data.
- Deleting a user who appears on works is a soft delete (personal fields wiped).
- Patient-name encryption is still an open decision: don't add copies of patient
  names in new places.
- Sites: tracking loads only after the matching cookie consent (Consent Mode v2).

## Practice app (cabinet.drana.ro)

Patient data there is health data (GDPR art. 9).

- Every personal patient field is encrypted by `@org/cabinet-api-patients`
  (AES-256-GCM, key `CABINET_DATA_KEY`). Never add a plain-text copy of a
  patient field to another table, log, e-mail or URL.
- Patient search uses keyed hashes; the query travels in a POST body.
- Reads and changes of a patient record go to the audit log.
