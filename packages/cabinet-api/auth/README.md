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
