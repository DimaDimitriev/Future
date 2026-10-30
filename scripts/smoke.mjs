// Сквозная проверка Admin API. Запуск: сервер должен работать (npm start), затем: npm run smoke
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const api = async (method, path, body) => {
  const res = await fetch(BASE + '/admin/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
};
const step = (name) => console.log('•', name);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const fields = [
  { id: 'f1', type: 'text', label: 'Имя', required: true, constraints: { minLength: 2, maxLength: 50 } },
  { id: 'f2', type: 'select', label: 'Курс', required: false, options: ['1', '2', '3'] },
  { id: 'f3', type: 'number', label: 'Возраст', required: false, constraints: { min: 14, max: 99 } }
];

let id;
try {
  step('создание формы (черновик)');
  let r = await api('POST', '/forms', { title: 'Smoke', description: 'test' });
  assert.equal(r.status, 201);
  assert.equal(r.data.status, 'draft');
  id = r.data.id;

  step('публикация пустой формы отклоняется');
  r = await api('POST', `/forms/${id}/publish`);
  assert.equal(r.status, 400);

  step('сохранение полей и публикация (версия 1, slug)');
  r = await api('PUT', `/forms/${id}`, { fields });
  assert.equal(r.status, 200);
  r = await api('POST', `/forms/${id}/publish`);
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'published');
  assert.equal(r.data.slug.length, 8);
  assert.equal(r.data.currentVersionNumber, 1);

  step('повторная публикация без изменений → 409');
  r = await api('POST', `/forms/${id}/publish`);
  assert.equal(r.status, 409);

  step('правка черновика не меняет опубликованную версию');
  r = await api('PUT', `/forms/${id}`, { title: 'Smoke v2' });
  assert.equal(r.data.hasUnpublishedChanges, true);
  assert.equal(r.data.currentVersionNumber, 1);

  step('публикация изменений → версия 2');
  r = await api('POST', `/forms/${id}/publish`);
  assert.equal(r.data.currentVersionNumber, 2);

  step('список версий');
  r = await api('GET', `/forms/${id}/version`);
  assert.equal(r.data.versions.length, 2);
  const v1 = r.data.versions.find((v) => v.number === 1);
  assert.equal(r.data.versions.find((v) => v.isCurrent).number, 2);

  step('откат к версии 1 → новая версия 3, история цела');
  r = await api('POST', `/forms/${id}/rollback/${v1.id}`);
  assert.equal(r.status, 200);
  assert.equal(r.data.currentVersionNumber, 3);
  assert.equal(r.data.title, 'Smoke');
  r = await api('GET', `/forms/${id}/version`);
  assert.equal(r.data.versions.length, 3);

  step('повторный откат к тому же содержимому → 409');
  r = await api('POST', `/forms/${id}/rollback/${v1.id}`);
  assert.equal(r.status, 409);

  step('закрытие, повторное открытие, снятие с публикации');
  r = await api('POST', `/forms/${id}/close`);
  assert.equal(r.data.status, 'closed');
  r = await api('POST', `/forms/${id}/publish`);
  assert.equal(r.data.status, 'published');
  assert.equal(r.data.currentVersionNumber, 3);
  r = await api('POST', `/forms/${id}/unpublish`);
  assert.equal(r.data.status, 'draft');

  step('автозакрытие по дате (ждём ~3 с)');
  r = await api('POST', `/forms/${id}/publish`, { closeAt: new Date(Date.now() + 2000).toISOString() });
  assert.equal(r.data.status, 'published');
  await sleep(3000);
  r = await api('GET', `/forms/${id}`);
  assert.equal(r.data.status, 'closed');

  step('список форм');
  r = await api('GET', '/forms');
  assert.ok(r.data.some((f) => f.id === id));

  step('удаление');
  r = await api('DELETE', `/forms/${id}`);
  assert.equal(r.status, 204);
  r = await api('GET', `/forms/${id}`);
  assert.equal(r.status, 404);
  id = null;
  console.log('\nВсе проверки пройдены ✓');
} catch (e) {
  console.error('\nОшибка:', e.message);
  process.exitCode = 1;
} finally {
  if (id) await api('DELETE', `/forms/${id}`);
}
