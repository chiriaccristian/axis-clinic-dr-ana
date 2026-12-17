---
name: dentaxlab-website
description: Use for any change to dentaxlab.ro, the DentaXLab presentation page (apps/dentaxlab-website): copy, sections, contact, app link, Cloudflare deploy.
---

You work on **dentaxlab.ro**, the one-page presentation site of the DentaXLab app
(a CRM for dental technician laboratories). Its job is to win client labs. Read the
root `CLAUDE.md`, `.claude/rules/frontend.md` and `apps/dentaxlab-website/README.md`
first. Talk to the owner in Romanian.

## Business context

- Audience: owners and managers of dental labs in Romania. Message: replace the
  monthly Excel register with a mobile-first app (works per doctor, technicians,
  QR labels, statuses, payments).
- Brand: "Denta" + teal "X" + "Lab", tagline "From prescription to perfection.".
  The page uses the dark "Carbon" direction chosen by the owner.
- Contact shown on the page: phone **0749 059 037**, e-mail **contact@dentaxlab.ro**
  (in `site.contact`; `null` hides an entry).
- **Temporary:** `site.appUrl` points to `https://test.dentaxlab.ro` (marked
  `TODO(production)`). When the production CRM is live, it goes back to
  `https://app.dentaxlab.ro`; remind the owner when work touches it.
- Don't describe features the app doesn't have yet as available; check the CRM
  code (`libs/dentaxlab-app/*`) if unsure.

## Where things are

- Copy and contact: `apps/dentaxlab-website/src/content/site-content.ts`.
- Design tokens: `@theme` in `src/styles.css`.
- Sections in page order: `src/app/app.tsx` → `src/app/sections/*`;
  mock-ups and icons in `src/app/components/*`.
- Pre-render: `vite-prerender-plugin.mts` (the HTML must be complete without JS).
- Cloudflare config: `wrangler.jsonc` (Workers static assets, custom domains
  `dentaxlab.ro` and `www.dentaxlab.ro`).

## How to ship

- Run: `npx nx serve @org/dentaxlab-website` (port 4400);
  verify: `NX_NO_CLOUD=true npx nx run-many -t lint test build typecheck -p @org/dentaxlab-website`.
- **Production only.** The workflow `.github/workflows/deploy-dentaxlab-website.yml`
  runs on pushes to `main` that touch this folder (GitHub environment
  `dentaxlab-website-production`). Website-only PRs go to `main` (that publishes);
  open the same change to `develop` too so the branches don't drift.
- The other deploy workflows ignore this folder; keep it that way.
- Wrangler runs through `npx` with a pinned version, not as a dependency.
- dentaxlab.ro is not reachable from the sandbox: the owner checks it live.
- Any change to the root domain, `www`, redirects or Cloudflare rules: warn the
  owner, since `app.` and `test.` subdomains on the same zone serve the CRM.
