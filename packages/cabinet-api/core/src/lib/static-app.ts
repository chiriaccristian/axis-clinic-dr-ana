import express, { type Express } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Same-origin code only, plus Google Fonts and the "Sign in with Google"
 * button (https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid#content_security_policy).
 * The button sets inline styles on the page, so styles allow 'unsafe-inline';
 * scripts stay strict.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
  "font-src 'self' https://fonts.gstatic.com",
  // Patient photos come from (and are uploaded to) signed Cloud Storage links.
  "img-src 'self' data: blob: https://storage.googleapis.com",
  "connect-src 'self' https://accounts.google.com/gsi/ https://storage.googleapis.com",
  // Signed PDFs open inside the app (consent viewer), from /api.
  "frame-src 'self' https://accounts.google.com/gsi/",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/**
 * Serves the built practice app (apps/cabinet-app) on the API's origin,
 * so the session cookie stays first-party. Returns false when there is
 * no build, as in local development, where Vite serves the app.
 */
export function serveApp(app: Express, dir: string): boolean {
  const indexHtml = join(dir, 'index.html');
  if (!existsSync(indexHtml)) return false;

  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/'))
      res.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    next();
  });
  // Hashed file names under /assets never change, so they can be cached.
  app.use(
    '/assets',
    express.static(join(dir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  app.use(express.static(dir, { index: false, maxAge: 0 }));
  // Client-side routes (/login, /patients/..., ...) all load the app shell.
  app.get(/^(?!\/api(\/|$)).*/, (req, res) => {
    res.header('Cache-Control', 'no-cache');
    res.sendFile(indexHtml);
  });
  return true;
}
