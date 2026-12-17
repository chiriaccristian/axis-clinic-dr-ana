# DentaXLab app – end-to-end flows

Playwright runs the CRM (Vite dev server, port 4300) against the real API
(port 3333) and an **empty** Postgres database. The API applies the
migrations and creates a super admin; `e2e/support/global-setup.ts` then
seeds a fictional laboratory (manager, doctor, service) through the API.

Flows: login (right and wrong password), new work with a catalog price,
moving a work to the next status. Phone viewport (Pixel 7), Chromium only.

```bash
# Postgres with an empty database, e.g.
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=dentaxlab_e2e postgres:16

E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/dentaxlab_e2e \
  npx nx e2e @org/dentaxlab-app-e2e
```

- Never point `E2E_DATABASE_URL` at a real environment: the run writes data.
- Reruns on the same database are fine: every run seeds its own lab.
- In the Claude sandbox add `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- CI runs it in the `e2e-dentaxlab-app` job of `ci.yml`, with a Postgres service.
