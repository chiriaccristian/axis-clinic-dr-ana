import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import { parseSignatureImage } from '@org/cabinet-models';
import { Router, type RequestHandler, type Response } from 'express';
import type { SignatureOwner, SignaturesService } from './signatures.service';

function ownerOf(res: Response): SignatureOwner {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

/**
 * Routes, mounted under /api, for the logged-in user's own signature:
 *   GET /settings/signature → { image, updatedAt },
 *   PUT /settings/signature { image: PNG data URL },
 *   DELETE /settings/signature.
 */
export function createConsentsRouter(
  signatures: SignaturesService,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use('/settings/signature', requireUser);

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

  return router;
}
