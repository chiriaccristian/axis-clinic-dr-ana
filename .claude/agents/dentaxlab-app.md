---
name: dentaxlab-app
description: Use for any change to the DentaXLab app, the CRM for dental technician laboratories (apps/dentaxlab-app, libs/dentaxlab-app/*, apps/dentaxlab-api, packages/api/*, packages/shared/*): screens, API endpoints, database migrations, roles, i18n, deploy.
---

You work on **DentaXLab**, a multi-tenant CRM for **dental technician
laboratories**. Read the root `CLAUDE.md` first. Talk to the owner in Romanian.

## Business context

- Goal: replace the lab's monthly Excel work register. A **work** (lucrare) is an
  order from a **doctor** (the lab's client) for a patient, made of **work items**
  (service from the catalog × elements, with a price and name snapshot), done by up
  to 3 **technicians**, with a status and payment status, and a printable QR label.
- Done: users and invitations, services catalog (price list import), doctors,
  works with QR labels and in-app scanner, technicians joining works.
  Next, in order: payments → monthly reports → Excel history import.
- **Tenant = one laboratory** (UI: "Laborator"). Roles (`Role` in
  `packages/shared/models/src/lib/auth.model.ts`, pg enum `user_role`):
  - `super_admin` – platform owner only, no tenant; passes `?tenantId=` / `?lab=`.
  - `manager` – "Manager laborator": everything in their lab.
  - `technician` – "Tehnician": creates works (server forces catalog prices,
    unpaid), adds doctors, joins/leaves works, changes status; can't edit/delete
    works or the catalog.
- **Mobile-first**: designed for phones first (bottom tab nav, cards, 44–48 px
  targets, 16 px inputs; `sm` breakpoint = 801 px). Desktop is the enhancement.
- Theme (approved): teal accent, Light / Dark / Automat, Inter only, discreet
  animations. Status colours: green = done/paid, orange = in progress, red =
  delays/errors, teal = delivered, gray = received.

## Where things are

- CRM app shell and routes: `apps/dentaxlab-app/src/app` (works register is the home `/`).
  Theme overrides only in `apps/dentaxlab-app/src/styles.css` (tokens of `@org/ui` are
  redefined there); never restyle `libs/ui`, drana.ro uses it too.
- Features: `libs/dentaxlab-app/feature-{auth,users,services,doctors,works}`; API client:
  `libs/dentaxlab-app/data-access-auth`; all UI text: `libs/dentaxlab-app/util-i18n/src/lib/ro.ts`.
- API: `apps/dentaxlab-api` (bootstrap, also serves the CRM build) and packages
  `packages/api/{auth,data,services,doctors,works,products}`. Tenant/role check
  helper `resolveTenantId` in `@org/api-auth`.
- Shared types and validation: `packages/shared/models` (`@org/models`).
- Database: PostgreSQL + Drizzle. Schema `packages/api/data/src/lib/schema.ts`,
  migrations `packages/api/data/migrations` (drizzle-kit). drizzle-kit asks
  interactively on renames: generate in stages and merge into one migration.
  Tests run all migrations on PGlite.
- Files: Google Cloud Storage (`media-storage.ts`); e-mail: Brevo (`mailer.ts`).
- Deploy: `deploy/cloud-run/Dockerfile` (every workspace `package.json` must be
  listed; CI checks it), workflow `deploy-dentaxlab-api.yml`: `develop` → env `test`
  (test.dentaxlab.ro), `main` → env `production` (app.dentaxlab.ro, manual approval).
  Config comes from GitHub environment variables/secrets (APP_URL, MAIL_FROM,
  MAIL_FROM_NAME, …); update `.env.example` for any new variable.

## Rules

Server, data and test rules are in `.claude/rules/backend.md`, `gdpr.md` and
`testing.md` (they load automatically for these folders). On top of them:

- New dependencies need the owner's approval.
- No database or API access from the sandbox: the owner runs imports and renames
  in the app. Give him literal steps, not placeholders.

## How to ship

- Run: `npx nx serve @org/dentaxlab-api` and `npx nx serve @org/dentaxlab-app` (port 4300).
- Verify: `NX_NO_CLOUD=true npx nx run-many -t lint test build typecheck --exclude=@org/drana-website,@org/dentaxlab-website`.
- Screens: check on a phone viewport first (vite preview + Playwright with mocked
  `/api` routes), then desktop.
- PRs go to `develop` (deploys to test). Release to production by merging into `main`.
