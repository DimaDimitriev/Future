// Если клиент ещё не собран (например, npm install запускали с --ignore-scripts), собираем его перед стартом.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

if (!existsSync('client/dist/index.html')) {
  console.log('Клиент не собран, собираю…');
  const r = spawnSync('npm', ['run', 'build:client'], { stdio: 'inherit', shell: true });
  process.exit(r.status ?? 1);
}
