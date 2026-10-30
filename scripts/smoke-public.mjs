// Проверка публичной части. Сервер должен работать (npm start), затем: npm run smoke:public
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const json = { 'Content-Type': 'application/json' };
const admin = async (method, path, body) => {
  const res = await fetch(BASE + '/admin/api' + path, { method, headers: body ? json : undefined, body: body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  return { status: res.status, data: t ? JSON.parse(t) : null };
};
const getJson = (slug) => fetch(`${BASE}/f/${slug}`, { headers: { Accept: 'application/json' } });
const submit = (slug, body, ua) =>
  fetch(`${BASE}/f/${slug}/submit`, { method: 'POST', headers: { ...json, ...(ua ? { 'User-Agent': ua } : {}) }, body: JSON.stringify(body) });
const step = (n) => console.log('•', n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fields = [
  { id: 'f1', type: 'text', label: 'Имя', required: true, constraints: { minLength: 2 } },
  { id: 'f2', type: 'email', label: 'Email', required: true },
  { id: 'f3', type: 'number', label: 'Возраст', required: false, constraints: { min: 14, max: 99 } },
  { id: 'f4', type: 'checkbox', label: 'Согласие', required: true }
];

let id;
try {
  let r = await admin('POST', '/forms', { title: 'Public smoke <b>', fields });
  id = r.data.id;
  r = await admin('POST', `/forms/${id}/publish`);
  const slug = r.data.slug;
  const v1 = r.data.currentVersionNumber;

  step('GET /f/:slug (JSON): описание формы');
  let res = await getJson(slug);
  assert.equal(res.status, 200);
  const form = await res.json();
  assert.equal(form.fields.length, 4);
  assert.ok(form.versionId);

  step('GET /f/:slug (HTML): страница с встроенными данными');
  res = await fetch(`${BASE}/f/${slug}`);
  assert.equal(res.status, 200, 'клиент не собран? выполните npm run build:client');
  const html = await res.text();
  assert.ok(html.includes('id="__FORM__"'));
  assert.ok(!html.includes('<b>'), 'заголовок должен быть экранирован');

  step('неизвестный slug → 404 (HTML и JSON)');
  res = await fetch(`${BASE}/f/nope1234`);
  assert.equal(res.status, 404);
  assert.ok((await res.text()).includes('Форма не найдена'));
  res = await getJson('nope1234');
  assert.equal(res.status, 404);
  assert.equal((await res.json()).reason, 'not_found');

  step('невалидные ответы → 422 с ошибками по полям');
  res = await submit(slug, { versionId: form.versionId, answers: { f1: 'А', f2: 'bad', f3: '5' } });
  assert.equal(res.status, 422);
  const err = await res.json();
  assert.deepEqual(Object.keys(err.fieldErrors).sort(), ['f1', 'f2', 'f3', 'f4']);

  step('валидный отклик → 201');
  const sessionId = 'sess_' + Math.random().toString(36).slice(2, 12);
  const good = { versionId: form.versionId, sessionId, answers: { f1: 'Иван', f2: 'ivan@example.com', f3: '20', f4: true, extra: 'x' } };
  res = await submit(slug, good, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148');
  assert.equal(res.status, 201);
  const ok = await res.json();
  assert.equal(ok.duplicate, false);

  step('повтор той же сессии → 200, без дубля');
  res = await submit(slug, good);
  assert.equal(res.status, 200);
  const dup = await res.json();
  assert.equal(dup.duplicate, true);
  assert.equal(dup.responseId, ok.responseId);
  r = await admin('GET', '/forms');
  assert.equal(r.data.find((f) => f.id === id).responsesCount, 1);

  step('новая версия: отклик на старую версию принимается, неизвестная версия → 400');
  await admin('PUT', `/forms/${id}`, { title: 'Public smoke v2' });
  r = await admin('POST', `/forms/${id}/publish`);
  assert.equal(r.data.currentVersionNumber, v1 + 1);
  res = await submit(slug, { versionId: form.versionId, answers: { f1: 'Анна', f2: 'a@b.co', f4: true } });
  assert.equal(res.status, 201);
  res = await submit(slug, { versionId: 'nonexistent', answers: {} });
  assert.equal(res.status, 400);
  res = await submit(slug, { answers: 'oops' });
  assert.equal(res.status, 400);

  step('закрытая форма → 404 со страницей «Приём откликов завершён»');
  await admin('POST', `/forms/${id}/close`);
  res = await fetch(`${BASE}/f/${slug}`);
  assert.equal(res.status, 404);
  assert.ok((await res.text()).includes('Приём откликов завершён'));
  res = await getJson(slug);
  assert.equal((await res.json()).reason, 'closed');
  res = await submit(slug, good);
  assert.equal(res.status, 404);

  step('снятая с публикации форма → 404 «Форма недоступна»');
  await admin('POST', `/forms/${id}/unpublish`);
  res = await getJson(slug);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).reason, 'unavailable');

  step('закрытие по дате: форма закрывается сама (~3 с)');
  await admin('POST', `/forms/${id}/publish`, { closeAt: new Date(Date.now() + 2000).toISOString() });
  res = await getJson(slug);
  assert.equal(res.status, 200);
  await sleep(3000);
  res = await getJson(slug);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).reason, 'closed');

  console.log('\nВсе проверки публичной части пройдены ✓');
} catch (e) {
  console.error('\nОшибка:', e.message);
  process.exitCode = 1;
} finally {
  if (id) await admin('DELETE', `/forms/${id}`);
}
