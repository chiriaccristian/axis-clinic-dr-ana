import { currentUser, handle } from '@org/cabinet-api-auth';
import { HttpError } from '@org/cabinet-api-core';
import {
  isUuid,
  parseExpenseCategoryInput,
  parseExpenseInput,
  parseIncomeInput,
  parseMonth,
  type Parsed,
} from '@org/cabinet-models';
import { Router, type RequestHandler, type Response } from 'express';
import type { Actor, MoneyService } from './money.service';
import type { ReportsService } from './reports.service';

function actorOf(res: Response): Actor {
  const user = currentUser(res);
  return { tenantId: user.tenantId, userId: user.id };
}

function valid<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) throw new HttpError(400, parsed.code, 'Invalid input');
  return parsed.value;
}

function existingId(value: string): string {
  if (!isUuid(value)) throw new HttpError(404, 'not_found', 'Not found');
  return value;
}

/**
 * Routes, mounted under /api, for logged-in users of the practice:
 *   GET /money?month=YYYY-MM (entries and totals),
 *   POST /money/income, POST /money/expenses, DELETE /money/:id,
 *   GET/POST /money/categories, PUT /money/categories/:id,
 *   GET /reports/monthly?month=YYYY-MM (when a ReportsService is given).
 * The entry time is set by the server.
 */
export function createMoneyRouter(
  service: MoneyService,
  requireUser: RequestHandler,
  reports?: ReportsService,
): Router {
  const router = Router();
  router.use('/money', requireUser);

  if (reports)
    router.get(
      '/reports/monthly',
      requireUser,
      handle(async (req, res) => {
        const { month } = valid(parseMonth(req.query['month']));
        res.json({
          data: await reports.monthly(actorOf(res).tenantId, month),
        });
      }),
    );

  router.get(
    '/money',
    handle(async (req, res) => {
      const { month, from, to } = valid(parseMonth(req.query['month']));
      res.json({
        data: await service.month(actorOf(res).tenantId, month, from, to),
      });
    }),
  );
  router.post(
    '/money/income',
    handle(async (req, res) => {
      const input = valid(parseIncomeInput(req.body));
      res
        .status(201)
        .json({ data: await service.addIncome(actorOf(res), input) });
    }),
  );
  router.post(
    '/money/expenses',
    handle(async (req, res) => {
      const input = valid(parseExpenseInput(req.body));
      res
        .status(201)
        .json({ data: await service.addExpense(actorOf(res), input) });
    }),
  );

  router.get(
    '/money/categories',
    handle(async (req, res) => {
      res.json({ data: await service.categories(actorOf(res).tenantId) });
    }),
  );
  router.post(
    '/money/categories',
    handle(async (req, res) => {
      const input = valid(parseExpenseCategoryInput(req.body));
      res.status(201).json({
        data: await service.createCategory(actorOf(res).tenantId, input),
      });
    }),
  );
  router.put(
    '/money/categories/:id',
    handle(async (req, res) => {
      const id = existingId(req.params['id']);
      const input = valid(parseExpenseCategoryInput(req.body));
      const row = await service.updateCategory(
        actorOf(res).tenantId,
        id,
        input,
      );
      if (!row) throw new HttpError(404, 'not_found', 'Not found');
      res.json({ data: row });
    }),
  );

  router.delete(
    '/money/:id',
    handle(async (req, res) => {
      const id = existingId(req.params['id']);
      if (!(await service.remove(actorOf(res), id)))
        throw new HttpError(404, 'not_found', 'Not found');
      res.status(204).end();
    }),
  );

  return router;
}
