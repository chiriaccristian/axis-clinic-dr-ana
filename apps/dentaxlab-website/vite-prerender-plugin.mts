import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin } from 'vite';

const SSG_FLAG = 'DENTAXLAB_WEBSITE_SSG';

interface ServerEntry {
  render: () => string;
}

/**
 * After the client build, renders <App /> once more on Node and writes the
 * HTML into dist/index.html, so the page is readable without JavaScript
 * (search engines, link previews). The browser bundle then hydrates it.
 */
export function prerenderPlugin(): Plugin {
  return {
    name: 'dentaxlab-website-prerender',
    apply: 'build',
    enforce: 'post',
    async closeBundle() {
      if (process.env[SSG_FLAG] === 'true' || process.env['VITEST']) {
        return;
      }

      const { build } = await import('vite');
      const root = import.meta.dirname;
      const distDir = resolve(root, 'dist');
      const ssrDir = resolve(
        root,
        '../../node_modules/.vite-ssg/dentaxlab-website',
      );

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

        await writeFile(
          join(distDir, 'index.html'),
          template.replace(
            /<div id="root">[\s\S]*?<\/div>/,
            `<div id="root">${entry.render()}</div>`,
          ),
        );
        this.info('pagina principală a fost pre-randată');
      } finally {
        delete process.env[SSG_FLAG];
      }
    },
  };
}
