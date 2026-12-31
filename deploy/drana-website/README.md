# Public site drana.ro (cPanel, FTP)

`.github/workflows/deploy-drana-website.yml` builds `apps/drana-website`
(`@org/drana-website`) and uploads `apps/drana-website/dist/` to
`public_html/` over FTP (repository secrets `FTP_SERVER`, `FTP_USERNAME`,
`FTP_PASSWORD`).

| Trigger                   | What is published             |
| ------------------------- | ----------------------------- |
| tag `drana-v*` on develop | the site at the tagged commit |
| push to `main`            | the site on `main`            |

A tag releases the site alone: merging `develop` into `main` would also
publish DentaXLab and the practice app. A tag on a commit that is not on
`develop` fails before anything is uploaded.

## Before the first tag release

`main` still holds the old site (`apps/clinic`) and its own workflow,
"Deploy Clinic App to cPanel" (`.github/workflows/deploy.yml` on `main`).
Any push to `main` runs it and puts the old site back on drana.ro.

Turn it off on GitHub, which needs no commit on `main`:
Actions → "Deploy Clinic App to cPanel" → "…" → **Disable workflow**.

## Releasing

1. Check that the commit to release is on `develop` and CI is green.
2. Create the tag, for example `drana-v2027.01.12`:
   - GitHub: Releases → Draft a new release → Choose a tag → type the new
     tag → Target: `develop` → Publish release; or
   - locally: `git fetch origin develop && git tag drana-v2027.01.12 origin/develop && git push origin drana-v2027.01.12`
3. Watch Actions → "Deploy drana-website (drana.ro) to cPanel".
4. Check drana.ro live (pages, `/proceduri/toxina-botulinica` → 301 to
   `/estetica-faciala/toxina-botulinica`, cookie banner, contact links).

The FTP action keeps a sync file (`.ftp-deploy-sync-state.json`) on the
server: files it uploaded before and that the new build no longer has are
deleted. Files placed on the server by hand stay. Old `/proceduri/*` URLs
redirect through `.htaccess` even if an old file is left behind.

## Going back to the old site

Enable "Deploy Clinic App to cPanel" again and re-run its last successful
run on `main` (Actions → the run → Re-run all jobs). It uploads the old
build and removes the new site's files.
