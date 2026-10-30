import { Router, type Request, type Response, type RequestHandler } from 'express';
import * as svc from './forms-service.js';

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

// Заглушки: наполняются на этапах 6 и 7.
adminRouter.get('/forms/:id/responses', wrap((req, res) => {
  svc.getFormDetail(req.params.id); // 404, если формы нет
  res.json({ items: [], total: 0 });
}));
adminRouter.get('/forms/:id/analytics', wrap((req, res) => {
  svc.getFormDetail(req.params.id);
  res.json({ devices: { mobile: 0, desktop: 0 }, funnel: { views: 0, started: 0, submitted: 0 }, weakSpots: [] });
}));

adminRouter.use((_req, res) => {
  res.status(404).json({ error: 'Не найдено' });
});