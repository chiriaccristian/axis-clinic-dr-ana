# @org/cabinet-api-auth

Login to the practice API with a Google account. Google proves who someone
is (`createGoogleVerifier` checks the ID token for this app's OAuth client
ID); the `users` table decides who may enter. Accounts come from
`CABINET_USERS` (`owner:doctor@example.com,admin:assistant@example.com`) and
are added at start-up by `AuthService.ensureSetup`.

Routes under `/api`: `POST /auth/google { credential }`, `POST /auth/logout`,
`GET /auth/me`. Sessions last 12 hours in an httpOnly, SameSite=Strict
cookie (`__Host-cabinet_session` over HTTPS); only a SHA-256 of the token
is stored. Other routes use `createRequireUser` and `currentUser`.

## Passkeys (fingerprint or Face ID)

`PasskeysService` (WebAuthn, `@simplewebauthn/server`) lets a user who is
logged in with Google add a device, then log in on it with its fingerprint,
face or screen lock. Only the public key is stored (`passkeys`); challenges
are single-use rows in `webauthn_challenges` that live 5 minutes, so several
API instances agree. User verification is required, the account must still
be active, and adding or removing a device is audited (`passkey`).

On only when `WEBAUTHN_ORIGIN` is set to the exact address of the app
(`GET /auth/config` then says `passkeys: true`). Routes: `POST
/auth/passkeys/login/options`, `POST /auth/passkeys/login { response }`
(rate-limited), and with a session `POST /auth/passkeys/register/options`,
`POST /auth/passkeys { response, name }`, `GET /auth/passkeys`, `DELETE
/auth/passkeys/:id` (own devices only). Specs use `FakeAuthenticator`, a
real P-256 key that answers like a phone.
