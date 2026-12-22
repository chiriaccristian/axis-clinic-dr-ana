# @org/cabinet-app-feature-auth

Login of the practice app: `LoginPage` (Sign in with Google, the client ID
comes from `GET /api/auth/config`) and `RequireAuth`, which sends visitors
without a session to `/login` and back to where they were after login.
