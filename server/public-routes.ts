import { Router, type Request, type Response, type RequestHandler } from 'express';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { detectDevice } from './device.js';
import { lookupPublicForm, submitResponse, toPublicPayload, UNAVAILABLE_MESSAGES } from './public-service.js';
import { recordEvent } from './analytics-service.js';
import { injectFormData, renderUnavailablePage } from './public-pages.js';

const INDEX_HTML = path.resolve(process.cwd(), 'client/dist/index.html');

const wrap = (fn: (req: Request, res: Response) => Promise<unknown> | unknown): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res)).catch(next);
  };

export const publicRouter = Router();

publicRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex');
  next();
});

// Браузер получает HTML (клиент + встроенные данные формы), Accept: application/json — чистый JSON.
publicRouter.get('/:slug', wrap(async (req, res) => {
  const st = lookupPublicForm(req.params.slug);
  const wantsJson = req.accepts(['html', 'json']) === 'json';

  if (st.state !== 'open') {
    if (wantsJson) {
      res.status(404).json({ error: UNAVAILABLE_MESSAGES[st.state], reason: st.state });
    } else {
      res.status(404).type('html').send(renderUnavailablePage(st.state, st.state === 'closed' ? st.title : undefined));
    }
    return;
  }

  const payload = toPublicPayload(st.form.slug as string, st.version);
  if (wantsJson) {
    res.json(payload);
    return;
  }

  let html: string;
  try {
    html = await readFile(INDEX_HTML, 'utf8');
  } catch {
    res.status(503).type('text').send('Клиент не собран. Выполните: npm run build:client');
    return;
  }
  res.type('html').send(injectFormData(html, payload));
}));

publicRouter.post('/:slug/submit', wrap(async (req, res) => {
  const result = await submitResponse(req.params.slug, req.body, detectDevice(req.get('user-agent')));
  res.status(result.duplicate ? 200 : 201).json({ ok: true, ...result });
}));

// События аналитики (view, start, field_focus, field_error). Ответ без тела.
publicRouter.post('/:slug/event', wrap(async (req, res) => {
  await recordEvent(req.params.slug, req.body, detectDevice(req.get('user-agent')));
  res.status(204).end();
}));
