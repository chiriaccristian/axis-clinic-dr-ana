import {
  currentUser,
  handle,
  type GoogleVerifier,
} from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import { asRecord, optionalText } from '@org/cabinet-models';
import { Router, type RequestHandler } from 'express';
import type { DigestService } from './digest.service';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SchedulerAuth {
  /** Checks the OIDC token Cloud Scheduler sends, audience = this URL. */
  verifier: GoogleVerifier;
  /** The only service account allowed to trigger the e-mail. */
  serviceAccount: string;
}

/**
 * Routes, mounted under /api:
 *   POST /internal/digest: Cloud Scheduler at 22:00 (OIDC token only);
 *   GET/PUT /settings/digest: for logged-in users; PUT takes { email }
 *   and/or { enabled }, both answer { email, enabled, lastSentAt, lastDay }.
 * Without `scheduler` the internal route answers 503.
 */
export function createDigestRouter(
  service: DigestService,
  requireUser: RequestHandler,
  scheduler: SchedulerAuth | null,
): Router {
  const router = Router();

  router.post(
    '/internal/digest',
    handle(async (req, res) => {
      if (!scheduler)
        throw new HttpError(503, 'digest_unavailable', 'Not configured');
      const header = req.get('authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const identity = token ? await scheduler.verifier.verify(token) : null;
      if (
        !identity?.emailVerified ||
        identity.email.toLowerCase() !== scheduler.serviceAccount.toLowerCase()
      )
        throw new HttpError(401, 'unauthenticated', 'Scheduler token required');
      res.json({ data: await service.sendTomorrow() });
    }),
  );

  router.use('/settings/digest', requireUser);
  router.get(
    '/settings/digest',
    handle(async (req, res) => {
      res.json({ data: await service.settings(currentUser(res).tenantId) });
    }),
  );
  router.put(
    '/settings/digest',
    handle(async (req, res) => {
      const body = asRecord(req.body);
      const hasEmail = 'email' in body;
      const enabled = body['enabled'];
      if (enabled !== undefined && typeof enabled !== 'boolean')
        throw new HttpError(400, 'invalid_enabled', 'Invalid enabled flag');
      if (!hasEmail && enabled === undefined)
        throw new HttpError(400, 'invalid_email', 'Invalid e-mail');
      const email = hasEmail ? optionalText(body['email'], 200) : null;
      if (email === undefined || (email !== null && !EMAIL.test(email)))
        throw new HttpError(400, 'invalid_email', 'Invalid e-mail');
      const { tenantId } = currentUser(res);
      if (hasEmail)
        await service.setEmail(tenantId, email?.toLowerCase() ?? null);
      if (enabled !== undefined) await service.setEnabled(tenantId, enabled);
      res.json({ data: await service.settings(tenantId) });
    }),
  );

  return router;
}
