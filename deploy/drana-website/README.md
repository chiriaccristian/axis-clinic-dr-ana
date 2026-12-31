# Public site drana.ro (cPanel, FTP)

`.github/workflows/deploy-drana-website.yml` builds `apps/drana-website`
(`@org/drana-website`) and uploads `apps/drana-website/dist/` to
`public_html/` over FTP (repository secrets `FTP_SERVER`, `FTP_USERNAME`,
`FTP_PASSWORD`).

Only a tag `drana-v*` on a commit of `develop` publishes the site; pushes to
`main` or `develop` publish nothing. A tag on a commit that is not on
`develop` fails before anything is uploaded.

## Before the first tag release

`main` still holds the old site (`apps/clinic`) and its own workflow,
"Deploy Clinic App to cPanel" (`.github/workflows/deploy.yml` on `main`),
which runs on every push to `main` and would put the old site back. Remove
it from `main` (or disable it: Actions → "Deploy Clinic App to cPanel" →
"…" → **Disable workflow**).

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

## Going back

Tag an older commit of `develop` (for example the previous release tag's
commit) with a new `drana-v*` tag: it uploads that build and removes files
the newer one added.
