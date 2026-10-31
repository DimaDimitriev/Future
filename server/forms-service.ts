import { randomUUID, randomInt } from 'node:crypto';
import { db } from './db.js';
import { HttpError } from './errors.js';
import type { DbSchema, Form, FormVersion } from '../shared/types.js';
import { normalizeDraft, validateDraft, type DraftContent } from '../shared/validation.js';

const now = () => new Date().toISOString();
const SLUG_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'; // без похожих символов (l, o, 0, 1)

const sameContent = (a: DraftContent, b: DraftContent) =>
  JSON.stringify([a.title, a.description, a.fields]) === JSON.stringify([b.title, b.description, b.fields]);

function find(d: DbSchema, id: string): Form {
  const f = d.forms.find((x) => x.id === id);
  if (!f) throw new HttpError(404, 'Форма не найдена');
  return f;
}

function uniqueSlug(d: DbSchema): string {
  for (;;) {
    let s = '';
    for (let i = 0; i < 8; i++) s += SLUG_ALPHABET[randomInt(SLUG_ALPHABET.length)];
    if (!d.forms.some((f) => f.slug === s)) return s;
  }
}

function parseCloseAt(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new HttpError(400, 'Некорректная дата закрытия');
  }
  if (Date.parse(value) <= Date.now()) throw new HttpError(400, 'Дата закрытия должна быть в будущем');
  return new Date(value).toISOString();
}

function summarize(d: DbSchema, f: Form) {
  const cur = f.currentVersionId ? d.versions.find((v) => v.id === f.currentVersionId) : undefined;
  return {
    id: f.id,
    slug: f.slug,
    publicUrl: f.slug ? `/f/${f.slug}` : null,
    status: f.status,
    title: f.draft.title,
    closeAt: f.closeAt,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    responsesCount: d.responses.filter((r) => r.formId === f.id).length,
    currentVersionNumber: cur?.number ?? null,
    hasUnpublishedChanges: cur ? !sameContent(f.draft, cur) : false
  };
}

/** Закрывает опубликованные формы, у которых наступила дата closeAt. */
export async function applyScheduledClose() {
  const due = (f: Form) => f.status === 'published' && !!f.closeAt && Date.parse(f.closeAt) <= Date.now();
  if (!db.read().forms.some(due)) return;
  await db.mutate((d) => {
    for (const f of d.forms) {
      if (due(f)) { f.status = 'closed'; f.updatedAt = now(); }
    }
  });
}

export function listForms() {
  const d = db.read();
  return [...d.forms]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((f) => summarize(d, f));
}

export function getFormDetail(id: string) {
  const d = db.read();
  const f = find(d as DbSchema, id);
  return {
    ...summarize(d as DbSchema, f),
    description: f.draft.description,
    draft: f.draft,
    versionsCount: d.versions.filter((v) => v.formId === f.id).length
  };
}

export function createForm(body: Record<string, unknown>) {
  const raw = { title: body.title, description: body.description ?? '', fields: body.fields ?? [] };
  const errors = validateDraft(raw, false);
  if (errors.length) throw new HttpError(400, 'Некорректные данные', errors);
  const draft = normalizeDraft(raw);
  return db.mutate((d) => {
    const t = now();
    const form: Form = {
      id: randomUUID(), slug: null, status: 'draft', currentVersionId: null,
      draft, closeAt: null, createdAt: t, updatedAt: t
    };
    d.forms.push(form);
    return summarize(d, form);
  });
}

/** Сохраняет только черновик. Опубликованная версия не меняется. */
export function updateForm(id: string, body: Record<string, unknown>) {
  const existing = find(db.read() as DbSchema, id);
  const raw = {
    title: 'title' in body ? body.title : existing.draft.title,
    description: 'description' in body ? body.description : existing.draft.description,
    fields: 'fields' in body ? body.fields : existing.draft.fields
  };
  const errors = validateDraft(raw, false);
  if (errors.length) throw new HttpError(400, 'Некорректные данные', errors);
  const draft = normalizeDraft(raw);
  const closeAt = 'closeAt' in body ? parseCloseAt(body.closeAt) : undefined;

  return db.mutate((d) => {
    const f = find(d, id);
    f.draft = draft;
    if (closeAt !== undefined) f.closeAt = closeAt;
    f.updatedAt = now();
    return summarize(d, f);
  });
}

export function deleteForm(id: string) {
  return db.mutate((d) => {
    find(d, id);
    d.forms = d.forms.filter((f) => f.id !== id);
    d.versions = d.versions.filter((v) => v.formId !== id);
    d.responses = d.responses.filter((r) => r.formId !== id);
    d.events = d.events.filter((e) => e.formId !== id);
  });
}

/**
 * Публикация. Если черновик отличается от текущей версии — создаётся новая версия.
 * Если черновик совпадает с текущей версией (форма снята/закрыта) — форма просто открывается снова.
 */
export function publishForm(id: string, body: Record<string, unknown>) {
  const snapshot = find(db.read() as DbSchema, id);
  const errors = validateDraft(snapshot.draft, true);
  if (errors.length) throw new HttpError(400, 'Форма заполнена некорректно', errors);

  const closeAt = 'closeAt' in body ? parseCloseAt(body.closeAt) : snapshot.closeAt;
  if (closeAt && Date.parse(closeAt) <= Date.now()) {
    throw new HttpError(400, 'Дата закрытия уже прошла. Укажите новую или уберите её');
  }

  return db.mutate((d) => {
    const f = find(d, id);
    const cur = f.currentVersionId ? d.versions.find((v) => v.id === f.currentVersionId) : undefined;
    const changed = !cur || !sameContent(f.draft, cur);
    if (f.status === 'published' && !changed) throw new HttpError(409, 'Нет изменений для публикации');

    if (changed) {
      const number = Math.max(0, ...d.versions.filter((v) => v.formId === f.id).map((v) => v.number)) + 1;
      const version: FormVersion = {
        id: randomUUID(), formId: f.id, number,
        title: f.draft.title, description: f.draft.description,
        fields: structuredClone(f.draft.fields), createdAt: now()
      };
      d.versions.push(version);
      f.currentVersionId = version.id;
    }
    if (!f.slug) f.slug = uniqueSlug(d);
    f.closeAt = closeAt;
    f.status = 'published';
    f.updatedAt = now();
    return summarize(d, f);
  });
}

export function unpublishForm(id: string) {
  return db.mutate((d) => {
    const f = find(d, id);
    if (f.status === 'draft') throw new HttpError(409, 'Форма не опубликована');
    f.status = 'draft';
    f.closeAt = null;
    f.updatedAt = now();
    return summarize(d, f);
  });
}

export function closeForm(id: string) {
  return db.mutate((d) => {
    const f = find(d, id);
    if (f.status !== 'published') throw new HttpError(409, 'Закрыть можно только опубликованную форму');
    f.status = 'closed';
    f.updatedAt = now();
    return summarize(d, f);
  });
}

export function listVersions(id: string) {
  const d = db.read();
  const f = find(d as DbSchema, id);
  const all = d.versions.filter((v) => v.formId === id);
  const numberById = new Map(all.map((v) => [v.id, v.number] as const));
  const counts = new Map<string, number>();
  for (const r of d.responses) {
    if (r.formId === id) counts.set(r.versionId, (counts.get(r.versionId) ?? 0) + 1);
  }
  const versions = [...all]
    .sort((a, b) => b.number - a.number)
    .map((v) => ({
      ...v,
      isCurrent: v.id === f.currentVersionId,
      responsesCount: counts.get(v.id) ?? 0,
      restoredFromNumber: v.restoredFrom ? numberById.get(v.restoredFrom) ?? null : null
    }));
  return { currentVersionId: f.currentVersionId, versions };
}

/** Откат = новая версия, являющаяся копией выбранной. История не теряется. */
export function rollbackForm(id: string, versionId: string) {
  return db.mutate((d) => {
    const f = find(d, id);
    const target = d.versions.find((v) => v.id === versionId && v.formId === id);
    if (!target) throw new HttpError(404, 'Версия не найдена');
    const cur = f.currentVersionId ? d.versions.find((v) => v.id === f.currentVersionId) : undefined;
    if (cur && sameContent(target, cur)) throw new HttpError(409, 'Эта версия уже актуальна');

    const number = Math.max(0, ...d.versions.filter((v) => v.formId === id).map((v) => v.number)) + 1;
    const copy: FormVersion = {
      id: randomUUID(), formId: id, number,
      title: target.title, description: target.description,
      fields: structuredClone(target.fields), createdAt: now(), restoredFrom: target.id
    };
    d.versions.push(copy);
    f.currentVersionId = copy.id;
    f.draft = { title: copy.title, description: copy.description, fields: structuredClone(copy.fields) };
    f.updatedAt = now();
    return summarize(d, f);
  });
}
