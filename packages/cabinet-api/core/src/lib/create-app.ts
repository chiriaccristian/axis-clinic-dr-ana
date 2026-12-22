import express, { type Express, type Router } from 'express';
import { createErrorHandler, type ErrorLogger } from './error-handler';
import { serveApp } from './static-app';

export interface CabinetAppOptions {
  /** Adds the feature routes under `/api`. */
  mount?: (api: Router) => void;
  /** Where unexpected errors are written; the server log by default. */
  logError?: ErrorLogger;
  /** The built app to serve on the same origin, when it exists there. */
  appDir?: string;
}

/**
 * The Express app of the practice API: security headers, JSON bodies,
 * `/api/health`, the feature routes, JSON 404s and the error handler.
 */
export function createCabinetApp(options: CabinetAppOptions = {}): Express {
  const app = express();
  // Cloud Run sits behind Google's front end; trust it for the client IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.header('X-Content-Type-Options', 'nosniff');
    res.header('X-Frame-Options', 'DENY');
    res.header('Referrer-Policy', 'no-referrer');
    res.header(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
    next();
  });

  const api = express.Router();
  // Answers hold patient data: never let a browser or proxy cache them.
  api.use((req, res, next) => {
    res.header('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '100kb' }));
  api.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  options.mount?.(api);
  api.use((req, res) => {
    res
      .status(404)
      .json({ error: { code: 'not_found', message: 'Route not found' } });
  });
  app.use('/api', api);
  if (options.appDir) serveApp(app, options.appDir);

  app.use(createErrorHandler(options.logError ?? console.error));
  return app;
}
