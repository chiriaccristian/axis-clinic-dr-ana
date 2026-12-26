import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import {
  isUuid,
  parseLocationInput,
  parsePracticeProfile,
  parseProcedureInput,
  type Parsed,
} from '@org/cabinet-models';
import { Router, type RequestHandler } from 'express';
import type { Catalog } from './catalog';

function valid<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
  return parsed.value;
}

function existingId(value: string): string {
  if (!isUuid(value)) throw new HttpError(404, 'not_found', 'Not found');
  return value;
}

function found<T>(row: T | null): T {
  if (!row) throw new HttpError(404, 'not_found', 'Not found');
  return row;
}

/**
 * Routes, mounted under /api, for any logged-in user of the practice:
 *   GET/POST /locations, PUT /locations/:id,
 *   GET/POST /procedures, PUT /procedures/:id,
 *   GET/PUT /settings/practice (company and doctor shown on forms)
 * Deactivate with PUT `active: false`; rows are kept for past appointments.
 */
export function createCatalogRouter(
  catalog: Catalog,
  requireUser: RequestHandler,
): Router {
  const router = Router();
  router.use(['/locations', '/procedures', '/settings/practice'], requireUser);
  const tenant = (res: Parameters<typeof currentUser>[0]) =>
    currentUser(res).tenantId;

  router.get(
    '/locations',
    handle(async (req, res) => {
      res.json({ data: await catalog.listLocations(tenant(res)) });
    }),
  );
  router.post(
    '/locations',
    handle(async (req, res) => {
      const input = valid(parseLocationInput(req.body));
      res
        .status(201)
        .json({ data: await catalog.createLocation(tenant(res), input) });
    }),
  );
  router.put(
    '/locations/:id',
    handle(async (req, res) => {
      const id = existingId(req.params['id']);
      const input = valid(parseLocationInput(req.body));
      res.json({
        data: found(await catalog.updateLocation(tenant(res), id, input)),
      });
    }),
  );

  router.get(
    '/procedures',
    handle(async (req, res) => {
      res.json({ data: await catalog.listProcedures(tenant(res)) });
    }),
  );
  router.post(
    '/procedures',
    handle(async (req, res) => {
      const input = valid(parseProcedureInput(req.body));
      res
        .status(201)
        .json({ data: await catalog.createProcedure(tenant(res), input) });
    }),
  );
  router.put(
    '/procedures/:id',
    handle(async (req, res) => {
      const id = existingId(req.params['id']);
      const input = valid(parseProcedureInput(req.body));
      res.json({
        data: found(await catalog.updateProcedure(tenant(res), id, input)),
      });
    }),
  );

  router.get(
    '/settings/practice',
    handle(async (req, res) => {
      res.json({ data: await catalog.profile(tenant(res)) });
    }),
  );
  router.put(
    '/settings/practice',
    handle(async (req, res) => {
      const profile = valid(parsePracticeProfile(req.body));
      res.json({ data: await catalog.setProfile(tenant(res), profile) });
    }),
  );

  return router;
}
