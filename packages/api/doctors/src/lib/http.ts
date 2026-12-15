import {
  createAuthMiddleware,
  currentUser,
  type AuthHttpOptions,
  type AuthService,
} from '@org/api-auth';
import type { Doctor } from '@org/api-data';
import type { LabDoctor } from '@org/models';
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { DoctorDirectory } from './doctor-directory';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

function toJson(doctor: Doctor): LabDoctor {
  return {
    ...doctor,
    createdAt: doctor.createdAt.toISOString(),
    updatedAt: doctor.updatedAt.toISOString(),
  };
}

/**
 * Routes, mounted under /api. `?tenantId=` names the laboratory and is
 * required for a super admin only.
 *   GET  /doctors                 active doctors (`?all=1` adds inactive; not for technicians)
 *   POST /doctors                 create (any lab role: technicians add one from the work form)
 *   PUT  /doctors/:id             edit, deactivate with `active: false`
 *   POST /doctors/import          add a list of names `{ names: string[] }`
 */
export function createDoctorsRouter(
  auth: AuthService,
  directory: DoctorDirectory,
  options: AuthHttpOptions,
): Router {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(auth, options);
  const editors = requireRole('super_admin', 'manager');

  router.get(
    '/doctors',
    requireAuth,
    handle(async (req, res) => {
      const rows = await directory.list(
        currentUser(res),
        req.query['tenantId'],
        {
          includeInactive: req.query['all'] === '1',
        },
      );
      res.json({ data: rows.map(toJson) });
    }),
  );

  router.post(
    '/doctors',
    requireAuth,
    handle(async (req, res) => {
      const row = await directory.create(
        currentUser(res),
        req.query['tenantId'],
        req.body,
      );
      res.status(201).json({ data: toJson(row) });
    }),
  );

  router.post(
    '/doctors/import',
    requireAuth,
    editors,
    handle(async (req, res) => {
      res.json({
        data: await directory.importNames(
          currentUser(res),
          req.query['tenantId'],
          req.body,
        ),
      });
    }),
  );

  router.put(
    '/doctors/:id',
    requireAuth,
    editors,
    handle(async (req, res) => {
      const row = await directory.update(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
        req.body,
      );
      res.json({ data: toJson(row) });
    }),
  );

  return router;
}
