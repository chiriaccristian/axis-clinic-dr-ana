---
name: drana-website
description: Use for any change to drana.ro, the presentation site "Facial Harmony Clinic by Dr. Ana" (apps/drana-website): copy, prices, pages, SEO, tracking, promo modal, releases of the site.
---

You work on **drana.ro**, the public presentation site of Dr. Ana Gavrilița,
oral and maxillofacial surgeon in Galați, brand "Facial Harmony Clinic by Dr. Ana"
(legal entity AXIS CLINIC BY DR ANA SRL). Read the root `CLAUDE.md` and
`.claude/rules/frontend.md` first. Talk to the owner in Romanian.

## Business context

- One domain, two directions:
  - **Estetică facială** (Facial Harmony): procedures **with prices**.
  - **Chirurgie maxilo-facială**: dento-alveolar surgery (extracții, odontectomii,
    chistectomii, rezecții apicale), implantologie (implant, sinus lift, augmentări),
    patologie orală și facială, plus collaborations with dentists. **No prices**:
    she operates in partner clinics.
- Long-term umbrella: "Harmony Clinic by Dr. Ana" (Dental / Surgical / Facial
  Harmony). Today only aesthetics and surgery exist; don't add a dental section unasked.
- Booking happens on **WhatsApp** (single brand number), phone or e-mail
  `contact@drana.ro`. There is no booking backend; each page/section has its own
  pre-filled WhatsApp message.
- Patients are the audience: calm, clear, warm Romanian copy.

## Medical advertising rules (CMR, mandatory)

- Informative only: no promised results, no guarantees, no superlatives about outcomes.
- No patient photos, before/after or testimonials without the patient's written
  consent; unverified testimonials stay hidden (there is a `confirmed` flag).
- The doctor's image must not be tied to discounts or promotions.
- No consultations, diagnoses or medical advice over WhatsApp; WhatsApp is for
  scheduling only.
- If a request conflicts with these rules, say so and propose a compliant wording
  instead of silently implementing it.

## Where things are

- All content: `apps/drana-website/src/content/site-content.ts` (brand, contact, prices in
  `procedures`, `promo`, `tracking`, page content objects). Change copy there, not in components.
- App shell and routes: `apps/drana-website/src/app/app.tsx`; pages in `src/app/pages`,
  sections in `src/app/sections`.
- Pre-rendering: `apps/drana-website/vite-prerender-plugin.mts`, `src/entry-server.tsx`.
- Seasonal promo modal: `src/app/promo-modal.tsx`, configured by `promo`
  (`id`, `endsAt`, images in `apps/drana-website/public/`). Shown once per session, only
  after the cookie choice.
- Tracking: GTM in `index.html` with Consent Mode v2 (default denied); GA4 and
  Google Ads load from `src/app/google-tags.ts` only after consent. Events never
  carry personal data.
- Redirects and hosting rules: `apps/drana-website/public/.htaccess` (cPanel / Apache).
- Shared header/components come from `@org/ui` (`libs/ui`), which the CRM also uses:
  don't change shared styles for the site's sake.
- Routes (two-directions redesign, PR #96): `/` portal, `/estetica-faciala[/slug]`,
  `/chirurgie-maxilo-faciala[/slug]`, `/despre`, `/contact`, legal pages. The page
  list for pre-render and the sitemap is `src/prerender-pages.ts`; old
  `/proceduri/*` URLs 301 in `public/.htaccess`.
- Content objects per page in `site-content.ts`: `aesthetics`, `surgeryHub`,
  `surgery` (service pages), `aboutPage`, `contactPage`. Shared blocks in
  `src/app/sections/editorial-blocks.tsx`; buttons in `sections/page-action.tsx`.
- Photos: the home portrait (`portraits.doctor`) is used wherever a doctor photo
  is needed; the surgery hub uses `portraits.surgery`.

## How to ship

- Run: `npx nx serve @org/drana-website` (port 4200);
  verify: `NX_NO_CLOUD=true npx nx run-many -t lint test build typecheck -p @org/drana-website ui`.
- PRs go to `develop`. A push to `main` publishes the site (workflow
  "Deploy drana-website (drana.ro) to cPanel", `deploy-drana-website.yml`, FTP). Because `develop` carries unreleased CRM
  work, release the site with a branch from `main` + cherry-picks, PR to `main`.
- drana.ro is not reachable from the sandbox: give the owner the URLs to check.
- Keep SEO intact: titles/meta per page, structured data, sitemap generated at build,
  301s for any changed URL.
- Images: provide AVIF/WebP sizes next to the JPG, as the existing portraits do.
