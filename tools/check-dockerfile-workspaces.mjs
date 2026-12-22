// Fails when a workspace package.json is missing from a Cloud Run
// Dockerfile (the CRM's and the practice app's). The image runs `npm ci` before copying the sources, so an
// unlisted package is not linked and the build cannot resolve its import.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const { workspaces } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
);
const manifests = [];
for (const pattern of workspaces) {
  const base = pattern.replace(/\/\*$/, '');
  for (const entry of readdirSync(join(root, base), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = `${base}/${entry.name}/package.json`;
    if (existsSync(join(root, manifest))) manifests.push(manifest);
  }
}

let failed = false;
for (const path of [
  'deploy/cloud-run/Dockerfile',
  'deploy/cabinet/Dockerfile',
]) {
  const dockerfile = readFileSync(join(root, path), 'utf8');
  const missing = manifests.filter((m) => !dockerfile.includes(`COPY ${m} `));
  if (missing.length === 0) continue;
  failed = true;
  console.error(
    `${path} does not copy these workspace packages:\n` +
      missing
        .map((m) => `  COPY ${m} ${m.replace(/package\.json$/, '')}`)
        .join('\n'),
  );
}
if (failed) process.exit(1);
