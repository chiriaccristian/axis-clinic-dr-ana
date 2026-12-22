import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import { isUuid } from '@org/cabinet-models';
import { Router, type RequestHandler } from 'express';
import type { RecallsService } from './recalls.service';

/**
 * Routes, mounted under /api, for logged-in users of the practice:
 *   GET /recalls (open recalls, earliest due first),
 *   POST /recalls/:appointmentId/dismiss.
 */
export function createRecallsRouter(
  service: RecallsService,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use('/recalls', requireUser);

  router.get(
    '/recalls',
    handle(async (_req, res) => {
      res.json({ data: await service.list(currentUser(res).tenantId) });
    }),
  );
  router.post(
    '/recalls/:id/dismiss',
    handle(async (req, res) => {
      const id = req.params['id'];
      const user = currentUser(res);
      if (
        !isUuid(id) ||
        !(await service.dismiss(
          { tenantId: user.tenantId, userId: user.id },
          id,
        ))
      )
        throw new HttpError(404, 'not_found', 'Not found');
      res.status(204).end();
    }),
  );

  return router;
}
