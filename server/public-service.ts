import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { HttpError } from './errors.js';
import type { Device } from './device.js';
import type { DbSchema, Form, FormVersion } from '../shared/types.js';
import { normalizeAnswers, validateAnswers } from '../shared/validation.js';

export type PublicState =
  | { state: 'open'; form: Form; version: FormVersion }
  | { state: 'closed'; title: string }
  | { state: 'unavailable' }
  | { state: 'not_found' };

export const UNAVAILABLE_MESSAGES = {
  closed: 'Приём откликов завершён',
  unavailable: 'Форма недоступна',
  not_found: 'Форма не найдена'
} as const;

const SLUG_RE = /^[a-z0-9]{1,32}$/i;

/**
 * Эффективное состояние формы для публичной ссылки.
 * Дата closeAt учитывается сразу, не дожидаясь таймера автозакрытия.
 */
export function resolvePublicForm(d: Readonly<DbSchema>, slug: string): PublicState {
  if (!SLUG_RE.test(slug)) return { state: 'not_found' };
  const form = d.forms.find((f) => f.slug === slug);
  if (!form) return { state: 'not_found' };

  const version = form.currentVersionId ? d.versions.find((v) => v.id === form.currentVersionId) : undefined;
  if (!version) return { state: 'unavailable' };

  const expired = !!form.closeAt && Date.parse(form.closeAt) <= Date.now();
  if (form.status === 'closed' || (form.status === 'published' && expired)) {
    return { state: 'closed', title: version.title };
  }
  if (form.status !== 'published') return { state: 'unavailable' };
  return { state: 'open', form, version };
}

export function lookupPublicForm(slug: string): PublicState {
  return resolvePublicForm(db.read(), slug);
}

export function toPublicPayload(slug: string, v: FormVersion) {
  return { slug, versionId: v.id, title: v.title, description: v.description, fields: v.fields };
}

const unavailableError = (state: 'closed' | 'unavailable' | 'not_found') =>
  new HttpError(404, UNAVAILABLE_MESSAGES[state], undefined, { reason: state });

export interface SubmitResult {
  responseId: string;
  duplicate: boolean;
}

export function submitResponse(slug: string, body: unknown, device: Device): Promise<SubmitResult> {
  const b = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.answers !== 'object' || b.answers === null || Array.isArray(b.answers)) {
    return Promise.reject(new HttpError(400, 'Некорректный запрос: ожидается объект answers'));
  }
  const clientSession = typeof b.sessionId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(b.sessionId);
  const sessionId = clientSession ? (b.sessionId as string) : randomUUID();
  const requestedVersion = b.versionId;
  if (requestedVersion !== undefined && typeof requestedVersion !== 'string') {
    return Promise.reject(new HttpError(400, 'Некорректный versionId'));
  }

  return db.mutate((d) => {
    // Состояние проверяем внутри очереди записи: форма могла закрыться, пока запрос ждал.
    const st = resolvePublicForm(d, slug);
    if (st.state !== 'open') throw unavailableError(st.state);
    const { form } = st;

    // Повторная отправка той же сессии (двойной клик) не создаёт дубль.
    if (clientSession) {
      const existing = d.responses.find((r) => r.formId === form.id && r.sessionId === sessionId);
      if (existing) return { responseId: existing.id, duplicate: true };
    }

    // Валидируем по версии, которую студент реально видел; без versionId — по текущей.
    let version = st.version;
    if (requestedVersion !== undefined) {
      const found = d.versions.find((v) => v.id === requestedVersion && v.formId === form.id);
      if (!found) throw new HttpError(400, 'Неизвестная версия формы');
      version = found;
    }

    const fieldErrors = validateAnswers(version.fields, b.answers);
    if (Object.keys(fieldErrors).length > 0) {
      throw new HttpError(422, 'Проверьте заполнение формы', undefined, { fieldErrors });
    }

    const createdAt = new Date().toISOString();
    const responseId = randomUUID();
    d.responses.push({
      id: responseId, formId: form.id, versionId: version.id, sessionId, device,
      answers: normalizeAnswers(version.fields, b.answers), createdAt
    });
    d.events.push({
      id: randomUUID(), formId: form.id, versionId: version.id, sessionId,
      type: 'submit', device, createdAt
    });
    return { responseId, duplicate: false };
  });
}
