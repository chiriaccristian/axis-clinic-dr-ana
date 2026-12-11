// Fails when a workspace package.json is missing from the Cloud Run
// Dockerfile. The image runs `npm ci` before copying the sources, so an
// unlisted package is not linked and the build cannot resolve its import.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const { workspaces } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
);
const dockerfile = readFileSync(
  join(root, 'deploy/cloud-run/Dockerfile'),
  'utf8',
);

const missing = [];
for (const pattern of workspaces) {
  const base = pattern.replace(/\/\*$/, '');
  for (const entry of readdirSync(join(root, base), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = `${base}/${entry.name}/package.json`;
    if (!existsSync(join(root, manifest))) continue;
    if (!dockerfile.includes(`COPY ${manifest} `)) missing.push(manifest);
  }
}

if (missing.length > 0) {
  console.error(
    'deploy/cloud-run/Dockerfile does not copy these workspace packages:\n' +
      missing
        .map((m) => `  COPY ${m} ${m.replace(/package\.json$/, '')}`)
        .join('\n'),
  );
  process.exit(1);
}
