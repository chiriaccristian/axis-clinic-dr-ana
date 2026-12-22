# Cabinet app (cabinet.drana.ro)

Dr. Ana's practice app: agenda, patients, money, settings. React + Vite +
Tailwind, mobile-first, in the drana.ro palette. It talks to the practice
API (`apps/cabinet-api`) under `/api`. UI text lives in
`libs/cabinet-app/util-i18n`.

## Run it on localhost

You need Node 24, a local PostgreSQL and, to log in, a Google OAuth client
ID. The commands below run from the repository root.

### 1. Install the packages (once)

```bash
npm install
```

### 2. Start PostgreSQL and create the database (once)

On a Mac, the simplest is [Postgres.app](https://postgresapp.com): install
it, press **Initialize**, then:

```bash
createdb cabinet
```

With Homebrew instead: `brew install postgresql@16`, then
`brew services start postgresql@16` and `createdb cabinet`.

The API creates the tables itself (migrations) when it starts.

### 3. Get a Google client ID for localhost (once)

Login is "Sign in with Google", so the button needs a client ID that
allows `localhost`:

1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials)
   in the practice's project (or any project of yours, for local tests).
2. **Create credentials → OAuth client ID**, type **Web application**.
3. Under **Authorized JavaScript origins** add both
   `http://localhost` and `http://localhost:4500`. No redirect URI is needed.
4. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`).

If the consent screen is in "Testing", add your Google account as a test user.

### 4. Write `apps/cabinet-api/.env` (once)

Copy the example and fill it in:

```bash
cp apps/cabinet-api/.env.example apps/cabinet-api/.env
openssl rand -base64 32   # paste the output as CABINET_DATA_KEY
```

| Variable           | Local value                                                          |
| ------------------ | -------------------------------------------------------------------- |
| `DATABASE_URL`     | `postgres://localhost:5432/cabinet` (Postgres.app needs no password) |
| `GOOGLE_CLIENT_ID` | the client ID from step 3                                            |
| `CABINET_USERS`    | `owner:your.address@gmail.com`: the Google accounts that may log in  |
| `CABINET_DATA_KEY` | the `openssl` output; it encrypts patient data                       |

`.env` is ignored by git: it never reaches the repository. Use only test
data locally. If you change `CABINET_DATA_KEY`, records saved with the old
key can no longer be read: drop the database (`dropdb cabinet && createdb cabinet`).

### 5. Start the API and the app

```bash
NX_NO_CLOUD=true npx nx run-many -t serve -p @org/cabinet-api @org/cabinet-app
```

Wait for `[ ready ] http://localhost:3334` (API) and
`Local: http://localhost:4500/` (app), then open
**http://localhost:4500**. The app forwards `/api` to the API on port 3334.

Log in with an account listed in `CABINET_USERS`. Stop both with `Ctrl+C`.

### When something does not work

| You see                                          | Check                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------- |
| `API failed to start: ... ECONNREFUSED ...:5432` | PostgreSQL is not running (step 2).                               |
| `CABINET_DATA_KEY must be 32 bytes in base64`    | Paste the full `openssl rand -base64 32` output (step 4).         |
| `GOOGLE_CLIENT_ID is required`                   | `apps/cabinet-api/.env` is missing or misnamed (step 4).          |
| Google button missing, "origin is not allowed"   | Both localhost origins are in the client ID (step 3).             |
| "Contul acesta Google nu are acces la cabinet."  | The address is not in `CABINET_USERS`; restart after changing it. |
| `http proxy error: /api/...` in the app's output | The API is not running: start both with the command in step 5.    |

## Checks

```bash
NX_NO_CLOUD=true npx nx run-many -t lint test build typecheck -p @org/cabinet-app
```

Every cabinet project must keep 90% coverage on lines, branches, functions
and statements.
