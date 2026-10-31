// Проверка откликов, CSV, аналитики и версий. Сервер должен работать: npm run smoke:reports
import assert from 'node:assert/strict';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const JSON_H = { 'Content-Type': 'application/json' };
const MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148';
const admin = async (method, path, body) => {
  const res = await fetch(BASE + '/admin/api' + path, { method, headers: body ? JSON_H : undefined, body: body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  return { status: res.status, data: t && res.headers.get('content-type')?.includes('json') ? JSON.parse(t) : t, headers: res.headers };
};
const event = (slug, session, type, fieldId, ua) =>
  fetch(`${BASE}/f/${slug}/event`, { method: 'POST', headers: { ...JSON_H, ...(ua ? { 'User-Agent': ua } : {}) }, body: JSON.stringify({ sessionId: session, type, fieldId }) });
const step = (n) => console.log('•', n);

const fields = [
  { id: 'f1', type: 'text', label: 'Имя', required: true },
  { id: 'f2', type: 'select', label: 'Курс', required: false, options: ['1', '2'] },
  { id: 'f3', type: 'email', label: 'Email', required: false }
];

let id;
try {
  let r = await admin('POST', '/forms', { title: 'Reports smoke', fields });
  id = r.data.id;
  r = await admin('POST', `/forms/${id}/publish`);
  const slug = r.data.slug;

  step('пустая аналитика');
  r = await admin('GET', `/forms/${id}/analytics`);
  assert.equal(r.status, 200);
  assert.equal(r.data.hasData, false);
  assert.equal(r.data.funnel.views, 0);
  assert.equal(r.data.funnel.startRate, null);

  step('валидация событий');
  assert.equal((await event(slug, 'sess_valid01', 'nope')).status, 400);
  assert.equal((await event(slug, 'x', 'view')).status, 400);
  assert.equal((await event(slug, 'sess_valid01', 'field_focus', 'zzz')).status, 400);
  assert.equal((await event('nope1234', 'sess_valid01', 'view')).status, 404);

  step('четыре сессии: A отправил, B бросил на f2, C только открыл (телефон), D бросил на f1 (телефон)');
  // A
  for (const [t, f] of [['view'], ['view'], ['start', 'f1'], ['field_focus', 'f1'], ['field_focus', 'f1'], ['field_focus', 'f2']]) {
    assert.equal((await event(slug, 'sess_AAAAAAAA', t, f)).status, 204);
  }
  let res = await fetch(`${BASE}/f/${slug}/submit`, { method: 'POST', headers: JSON_H, body: JSON.stringify({ sessionId: 'sess_AAAAAAAA', answers: { f1: 'Иван Петров', f2: '1', f3: 'ivan@example.com' } }) });
  assert.equal(res.status, 201);
  assert.equal((await event(slug, 'sess_AAAAAAAA', 'field_focus', 'f3')).status, 204); // после отправки — игнор
  // B
  for (const [t, f] of [['view'], ['start', 'f1'], ['field_focus', 'f1'], ['field_focus', 'f2'], ['field_error', 'f2'], ['field_error', 'f2']]) {
    await event(slug, 'sess_BBBBBBBB', t, f);
  }
  // C (телефон)
  await event(slug, 'sess_CCCCCCCC', 'view', undefined, MOBILE);
  // D (телефон)
  for (const [t, f] of [['view'], ['start', 'f1'], ['field_focus', 'f1']]) await event(slug, 'sess_DDDDDDDD', t, f, MOBILE);

  step('воронка, устройства, слабые места');
  r = await admin('GET', `/forms/${id}/analytics`);
  const a = r.data;
  assert.equal(a.hasData, true);
  assert.deepEqual([a.funnel.views, a.funnel.started, a.funnel.submitted], [4, 3, 1]);
  assert.equal(a.funnel.startRate, 0.75);
  assert.equal(a.funnel.submitRate, 1 / 3);
  assert.equal(a.funnel.overallRate, 0.25);
  assert.deepEqual([a.devices.desktop.views, a.devices.desktop.started, a.devices.desktop.submitted], [2, 2, 1]);
  assert.deepEqual([a.devices.mobile.views, a.devices.mobile.started, a.devices.mobile.submitted], [2, 1, 0]);
  assert.equal(a.abandoned.total, 2);
  const w = Object.fromEntries(a.weakSpots.map((x) => [x.fieldId, x]));
  assert.equal(w.f1.reached, 3); assert.equal(w.f1.abandonedHere, 1);
  assert.equal(w.f2.reached, 2); assert.equal(w.f2.abandonedHere, 1); assert.equal(w.f2.errorSessions, 1);
  assert.equal(w.f2.dropOffRate, 0.5);
  assert.equal(w.f3.reached, 0); assert.equal(w.f3.abandonedHere, 0);
  assert.deepEqual(a.weakSpots.map((x) => x.fieldId), ['f1', 'f2', 'f3']);

  step('период: будущее — пусто, прошлое+будущее — все');
  r = await admin('GET', `/forms/${id}/analytics?from=${encodeURIComponent(new Date(Date.now() + 86400000).toISOString())}`);
  assert.equal(r.data.hasData, false);
  r = await admin('GET', `/forms/${id}/analytics?from=${encodeURIComponent(new Date(Date.now() - 86400000).toISOString())}`);
  assert.equal(r.data.funnel.views, 4);
  r = await admin('GET', `/forms/${id}/analytics?from=bad`);
  assert.equal(r.status, 400);

  step('отклики: список, поиск, даты');
  r = await admin('GET', `/forms/${id}/responses`);
  assert.equal(r.data.total, 1);
  assert.equal(r.data.items[0].answers.f1, 'Иван Петров');
  assert.equal(r.data.items[0].device, 'desktop');
  r = await admin('GET', `/forms/${id}/responses?q=${encodeURIComponent('петров')}`);
  assert.equal(r.data.total, 1);
  r = await admin('GET', `/forms/${id}/responses?q=nothing`);
  assert.equal(r.data.total, 0);
  assert.equal(r.data.overallTotal, 1);

  step('экспорт CSV');
  res = await fetch(`${BASE}/admin/api/forms/${id}/responses/export`);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('content-type').startsWith('text/csv'));
  assert.ok(res.headers.get('content-disposition').includes('attachment'));
  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], 'нужен BOM для Excel');
  const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).slice(1);
  assert.ok(csv.startsWith('Дата отправки;Устройство;Версия формы;Имя;Курс;Email'));
  assert.ok(csv.includes(';Иван Петров;1;ivan@example.com'));

  step('версии: публикация v2, откат к v1, число откликов по версиям');
  await admin('PUT', `/forms/${id}`, { title: 'Reports smoke v2', fields: fields.slice(0, 2) });
  r = await admin('POST', `/forms/${id}/publish`);
  assert.equal(r.data.currentVersionNumber, 2);
  r = await admin('GET', `/forms/${id}/version`);
  const v1 = r.data.versions.find((v) => v.number === 1);
  assert.equal(v1.responsesCount, 1);
  r = await admin('POST', `/forms/${id}/rollback/${v1.id}`);
  assert.equal(r.data.currentVersionNumber, 3);
  r = await admin('GET', `/forms/${id}/version`);
  assert.equal(r.data.versions.length, 3);
  assert.equal(r.data.versions[0].restoredFromNumber, 1);
  assert.equal(r.data.versions[0].isCurrent, true);
  r = await admin('GET', `/forms/${id}`);
  assert.equal(r.data.draft.title, 'Reports smoke');
  assert.equal(r.data.draft.fields.length, 3);
  r = await admin('GET', `/forms/${id}/responses`);
  assert.equal(r.data.total, 1); // отклик остался на месте

  step('закрытая форма не принимает события');
  await admin('POST', `/forms/${id}/close`);
  assert.equal((await event(slug, 'sess_EEEEEEEE', 'view')).status, 404);

  console.log('\nВсе проверки отчётов пройдены ✓');
} catch (e) {
  console.error('\nОшибка:', e.message);
  process.exitCode = 1;
} finally {
  if (id) await admin('DELETE', `/forms/${id}`);
}
