// Prints a Markdown table of the Vitest coverage each project wrote during
// `nx run-many -t test` (coverage reporter `json-summary`). In GitHub Actions
// the table also goes to the job summary. It only reports: the thresholds
// that fail a build live in each project's vitest config.
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const SUMMARY = join(
  'test-output',
  'vitest',
  'coverage',
  'coverage-summary.json',
);

function findSummaries(dir, depth) {
  if (depth < 0 || !existsSync(dir)) return [];
  const found = existsSync(join(dir, SUMMARY)) ? [join(dir, SUMMARY)] : [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === 'node_modules') continue;
    if (entry.name.startsWith('.') || entry.name === 'test-output') continue;
    found.push(...findSummaries(join(dir, entry.name), depth - 1));
  }
  return found;
}

const files = ['apps', 'libs', 'packages']
  .flatMap((dir) => findSummaries(join(root, dir), 3))
  .sort();

const rows = files.map((file) => {
  const project = relative(root, file).replace(`/${SUMMARY}`, '');
  const { lines, branches } = JSON.parse(readFileSync(file, 'utf8')).total;
  return `| ${project} | ${lines.pct}% | ${branches.pct}% |`;
});

const report = [
  '## Test coverage',
  '',
  rows.length
    ? ['| Project | Lines | Branches |', '| --- | ---: | ---: |', ...rows].join(
        '\n',
      )
    : 'No coverage summaries found.',
  '',
].join('\n');

process.stdout.write(report);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}
