import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import type { Actor } from '@org/cabinet-api-patients';
import { isUuid, parsePhotoUploadRequest } from '@org/cabinet-models';
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { PhotosService } from './photos.service';

function actorOf(res: Response): Actor {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

function ids(req: Request): { patientId: string; photoId: string } {
  const patientId = req.params['id'];
  const photoId = req.params['photoId'] ?? patientId;
  if (!isUuid(patientId) || !isUuid(photoId))
    throw new HttpError(404, 'not_found', 'Not found');
  return { patientId, photoId };
}

/**
 * Routes, mounted under /api, for logged-in users of the practice:
 *   GET /patients/:id/photos, POST /patients/:id/photos
 *   ({contentType, sizeBytes} → {id, uploadUrl}),
 *   POST /patients/:id/photos/:photoId/confirm,
 *   DELETE /patients/:id/photos/:photoId.
 * Without a bucket (service null) they answer 503 photos_unavailable.
 */
export function createPhotosRouter(
  service: PhotosService | null,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  const base = '/patients/:id/photos';
  router.use(base, requireUser, (req, res, next) => {
    if (!service)
      return next(new HttpError(503, 'photos_unavailable', 'No bucket'));
    next();
  });
  const photos = service as PhotosService;

  router.get(
    base,
    handle(async (req, res) => {
      res.json({ data: await photos.list(actorOf(res), ids(req).patientId) });
    }),
  );
  router.post(
    base,
    handle(async (req, res) => {
      const { patientId } = ids(req);
      const parsed = parsePhotoUploadRequest(req.body);
      if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
      res.status(201).json({
        data: await photos.requestUpload(actorOf(res), patientId, parsed.value),
      });
    }),
  );
  router.post(
    `${base}/:photoId/confirm`,
    handle(async (req, res) => {
      const { patientId, photoId } = ids(req);
      res.json({
        data: await photos.confirm(actorOf(res), patientId, photoId),
      });
    }),
  );
  router.delete(
    `${base}/:photoId`,
    handle(async (req, res) => {
      const { patientId, photoId } = ids(req);
      await photos.remove(actorOf(res), patientId, photoId);
      res.status(204).end();
    }),
  );
  return router;
}
