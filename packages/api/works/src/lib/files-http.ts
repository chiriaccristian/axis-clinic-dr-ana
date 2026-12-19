import {
  createAuthMiddleware,
  currentUser,
  type AuthHttpOptions,
  type AuthService,
} from '@org/api-auth';
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { WorkFiles } from './work-files';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

/**
 * Photos and PDFs of a work, mounted under /api. Any lab role reads and adds;
 * the uploader or a manager deletes. `?tenantId=` only for a super admin.
 *   GET    /works/:id/files                       files with short-lived links
 *   POST   /works/:id/files                       `{ contentType }` → signed upload link
 *   POST   /works/:id/files/:fileId/confirm       after the browser PUT the file
 *   DELETE /works/:id/files/:fileId               uploader, manager, super admin
 */
export function createWorkFilesRouter(
  auth: AuthService,
  files: WorkFiles,
  options: AuthHttpOptions,
): Router {
  const router = Router();
  const { requireAuth } = createAuthMiddleware(auth, options);

  router.get(
    '/works/:id/files',
    requireAuth,
    handle(async (req, res) => {
      res.json({
        data: await files.list(
          currentUser(res),
          req.query['tenantId'],
          req.params['id'] ?? '',
        ),
      });
    }),
  );

  router.post(
    '/works/:id/files',
    requireAuth,
    handle(async (req, res) => {
      const upload = await files.requestUpload(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
        req.body,
      );
      res.status(201).json({ data: upload });
    }),
  );

  router.post(
    '/works/:id/files/:fileId/confirm',
    requireAuth,
    handle(async (req, res) => {
      res.json({
        data: await files.confirm(
          currentUser(res),
          req.query['tenantId'],
          req.params['id'] ?? '',
          req.params['fileId'] ?? '',
        ),
      });
    }),
  );

  router.delete(
    '/works/:id/files/:fileId',
    requireAuth,
    handle(async (req, res) => {
      await files.remove(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
        req.params['fileId'] ?? '',
      );
      res.status(204).end();
    }),
  );

  return router;
}
