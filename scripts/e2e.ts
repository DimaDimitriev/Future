// Запуск: npm test. Поднимает сервер на временных данных (рабочая база не затрагивается),
// прогоняет все сквозные проверки и удаляет временные данные.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = process.env.E2E_PORT ?? '3917';
const dataDir = mkdtempSync(path.join(tmpdir(), 'forms-e2e-'));
process.env.PORT = PORT;
process.env.DATA_DIR = dataDir;
const base = `http://localhost:${PORT}`;

await import('../server/index.ts');

async function waitForHealth() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) return;
    } catch { /* сервер ещё стартует */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Сервер не запустился за 10 секунд');
}

const run = (script: string) =>
  new Promise<number>((resolve) => {
    const child = spawn(process.execPath, [script], { stdio: 'inherit', env: { ...process.env, BASE_URL: base } });
    child.on('exit', (code) => resolve(code ?? 1));
  });

let failed = 0;
try {
  await waitForHealth();
  for (const script of ['scripts/smoke.mjs', 'scripts/smoke-public.mjs', 'scripts/smoke-reports.mjs']) {
    console.log(`\n=== ${script} ===`);
    if ((await run(script)) !== 0) failed++;
  }
} catch (e) {
  console.error(e);
  failed++;
} finally {
  rmSync(dataDir, { recursive: true, force: true });
}

console.log(failed ? `\nПровалено наборов проверок: ${failed}` : '\nВсе наборы проверок пройдены ✓');
process.exit(failed ? 1 : 0);
