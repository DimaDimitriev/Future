import { Router, type Request, type Response, type RequestHandler } from 'express';
import * as svc from './forms-service.js';
import { getAnalytics } from './analytics-service.js';
import { exportResponsesCsv, listResponses, parseResponseQuery } from './responses-service.js';

const wrap = (fn: (req: Request, res: Response) => Promise<unknown> | unknown): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res)).catch(next);
  };

const body = (req: Request): Record<string, unknown> =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};

export const adminRouter = Router();

// Перед каждым запросом закрываем формы, у которых наступила дата закрытия.
adminRouter.use((_req, _res, next) => {
  svc.applyScheduledClose().then(() => next(), next);
});

adminRouter.get('/forms', wrap((_req, res) => res.json(svc.listForms())));
adminRouter.post('/forms', wrap(async (req, res) => res.status(201).json(await svc.createForm(body(req)))));

adminRouter.get('/forms/:id', wrap((req, res) => res.json(svc.getFormDetail(req.params.id))));
adminRouter.put('/forms/:id', wrap(async (req, res) => res.json(await svc.updateForm(req.params.id, body(req)))));
adminRouter.delete('/forms/:id', wrap(async (req, res) => {
  await svc.deleteForm(req.params.id);
  res.status(204).end();
}));

adminRouter.post('/forms/:id/publish', wrap(async (req, res) => res.json(await svc.publishForm(req.params.id, body(req)))));
adminRouter.post('/forms/:id/unpublish', wrap(async (req, res) => res.json(await svc.unpublishForm(req.params.id))));
adminRouter.post('/forms/:id/close', wrap(async (req, res) => res.json(await svc.closeForm(req.params.id))));

adminRouter.get('/forms/:id/version', wrap((req, res) => res.json(svc.listVersions(req.params.id))));
adminRouter.post('/forms/:id/rollback/:versionId', wrap(async (req, res) =>
  res.json(await svc.rollbackForm(req.params.id, req.params.versionId))));

adminRouter.get('/forms/:id/responses', wrap((req, res) =>
  res.json(listResponses(req.params.id, parseResponseQuery(req.query)))));

adminRouter.get('/forms/:id/responses/export', wrap((req, res) => {
  const { filename, csv } = exportResponsesCsv(req.params.id, parseResponseQuery(req.query));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}));

adminRouter.get('/forms/:id/analytics', wrap((req, res) => {
  const { from, to } = parseResponseQuery(req.query); // тот же формат периода, что у откликов
  res.json(getAnalytics(req.params.id, { from, to }));
}));

adminRouter.use((_req, res) => {
  res.status(404).json({ error: 'Не найдено' });
});
