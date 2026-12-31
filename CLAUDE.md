# CLAUDE.md

Instructions for AI agents working in this repository.
Detailed rules per area in `.claude/rules/`, each loaded only for its folders:
`backend.md` (API), `frontend.md` (the three React apps and libs), `testing.md`
(specs and test config), `gdpr.md` (personal data: API, CRM, site tracking).
Specialised subagents, one per product: `.claude/agents/` (see "Subagents" below).

## What this repository holds

One Nx monorepo, two businesses, four products (the fourth in progress). The owner (Cristian) talks in
**Romanian**; answer him in Romanian, keep code and code comments in English.

| Product                                                | Folder                                                                                 | Nx project                                    | Domain                                            | Deploy                                                                                                             |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **drana.ro** – Facial Harmony Clinic site              | `apps/drana-website`                                                                   | `@org/drana-website`                          | drana.ro                                          | `deploy-drana-website.yml` → cPanel (FTP), only tag `drana-v*` on `develop`                                        |
| **DentaXLab website** – presentation page              | `apps/dentaxlab-website`                                                               | `@org/dentaxlab-website`                      | dentaxlab.ro (+ www)                              | `deploy-dentaxlab-website.yml` → Cloudflare Workers, on `main` only                                                |
| **DentaXLab app** – CRM for dental labs                | `apps/dentaxlab-app`, `libs/dentaxlab-app/*`, `apps/dentaxlab-api`, `packages/api/*`   | `@org/dentaxlab-app`, `@org/dentaxlab-api`, … | app.dentaxlab.ro (prod), test.dentaxlab.ro (test) | `deploy-dentaxlab-api.yml` → Google Cloud Run: `develop` → env `test`, `main` → env `production` (manual approval) |
| **Cabinet app** – Dr. Ana's practice app (in progress) | `apps/cabinet-app`, `libs/cabinet-app/*`, `apps/cabinet-api`, `packages/cabinet-api/*` | `@org/cabinet-app`, `@org/cabinet-api`, …     | cabinet.drana.ro (planned)                        | not deployed yet                                                                                                   |

Shared code: `libs/ui` (`ui`, `@org/ui`, used by **both** drana.ro and the CRM),
`packages/shared/models` (`@org/models`, types + validation shared by CRM and API),
`packages/shared/test-utils`.

### 1. drana.ro – "Facial Harmony Clinic by Dr. Ana"

- Presentation site of **Dr. Ana Gavrilița**, oral and maxillofacial surgeon, Galați.
  Legal entity: AXIS CLINIC BY DR ANA SRL.
- Two directions on one domain: **estetică facială** (Facial Harmony, with prices)
  and **chirurgie maxilo-facială** (no prices: she operates in partner clinics).
  Long term: umbrella "Harmony Clinic by Dr. Ana" (Dental / Surgical / Facial Harmony).
- Booking is via **WhatsApp** on the single brand number (plus phone and e-mail);
  there is no online booking backend. Contact e-mail: `contact@drana.ro`.
- All copy, prices, contact data, tracking IDs and the seasonal promo live in
  `apps/drana-website/src/content/site-content.ts`. Pages are pre-rendered at build.
- Romanian medical advertising rules (CMR code of ethics) apply: informative tone,
  no promised results or guarantees, no before/after or patient photos without
  written consent, the doctor's image not tied to discounts, no medical advice or
  consultations over WhatsApp.
- Tracking (GTM, GA4, Google Ads) loads only after cookie consent (Consent Mode v2).

### 2. DentaXLab website – dentaxlab.ro

- One static, pre-rendered page that presents the DentaXLab app to dental labs.
  Copy and contact in `apps/dentaxlab-website/src/content/site-content.ts`.
- Production only (no test environment). Details: `apps/dentaxlab-website/README.md`.

### 3. DentaXLab app – CRM for dental technician laboratories

- Replaces a lab's monthly Excel work register: works (orders) per doctor-client,
  work items priced from the lab's services catalog, technicians per work, QR labels,
  payment status. Planned next: payments, monthly reports, Excel history import.
- **Tenant = one laboratory.** Roles (`Role` in `packages/shared/models`):
  `super_admin` (platform owner, no tenant), `manager` (lab manager), `technician`.
- **Mobile-first**: it is used mostly on phones.
- The Express API (`apps/dentaxlab-api`) also serves the CRM build in the container image.

### 4. Cabinet app – cabinet.drana.ro (in progress)

- Dr. Ana's own practice app: appointments at the partner clinics where she
  works (surgery and aesthetics), patient history with photos, an internal
  income/expense register and a 22:00 (Europe/Bucharest) e-mail with the next
  day's agenda. Users: Dr. Ana and Cristian (her assistant, full access).
- Mobile-first like the CRM, in the drana.ro palette (`@org/ui` tokens). UI text
  in `libs/cabinet-app/util-i18n`. Dev: `nx serve @org/cabinet-app` (port 4500,
  proxies `/api` to `@org/cabinet-api` on 3334).
- **Separate from DentaXLab**: own database, bucket and Google Cloud projects.
  Patient data is health data (GDPR art. 9): see `.claude/rules/gdpr.md`.
- **Coverage gate 90%** on lines, branches, functions and statements for every
  cabinet project (Cristian, 2026-12-22); only `main.ts` wiring is excluded.
- Plan (Romanian): https://claude.ai/artifact/GCua2R3teKzNVLM9v3VmBT

## Stack and limits

Nx 23 monorepo with npm workspaces · Node >= 24 · TypeScript 6 strict · React 19 + react-router-dom 6 + Vite 8 + Tailwind 4 · Express 4 + esbuild · PostgreSQL (Cloud SQL) + Drizzle ORM / drizzle-kit · Google Cloud Storage for files · Brevo for transactional e-mail · Vitest 4 (PGlite for DB tests), Supertest, Playwright · ESLint 9 flat config, Prettier.

- **No major version upgrades** (React Router 7, Express 5, etc.) and no new dependencies without explaining why and getting approval.
- Authentication is in-house (`packages/api/auth`, httpOnly cookie sessions). Don't swap providers without a decision.
  The cabinet app logs in with Google (Cristian, 2026-12-22): `packages/cabinet-api/auth`,
  `google-auth-library`, accounts allow-listed in `CABINET_USERS`.

## Branches, PRs and releases

- Feature PRs target **`develop`**. `develop` deploys the API + CRM to the test environment.
- `main` is production for DentaXLab (website + app). Because `develop` carries unreleased
  CRM work, a **dentaxlab.ro-only release** is a branch from `main` with cherry-picks,
  PR'd to `main`, plus the same change to `develop`.
- drana.ro is released **only** from `develop` with a `drana-v*` tag; pushes to `main`
  don't publish it (steps: `deploy/drana-website/README.md`). The cabinet app has its
  own `cabinet-v*` tag.
- `deploy-dentaxlab-api.yml` ignores `apps/dentaxlab-website/**`;
  the website workflow runs only for its own folder.
- Cristian is the PR author on GitHub: assign him, don't request his review (it fails).
- CI (`ci.yml`): `nx format:check`, `tools/check-dockerfile-workspaces.mjs`,
  `nx run-many -t lint test build typecheck`. A new workspace package must also be
  added to `deploy/cloud-run/Dockerfile`.

## Monorepo organization

- Run `npx nx show projects` before writing code; don't assume project names (they carry the `@org/` prefix).
- Naming rule for new apps: `apps/<product>-<role>` (role: website/app/api/admin/mobile), workflow `deploy-<same-name>.yml`, own libs under `libs/<app-name>/*`. All apps follow it (`drana-website`, `dentaxlab-website`, `dentaxlab-app`, `dentaxlab-api`). Exception: the API libraries stay in `packages/api/*` (`@org/api-*`).
- `apps/` contain only composition (routing, bootstrap, config). Logic lives in `libs/` or `packages/` (the two presentation sites keep their sections inside the app).
- Library types and what they may import:
  - `feature-*` → `ui`, `data-access`, `util`
  - `ui-*` → only `util` (no data fetching)
  - `data-access-*` → `util` and shared types
  - `util-*` → nothing internal
- Types and validation schemas shared by frontend and backend live in `packages/shared/*` (single source of truth).
- Projects carry Nx tags (`scope:*`, `type:*`). `@nx/enforce-module-boundaries` is on, but its constraint still allows every tag, so respect the import table above yourself.
- Cross-project imports only via the package name (`@org/...`), never via relative paths that leave the project.
- New projects only through Nx generators (`npx nx g @nx/react:lib ...`, `npx nx g @nx/node:lib ...`).
- Don't restyle `@org/ui` for one product: it is shared by drana.ro and the CRM.

## Commands

```bash
npx nx serve @org/drana-website                 # drana.ro, http://localhost:4200
npx nx serve @org/dentaxlab-app                    # CRM, http://localhost:4300
npx nx serve @org/dentaxlab-website      # dentaxlab.ro, http://localhost:4400
npx nx serve @org/dentaxlab-api
npx nx run-many -t serve -p @org/cabinet-api @org/cabinet-app  # cabinet, http://localhost:4500 (setup: apps/cabinet-app/README.md)
npx nx run-many -t lint test build typecheck -p <project>
npx nx affected -t lint test build typecheck   # must pass before calling a task done
npx nx format:write
```

Set `NX_NO_CLOUD=true` in the sandbox. The pinned Playwright needs
`executablePath: '/opt/pw-browsers/chromium'` there. drana.ro and dentaxlab.ro
can't be reached from the sandbox: the owner checks the live sites.

## Subagents

| Agent               | Use it for                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `drana-website`     | anything in `apps/drana-website` (drana.ro)                                                                        |
| `dentaxlab-website` | anything in `apps/dentaxlab-website` (dentaxlab.ro)                                                                |
| `dentaxlab-app`     | the CRM: `apps/dentaxlab-app`, `libs/dentaxlab-app/*`, `apps/dentaxlab-api`, `packages/api/*`, `packages/shared/*` |

## General conventions

- No `any` (use `unknown` + narrowing), no `@ts-ignore`.
- Code in **English**; user-facing text in **Romanian** (CRM through translation keys in `libs/dentaxlab-app/util-i18n`; the sites keep copy in their `site-content.ts`).
- Files `kebab-case`, components `PascalCase`, hooks `useCamelCase`.
- No leftover `console.log`.
- Business data (names, prices, contacts, copy, colours) comes from content/config files or the database, not from components.
- Test data and examples are always fictional; never put real patient or real lab-client names in the repo.

## How to work

- Read the existing code in the area and follow its style.
- Small, focused changes; don't refactor unrelated code.
- For larger features, propose a short plan first (libraries, data models, endpoints).
- Don't change `nx.json`, `tsconfig.base.json`, the ESLint config or CI without saying why.
- Don't run destructive commands (deleting data, `git push --force`, migrations against real environments).
- When finished, summarize what changed and which decisions remain open.
