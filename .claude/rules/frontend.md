---
paths:
  - 'apps/drana-website/**'
  - 'apps/dentaxlab-app/**'
  - 'apps/dentaxlab-website/**'
  - 'libs/**'
---

# Frontend (React 19, Vite 8, Tailwind 4)

- Function components and hooks; routing with `react-router-dom` v6 (don't move to v7).
- Tailwind 4: tokens live in CSS under `@theme`, not in a `tailwind.config.js`.
  No inline styles or repeated magic values; use tokens or shared components.
- `libs/ui` (`@org/ui`) is shared by drana.ro and the CRM: product-specific looks go
  in that app's own `styles.css`.
- Copy: the two sites keep it in `src/content/site-content.ts`; the CRM uses
  translation keys from `libs/dentaxlab-app/util-i18n` (`ro.ts`). Romanian everywhere.
- Dates, times and money via `Intl` (`ro-RO`, `Europe/Bucharest`); CRM helpers in
  `@org/dentaxlab-app-util-i18n`.
- CRM: data fetching only in `libs/dentaxlab-app/data-access-auth`; screens are mobile-first
  (44–48 px targets, 16 px inputs, `sm` = 801 px).
- Sites: pages must stay complete without JavaScript (pre-render), with their own
  title, meta description and canonical.
- Accessibility: a `<label>` for every field, visible focus, enough contrast,
  keyboard navigation, `alt` on images.
