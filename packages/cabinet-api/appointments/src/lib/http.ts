import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import type { Actor } from '@org/cabinet-api-patients';
import { isUuid, parseAppointmentInput, parseRange } from '@org/cabinet-models';
import { Router, type RequestHandler, type Response } from 'express';
import type { AppointmentsService } from './appointments.service';

function actorOf(res: Response): Actor {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

function input(body: unknown) {
  const parsed = parseAppointmentInput(body);
  if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
  return parsed.value;
}

/**
 * Routes, mounted under /api, for logged-in users of the practice:
 *   GET /appointments?from=&to= (ISO date-times, at most 62 days),
 *   POST /appointments, PUT /appointments/:id,
 *   GET /patients/:id/appointments (that patient's visits, newest first).
 * Cancel by setting `status: "cancelled"`; nothing is deleted.
 */
export function createAppointmentsRouter(
  service: AppointmentsService,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use('/appointments', requireUser);

  router.get(
    '/appointments',
    handle(async (req, res) => {
      const range = parseRange(req.query['from'], req.query['to']);
      if (!range.ok) throw new HttpError(400, range.code, 'Invalid range');
      const { from, to } = range.value;
      res.json({ data: await service.list(actorOf(res).tenantId, from, to) });
    }),
  );
  // The history on a patient record; the patient's own record read is
  // audited by the patients routes.
  router.get(
    '/patients/:id/appointments',
    requireUser,
    handle(async (req, res) => {
      const id = req.params['id'];
      if (!isUuid(id)) throw new HttpError(404, 'not_found', 'Not found');
      const history = await service.forPatient(actorOf(res).tenantId, id);
      if (!history) throw new HttpError(404, 'not_found', 'Not found');
      res.json({ data: history });
    }),
  );
  router.post(
    '/appointments',
    handle(async (req, res) => {
      const appointment = await service.create(actorOf(res), input(req.body));
      res.status(201).json({ data: appointment });
    }),
  );
  router.put(
    '/appointments/:id',
    handle(async (req, res) => {
      const id = req.params['id'];
      if (!isUuid(id)) throw new HttpError(404, 'not_found', 'Not found');
      const appointment = await service.update(
        actorOf(res),
        id,
        input(req.body),
      );
      if (!appointment) throw new HttpError(404, 'not_found', 'Not found');
      res.json({ data: appointment });
    }),
  );

  return router;
}
