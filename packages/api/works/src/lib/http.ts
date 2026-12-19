import {
  createAuthMiddleware,
  currentUser,
  type AuthHttpOptions,
  type AuthService,
} from '@org/api-auth';
import type { WorkRecord } from '@org/api-data';
import type { LabWork } from '@org/models';
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { WorkRegister } from './work-register';

const handle =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };

function toJson(work: WorkRecord): LabWork {
  return {
    id: work.id,
    tenantId: work.tenantId,
    doctorId: work.doctorId,
    doctorName: work.doctorName,
    patientName: work.patientName,
    receivedOn: work.receivedOn,
    dueOn: work.dueOn,
    deliveredOn: work.deliveredOn,
    shade: work.shade,
    status: work.status,
    paymentStatus: work.paymentStatus,
    items: work.items.map((item) => ({
      id: item.id,
      serviceId: item.serviceId,
      serviceName: item.serviceName,
      quantity: item.quantity,
      unitPriceBani: item.unitPriceBani,
    })),
    technicians: work.technicians,
    fileCount: work.fileCount,
    adjustmentBani: work.adjustmentBani,
    adjustmentReason: work.adjustmentReason,
    totalBani: work.totalBani,
    notes: work.notes,
    createdAt: work.createdAt.toISOString(),
    updatedAt: work.updatedAt.toISOString(),
  };
}

/**
 * Routes, mounted under /api. `?tenantId=` names the laboratory and is
 * required for a super admin only. Never put the patient name in a URL.
 *   GET    /works?month=YYYY-MM[&doctorId=]  works received that month + totals
 *   GET    /works/team                       people who can be put on a work
 *   GET    /works/:id                        one work (audited)
 *   POST   /works                            record (any lab role; technicians at catalog prices)
 *   PUT    /works/:id                        replace (manager, super admin)
 *   PUT    /works/:id/status                 `{ status }` (any lab role)
 *   POST   /works/:id/technicians/me         put yourself on the work (lab people)
 *   DELETE /works/:id/technicians/me         take yourself off it
 *   DELETE /works/:id                        delete (manager, super admin)
 */
export function createWorksRouter(
  auth: AuthService,
  register: WorkRegister,
  options: AuthHttpOptions,
): Router {
  const router = Router();
  const { requireAuth, requireRole } = createAuthMiddleware(auth, options);
  const editors = requireRole('super_admin', 'manager');

  router.get(
    '/works',
    requireAuth,
    handle(async (req, res) => {
      const { works, summary } = await register.listMonth(
        currentUser(res),
        req.query['tenantId'],
        { month: req.query['month'], doctorId: req.query['doctorId'] },
      );
      res.json({ data: works.map(toJson), summary });
    }),
  );

  router.get(
    '/works/team',
    requireAuth,
    handle(async (req, res) => {
      res.json({
        data: await register.team(currentUser(res), req.query['tenantId']),
      });
    }),
  );

  router.get(
    '/works/:id',
    requireAuth,
    handle(async (req, res) => {
      const work = await register.get(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
      );
      res.json({ data: toJson(work) });
    }),
  );

  router.post(
    '/works',
    requireAuth,
    handle(async (req, res) => {
      const work = await register.create(
        currentUser(res),
        req.query['tenantId'],
        req.body,
      );
      res.status(201).json({ data: toJson(work) });
    }),
  );

  router.put(
    '/works/:id/status',
    requireAuth,
    handle(async (req, res) => {
      const work = await register.setStatus(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
        req.body,
      );
      res.json({ data: toJson(work) });
    }),
  );

  router.post(
    '/works/:id/technicians/me',
    requireAuth,
    handle(async (req, res) => {
      const work = await register.join(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
      );
      res.json({ data: toJson(work) });
    }),
  );

  router.delete(
    '/works/:id/technicians/me',
    requireAuth,
    handle(async (req, res) => {
      const work = await register.leave(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
      );
      res.json({ data: toJson(work) });
    }),
  );

  router.put(
    '/works/:id',
    requireAuth,
    editors,
    handle(async (req, res) => {
      const work = await register.update(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
        req.body,
      );
      res.json({ data: toJson(work) });
    }),
  );

  router.delete(
    '/works/:id',
    requireAuth,
    editors,
    handle(async (req, res) => {
      await register.delete(
        currentUser(res),
        req.query['tenantId'],
        req.params['id'] ?? '',
      );
      res.status(204).end();
    }),
  );

  return router;
}
