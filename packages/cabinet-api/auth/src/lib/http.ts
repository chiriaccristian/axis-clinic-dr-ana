import { HttpError } from '@org/cabinet-api-core';
import type { AuthConfig } from '@org/cabinet-models';
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import {
  AuthService,
  SESSION_MAX_AGE_MS,
  type SessionUser,
} from './auth.service';

export interface AuthHttpOptions {
  /** False only for local development over plain HTTP. */
  secureCookies: boolean;
}

export interface AuthRouterOptions extends AuthHttpOptions {
  /** OAuth client ID the login page needs for the Google button. */
  googleClientId: string;
}

/** `__Host-` binds the cookie to this exact origin over HTTPS. */
export function sessionCookieName(secure: boolean): string {
  return secure ? '__Host-cabinet_session' : 'cabinet_session';
}

function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

/** The logged-in user; only valid after `requireUser`. */
export function currentUser(res: Response): SessionUser {
  const user: unknown = res.locals['user'];
  if (!user) throw new Error('currentUser used without requireUser');
  return user as SessionUser;
}

/** Express 4 does not forward rejected promises; this does. */
export const handle =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

/** Fixed-window limiter per client IP. Per instance, which is enough for login. */
export function rateLimit(
  max: number,
  windowMs: number,
  now: () => number = Date.now,
): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const at = now();
    const key = req.ip ?? 'unknown';
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= at) {
      if (hits.size >= 10_000) hits.clear();
      hits.set(key, { count: 1, resetAt: at + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > max) {
      next(new HttpError(429, 'too_many_requests', 'Too many requests'));
      return;
    }
    next();
  };
}

/** Answers 401 unless the request carries a live session cookie. */
export function createRequireUser(
  auth: AuthService,
  options: AuthHttpOptions,
): RequestHandler {
  const cookieName = sessionCookieName(options.secureCookies);
  return (req, res, next) => {
    const token = readCookie(req, cookieName);
    const lookup = token ? auth.authenticate(token) : Promise.resolve(null);
    lookup
      .then((user) => {
        if (!user) {
          next(new HttpError(401, 'unauthenticated', 'Login required'));
          return;
        }
        res.locals['user'] = user;
        next();
      })
      .catch(next);
  };
}

/**
 * Routes, mounted under /api:
 *   GET /auth/config, POST /auth/google { credential }, POST /auth/logout,
 *   GET /auth/me
 */
export function createAuthRouter(
  auth: AuthService,
  options: AuthRouterOptions,
): Router {
  const router = Router();
  const cookieName = sessionCookieName(options.secureCookies);
  const requireUser = createRequireUser(auth, options);

  // Public: the client ID is not a secret, it names this app to Google.
  router.get('/auth/config', (req, res) => {
    const config: AuthConfig = { googleClientId: options.googleClientId };
    res.json({ data: config });
  });

  router.post(
    '/auth/google',
    rateLimit(10, 60_000),
    handle(async (req, res) => {
      const credential: unknown = (req.body as { credential?: unknown })
        ?.credential;
      if (typeof credential !== 'string' || credential.length > 4096) {
        throw new HttpError(400, 'invalid_credential', 'Invalid input');
      }
      const { token, user } = await auth.loginWithGoogle(credential);
      res.cookie(cookieName, token, {
        httpOnly: true,
        secure: options.secureCookies,
        sameSite: 'strict',
        path: '/',
        maxAge: SESSION_MAX_AGE_MS,
      });
      res.json({ data: user });
    }),
  );

  router.post(
    '/auth/logout',
    handle(async (req, res) => {
      const token = readCookie(req, cookieName);
      if (token) await auth.logout(token);
      res.clearCookie(cookieName, { path: '/', secure: options.secureCookies });
      res.status(204).end();
    }),
  );

  router.get('/auth/me', requireUser, (req, res) => {
    res.json({ data: currentUser(res) });
  });

  return router;
}
