import {
  createAuthMiddleware,
  currentUser,
  type AuthHttpOptions,
  type AuthService,
} from '@org/api-auth';
import type { Service } from '@org/api-data';
import type { CatalogService } from '@org/models';
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { ServiceCatalog } from './service-catalog';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

function toJson(service: Service): CatalogService {
  return {
    ...service,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

/**
 * Routes, mounted under /api. `?tenantId=` names the laboratory and is
 * required for a super admin only.
 *   GET  /services                 active catalog (`?all=1` adds inactive; not for technicians)
 *   POST /services                 create (manager, super admin)
 *   PUT  /services/:id             edit, deactivate with `active: false`
 *   POST /services/import          apply a price list `{ items: [{ name, priceBani }] }`
 */
export function createServicesRouter(
  auth: AuthService,
  catalog: ServiceCatalog,
  options: AuthHttpOptions,
): Router {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(auth, options);
  const editors = requireRole('super_admin', 'manager');

  router.get(
    '/services',
    requireAuth,
    handle(async (req, res) => {
      const rows = await catalog.list(currentUser(res), req.query['tenantId'], {
        includeInactive: req.query['all'] === '1',
      });
      res.json({ data: rows.map(toJson) });
    }),
  );

  router.post(
    '/services',
    requireAuth,
    editors,
    handle(async (req, res) => {
      const row = await catalog.create(
        currentUser(res),
        req.query['tenantId'],
        req.body,
      );
      res.status(201).json({ data: toJson(row) });
    }),
  );

  router.post(
    '/services/import',
    requireAuth,
    editors,
    handle(async (req, res) => {
      res.json({
        data: await catalog.importPriceList(
          currentUser(res),
          req.query['tenantId'],
          req.body,
        ),
      });
    }),
  );

  router.put(
    '/services/:id',
    requireAuth,
    editors,
    handle(async (req, res) => {
      const row = await catalog.update(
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
