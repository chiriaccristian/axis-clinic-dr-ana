# DentaXLab website (dentaxlab.ro)

Presentation page for DentaXLab, used when prospecting dental labs. It is a
single static page: React + Vite + Tailwind, pre-rendered at build time so the
HTML is complete without JavaScript. The CRM itself lives in `apps/dentaxlab-app` and is
served at `app.dentaxlab.ro`. Until the CRM goes to production, the page's
"Intră în aplicație" link (`site.appUrl`) points to `test.dentaxlab.ro`:
change it back when production is live.

## Where things are

| What                            | Where                                            |
| ------------------------------- | ------------------------------------------------ |
| All copy (Romanian), contact    | `src/content/site-content.ts`                    |
| Colours, fonts (design tokens)  | `@theme` in `src/styles.css`                     |
| Page sections, in page order    | `src/app/app.tsx` → `src/app/sections/*`         |
| Phone mock-up, QR label, icons  | `src/app/components/*`                           |
| Pre-render step                 | `vite-prerender-plugin.mts`                      |
| Cloudflare deploy configuration | `wrangler.jsonc`                                 |
| Deploy workflow                 | `.github/workflows/deploy-dentaxlab-website.yml` |

The demo phone number and e-mail are in `site.contact`; setting one to `null`
hides it.

## Commands

```bash
npx nx serve @org/dentaxlab-website     # http://localhost:4400
npx nx run-many -t lint test build typecheck -p @org/dentaxlab-website
```

## Deploy

One environment only: production. A push to `main` that changes this folder
runs the workflow, which builds the page and uploads `dist/` to Cloudflare
(Workers with static assets, no server code). It can also be started by hand
from the Actions tab. The other deploy workflows ignore changes to this
folder, so a website change does not redeploy drana.ro or the API.

Until the GitHub environment below has its values, the workflow skips the
deploy with a notice.

### One-time setup

1. **Cloudflare API token.** Cloudflare dashboard → My Profile → API Tokens →
   Create Token → template "Edit Cloudflare Workers". Limit it to your account
   and to the zone `dentaxlab.ro`, and add the permission Zone → DNS → Edit
   (needed to attach the custom domains).
2. **Account ID.** Cloudflare dashboard → Workers & Pages → the Account ID on
   the right.
3. **GitHub environment.** Repository → Settings → Environments → New
   environment `dentaxlab-website-production`. Optional: under "Deployment
   branches" allow only `main`.
   - Secret `CLOUDFLARE_API_TOKEN` = the token from step 1.
   - Variable `CLOUDFLARE_ACCOUNT_ID` = the ID from step 2.
4. **Free the root domain.** `dentaxlab.ro` and `www` currently redirect to
   the app. In Cloudflare → dentaxlab.ro, delete the redirect rule for them
   and the DNS records named `dentaxlab.ro` and `www` (keep `app` and `test`).
   Cloudflare cannot attach a custom domain while another record uses the
   name.
5. Run the workflow (Actions → "Deploy DentaXLab website to Cloudflare" → Run
   workflow). Cloudflare creates the DNS records and certificates for
   `dentaxlab.ro` and `www.dentaxlab.ro` itself.
