import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { db } from './db.js';

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_DIST = path.resolve(process.cwd(), 'client/dist');

async function main() {
  await db.init();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // TODO этап 2: /admin/api/*
  // TODO этап 3: /f/:slug, /f/:slug/submit

  // Статика фронтенда (JS/CSS)
  app.use('/assets', express.static(path.join(CLIENT_DIST, 'assets'), { immutable: true, maxAge: '1y' }));

  // SPA админки: /admin и любые вложенные пути, кроме /admin/api
  app.get(/^\/admin(?!\/api)(\/.*)?$/, (_req, res) => {
    const index = path.join(CLIENT_DIST, 'index.html');
    if (!existsSync(index)) {
      res.status(503).send('Клиент не собран. Выполните: npm run build:client');
      return;
    }
    res.sendFile(index);
  });

  app.get('/', (_req, res) => res.redirect('/admin'));

  app.listen(PORT, () => {
    console.log(`Server: http://localhost:${PORT}/admin`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
