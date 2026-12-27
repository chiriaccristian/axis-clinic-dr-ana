import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import { asRecord, isUuid, parsePatientInput } from '@org/cabinet-models';
import { Router, type RequestHandler, type Response } from 'express';
import type { Actor, PatientsService } from './patients.service';

function actorOf(res: Response): Actor {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

function input(body: unknown) {
  const parsed = parsePatientInput(body);
  if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
  return parsed.value;
}

function patientId(value: string): string {
  if (!isUuid(value)) throw new HttpError(404, 'not_found', 'Not found');
  return value;
}

function found<T>(value: T | null): T {
  if (!value) throw new HttpError(404, 'not_found', 'Not found');
  return value;
}

/**
 * Routes, mounted under /api, for logged-in users of the practice:
 *   GET /patients (changed last), POST /patients/search { query },
 *   POST /patients, GET /patients/:id, PUT /patients/:id,
 *   GET /patients/:id/history-counts (what a deletion takes) and
 *   DELETE /patients/:id (the record with its whole history).
 * The search text travels in the body: names never go into URLs or logs.
 */
export function createPatientsRouter(
  service: PatientsService,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use('/patients', requireUser);

  router.get(
    '/patients',
    handle(async (req, res) => {
      res.json({ data: await service.list(actorOf(res).tenantId) });
    }),
  );
  router.post(
    '/patients/search',
    handle(async (req, res) => {
      const query = asRecord(req.body)['query'];
      if (typeof query !== 'string' || query.length > 100)
        throw new HttpError(400, 'invalid_query', 'Invalid query');
      res.json({ data: await service.list(actorOf(res).tenantId, query) });
    }),
  );
  router.post(
    '/patients',
    handle(async (req, res) => {
      const patient = await service.create(actorOf(res), input(req.body));
      res.status(201).json({ data: patient });
    }),
  );
  router.get(
    '/patients/:id',
    handle(async (req, res) => {
      const id = patientId(req.params['id']);
      res.json({ data: found(await service.get(actorOf(res), id)) });
    }),
  );
  router.put(
    '/patients/:id',
    handle(async (req, res) => {
      const id = patientId(req.params['id']);
      const patient = await service.update(actorOf(res), id, input(req.body));
      res.json({ data: found(patient) });
    }),
  );
  router.get(
    '/patients/:id/history-counts',
    handle(async (req, res) => {
      const id = patientId(req.params['id']);
      const counts = await service.historyCounts(actorOf(res).tenantId, id);
      res.json({ data: found(counts) });
    }),
  );
  router.delete(
    '/patients/:id',
    handle(async (req, res) => {
      const id = patientId(req.params['id']);
      if (!(await service.remove(actorOf(res), id)))
        throw new HttpError(404, 'not_found', 'Not found');
      res.status(204).end();
    }),
  );

  return router;
}
