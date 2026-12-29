import { HttpError } from '@org/cabinet-api-core';
import { isUuid, parsePasskeyName, type AuthConfig } from '@org/cabinet-models';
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
import type { PasskeysService } from './passkeys.service';

export interface AuthHttpOptions {
  /** False only for local development over plain HTTP. */
  secureCookies: boolean;
}

export interface AuthRouterOptions extends AuthHttpOptions {
  /** OAuth client ID the login page needs for the Google button. */
  googleClientId: string;
  /** Login with fingerprint or Face ID; null when WEBAUTHN_ORIGIN is unset. */
  passkeys?: PasskeysService | null;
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
 * and, when passkeys are on:
 *   POST /auth/passkeys/login/options, POST /auth/passkeys/login { response }
 *   POST /auth/passkeys/register/options, POST /auth/passkeys { response, name }
 *   GET /auth/passkeys, DELETE /auth/passkeys/:id (own devices only)
 */
export function createAuthRouter(
  auth: AuthService,
  options: AuthRouterOptions,
): Router {
  const router = Router();
  const cookieName = sessionCookieName(options.secureCookies);
  const requireUser = createRequireUser(auth, options);
  const setSession = (res: Response, token: string) =>
    res.cookie(cookieName, token, {
      httpOnly: true,
      secure: options.secureCookies,
      sameSite: 'strict',
      path: '/',
      maxAge: SESSION_MAX_AGE_MS,
    });

  // Public: the client ID is not a secret, it names this app to Google.
  router.get('/auth/config', (req, res) => {
    const config: AuthConfig = {
      googleClientId: options.googleClientId,
      passkeys: Boolean(options.passkeys),
    };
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
      setSession(res, token);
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

  const passkeys = options.passkeys;
  if (passkeys) mountPasskeys(router, passkeys, requireUser, setSession);

  return router;
}

function mountPasskeys(
  router: Router,
  passkeys: PasskeysService,
  requireUser: RequestHandler,
  setSession: (res: Response, token: string) => void,
): void {
  const limit = rateLimit(10, 60_000);
  const responseOf = (req: Request): unknown =>
    (req.body as { response?: unknown } | undefined)?.response;

  router.post(
    '/auth/passkeys/login/options',
    limit,
    handle(async (req, res) => {
      res.json({ data: await passkeys.loginOptions() });
    }),
  );

  router.post(
    '/auth/passkeys/login',
    limit,
    handle(async (req, res) => {
      const { token, user } = await passkeys.login(responseOf(req));
      setSession(res, token);
      res.json({ data: user });
    }),
  );

  router.post(
    '/auth/passkeys/register/options',
    requireUser,
    handle(async (req, res) => {
      res.json({ data: await passkeys.registrationOptions(currentUser(res)) });
    }),
  );

  router.post(
    '/auth/passkeys',
    requireUser,
    handle(async (req, res) => {
      const name = parsePasskeyName(req.body);
      if (!name.ok) throw new HttpError(400, name.code, 'Invalid input');
      const info = await passkeys.register(
        currentUser(res),
        responseOf(req),
        name.value,
      );
      res.status(201).json({ data: info });
    }),
  );

  router.get(
    '/auth/passkeys',
    requireUser,
    handle(async (req, res) => {
      res.json({ data: await passkeys.list(currentUser(res)) });
    }),
  );

  router.delete(
    '/auth/passkeys/:id',
    requireUser,
    handle(async (req, res) => {
      const id = req.params['id'];
      if (!isUuid(id)) throw new HttpError(404, 'not_found', 'Not found');
      await passkeys.remove(currentUser(res), id);
      res.status(204).end();
    }),
  );
}
