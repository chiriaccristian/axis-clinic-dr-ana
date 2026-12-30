import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin } from 'vite';

const SSG_FLAG = 'CLINIC_SSG';

interface PrerenderPage {
  path: string;
  title: string;
  description: string;
  schemas: object[];
  lastModified?: string;
}

interface ServerEntry {
  render: (url: string) => string;
  prerenderPages: () => PrerenderPage[];
  siteUrl: string;
}

function replaceTag(html: string, pattern: RegExp, replacement: string) {
  return pattern.test(html) ? html.replace(pattern, replacement) : html;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function canonicalUrl(siteUrl: string, path: string) {
  return path === '/' ? `${siteUrl}/` : `${siteUrl}${path}`;
}

/** Sets title, description, canonical and social tags, and appends the page's JSON-LD. */
function buildHead(html: string, page: PrerenderPage, siteUrl: string) {
  const url = canonicalUrl(siteUrl, page.path);
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const tags: [RegExp, string][] = [
    [/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`],
    [
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${description}" />`,
    ],
    [
      /<link rel="canonical" href="[^"]*" \/>/,
      `<link rel="canonical" href="${url}" />`,
    ],
    [
      /<meta property="og:url" content="[^"]*" \/>/,
      `<meta property="og:url" content="${url}" />`,
    ],
    [
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:title" content="${title}" />`,
    ],
    [
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/,
      `<meta property="og:description" content="${description}" />`,
    ],
    [
      /<meta name="twitter:title" content="[^"]*" \/>/,
      `<meta name="twitter:title" content="${title}" />`,
    ],
    [
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/,
      `<meta name="twitter:description" content="${description}" />`,
    ],
  ];
  const withTags = tags.reduce(
    (current, [pattern, replacement]) =>
      replaceTag(current, pattern, replacement),
    html,
  );

  if (!page.schemas.length) {
    return withTags;
  }

  const scripts = page.schemas
    .map(
      (schema) =>
        `  <script type="application/ld+json">\n${JSON.stringify(
          schema,
          null,
          2,
        ).replace(/</g, '\\u003c')}\n    </script>`,
    )
    .join('\n');

  return withTags.replace('</head>', `${scripts}\n  </head>`);
}

function injectAppHtml(html: string, appHtml: string) {
  return html.replace(
    /<div id="root">[\s\S]*?<\/div>/,
    `<div id="root">${appHtml}</div>`,
  );
}

/** lastmod only where the page states its last real change (not the build date). */
function buildSitemap(pages: PrerenderPage[], siteUrl: string) {
  const urls = pages
    .map((page) => {
      const lastmod = page.lastModified
        ? `\n    <lastmod>${page.lastModified}</lastmod>`
        : '';
      return `  <url>\n    <loc>${canonicalUrl(siteUrl, page.path)}</loc>${lastmod}\n  </url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function prerenderPlugin(): Plugin {
  return {
    name: 'clinic-prerender',
    apply: 'build',
    enforce: 'post',
    async closeBundle() {
      if (process.env[SSG_FLAG] === 'true' || process.env['VITEST']) {
        return;
      }

      const { build } = await import('vite');
      const root = import.meta.dirname;
      const distDir = resolve(root, 'dist');
      const ssrDir = resolve(root, '../../node_modules/.vite-ssg/clinic');

      process.env[SSG_FLAG] = 'true';

      try {
        await build({
          root,
          configFile: resolve(root, 'vite.config.mts'),
          logLevel: 'warn',
          build: {
            ssr: resolve(root, 'src/entry-server.tsx'),
            outDir: ssrDir,
            emptyOutDir: true,
            copyPublicDir: false,
            reportCompressedSize: false,
          },
        });

        const [entry, template] = await Promise.all([
          import(
            pathToFileURL(join(ssrDir, 'entry-server.mjs')).href
          ) as Promise<ServerEntry>,
          readFile(join(distDir, 'index.html'), 'utf8'),
        ]);

        const pages = entry.prerenderPages();

        for (const page of pages) {
          const html = buildHead(
            injectAppHtml(template, entry.render(page.path)),
            page,
            entry.siteUrl,
          );
          const file =
            page.path === '/'
              ? join(distDir, 'index.html')
              : join(distDir, page.path.slice(1), 'index.html');

          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, html);
        }

        await writeFile(
          join(distDir, 'sitemap.xml'),
          buildSitemap(pages, entry.siteUrl),
        );

        this.info(`pre-randate ${pages.length} pagini`);
      } finally {
        delete process.env[SSG_FLAG];
      }
    },
  };
}
