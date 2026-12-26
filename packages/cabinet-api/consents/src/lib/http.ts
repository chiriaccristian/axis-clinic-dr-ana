import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import {
  isUuid,
  parseConsentTemplateInput,
  parseSignatureImage,
} from '@org/cabinet-models';
import { Router, type RequestHandler, type Response } from 'express';
import type { SignatureOwner, SignaturesService } from './signatures.service';
import type { TemplatesService } from './templates.service';

function templateId(value: string): string {
  if (!isUuid(value)) throw new HttpError(404, 'not_found', 'Not found');
  return value;
}

function found<T>(row: T | null): T {
  if (!row) throw new HttpError(404, 'not_found', 'Not found');
  return row;
}

function ownerOf(res: Response): SignatureOwner {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

/**
 * Routes, mounted under /api, for the logged-in user's own signature:
 *   GET /settings/signature → { image, updatedAt },
 *   PUT /settings/signature { image: PNG data URL },
 *   DELETE /settings/signature;
 * and for the practice's consent forms:
 *   GET /consent-templates (latest version of each),
 *   GET /consent-templates/:id (with its body),
 *   POST /consent-templates (import: { key, name, body }; same key = new version),
 *   PUT /consent-templates/:id/active { active }.
 */
export function createConsentsRouter(
  signatures: SignaturesService,
  templates: TemplatesService,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use(['/settings/signature', '/consent-templates'], requireUser);

  router.get(
    '/settings/signature',
    handle(async (req, res) => {
      res.json({ data: await signatures.get(ownerOf(res)) });
    }),
  );
  router.put(
    '/settings/signature',
    handle(async (req, res) => {
      const parsed = parseSignatureImage(req.body);
      if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
      res.json({ data: await signatures.set(ownerOf(res), parsed.value) });
    }),
  );
  router.delete(
    '/settings/signature',
    handle(async (req, res) => {
      await signatures.remove(ownerOf(res));
      res.status(204).end();
    }),
  );

  router.get(
    '/consent-templates',
    handle(async (req, res) => {
      res.json({ data: await templates.list(ownerOf(res).tenantId) });
    }),
  );
  router.get(
    '/consent-templates/:id',
    handle(async (req, res) => {
      const id = templateId(req.params['id']);
      res.json({ data: found(await templates.get(ownerOf(res).tenantId, id)) });
    }),
  );
  router.post(
    '/consent-templates',
    handle(async (req, res) => {
      const parsed = parseConsentTemplateInput(req.body);
      if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
      res.json({ data: await templates.import(ownerOf(res), parsed.value) });
    }),
  );
  router.put(
    '/consent-templates/:id/active',
    handle(async (req, res) => {
      const id = templateId(req.params['id']);
      const active = (req.body as { active?: unknown } | undefined)?.active;
      if (typeof active !== 'boolean')
        throw new HttpError(400, 'invalid_active', 'Invalid input');
      res.json({
        data: found(await templates.setActive(ownerOf(res), id, active)),
      });
    }),
  );

  return router;
}
