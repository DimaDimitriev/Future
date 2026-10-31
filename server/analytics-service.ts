import { randomUUID } from 'node:crypto';
import { db, NO_CHANGE } from './db.js';
import { HttpError } from './errors.js';
import type { Device } from './device.js';
import type { AnalyticsEvent, AnalyticsEventType } from '../shared/types.js';
import { resolvePublicForm, UNAVAILABLE_MESSAGES } from './public-service.js';
import { buildColumns } from './responses-service.js';

/* ---------- Приём событий с публичной формы ---------- */

const CLIENT_EVENTS: AnalyticsEventType[] = ['view', 'start', 'field_focus', 'field_error'];
const MAX_EVENTS_PER_SESSION = 200;
const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * События — «по возможности»: дубли и лишнее отбрасываются молча.
 * view и start учитываются раз на сессию; фокус — только при смене поля; ошибка — раз на поле.
 */
export function recordEvent(slug: string, body: unknown, device: Device): Promise<void> {
  const b = typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  if (!b) return Promise.reject(new HttpError(400, 'Некорректный запрос'));
  const type = b.type as AnalyticsEventType;
  if (!CLIENT_EVENTS.includes(type)) return Promise.reject(new HttpError(400, 'Неизвестный тип события'));
  if (typeof b.sessionId !== 'string' || !SESSION_RE.test(b.sessionId)) {
    return Promise.reject(new HttpError(400, 'Некорректный sessionId'));
  }
  const sessionId = b.sessionId;
  const needsField = type === 'field_focus' || type === 'field_error' || type === 'start';
  const fieldId = typeof b.fieldId === 'string' ? b.fieldId : undefined;

  return db.mutate((d) => {
    const st = resolvePublicForm(d, slug);
    if (st.state !== 'open') {
      throw new HttpError(404, UNAVAILABLE_MESSAGES[st.state], undefined, { reason: st.state });
    }
    const { form } = st;
    let version = st.version;
    if (typeof b.versionId === 'string') {
      version = d.versions.find((v) => v.id === b.versionId && v.formId === form.id) ?? version;
    }
    if (needsField && type !== 'start' && !version.fields.some((f) => f.id === fieldId)) {
      throw new HttpError(400, 'Неизвестное поле');
    }

    const mine = d.events.filter((e) => e.formId === form.id && e.sessionId === sessionId);
    if (mine.length >= MAX_EVENTS_PER_SESSION) return NO_CHANGE;
    if (mine.some((e) => e.type === 'submit')) return NO_CHANGE; // после отправки события не нужны
    if (type === 'view' && mine.some((e) => e.type === 'view')) return NO_CHANGE;
    if (type === 'start' && mine.some((e) => e.type === 'start')) return NO_CHANGE;
    if (type === 'field_focus') {
      const last = [...mine].reverse().find((e) => e.type === 'field_focus');
      if (last?.fieldId === fieldId) return NO_CHANGE;
    }
    if (type === 'field_error' && mine.some((e) => e.type === 'field_error' && e.fieldId === fieldId)) return NO_CHANGE;

    const ev: AnalyticsEvent = {
      id: randomUUID(), formId: form.id, versionId: version.id, sessionId, type, device,
      createdAt: new Date().toISOString(),
      ...(type === 'field_focus' || type === 'field_error' ? { fieldId } : {})
    };
    d.events.push(ev);
    return undefined;
  }) as Promise<void>;
}

/* ---------- Отчёт для менеджера ---------- */

interface Session {
  device: Device;
  firstAt: number;
  started: boolean;
  submitted: boolean;
  lastFocus: string | null;
  focused: Set<string>;
  errored: Set<string>;
}

export interface FunnelStats {
  views: number;
  started: number;
  submitted: number;
  startRate: number | null;   // начали / просмотры
  submitRate: number | null;  // отправили / начали
  overallRate: number | null; // отправили / просмотры
}

const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

function funnel(sessions: Session[]): FunnelStats {
  const views = sessions.length;
  const started = sessions.filter((s) => s.started).length;
  const submitted = sessions.filter((s) => s.submitted).length;
  return {
    views, started, submitted,
    startRate: ratio(started, views),
    submitRate: ratio(submitted, started),
    overallRate: ratio(submitted, views)
  };
}

/**
 * Сессия = одно открытие формы. В воронку попадает по времени своего первого события.
 * «Начал» — было любое взаимодействие с полем; «слабое место» — последнее поле у тех, кто начал и не отправил.
 */
export function getAnalytics(formId: string, range: { from: number | null; to: number | null }) {
  const d = db.read();
  const form = d.forms.find((f) => f.id === formId);
  if (!form) throw new HttpError(404, 'Форма не найдена');

  const map = new Map<string, Session>();
  for (const e of d.events) {
    if (e.formId !== formId) continue;
    let s = map.get(e.sessionId);
    if (!s) {
      s = { device: e.device, firstAt: Date.parse(e.createdAt), started: false, submitted: false, lastFocus: null, focused: new Set(), errored: new Set() };
      map.set(e.sessionId, s);
    }
    if (e.type === 'start') s.started = true;
    if (e.type === 'submit') { s.started = true; s.submitted = true; }
    if (e.type === 'field_focus' && e.fieldId) { s.started = true; s.lastFocus = e.fieldId; s.focused.add(e.fieldId); }
    if (e.type === 'field_error' && e.fieldId) s.errored.add(e.fieldId);
  }

  const sessions = [...map.values()].filter(
    (s) => (range.from === null || s.firstAt >= range.from) && (range.to === null || s.firstAt <= range.to)
  );
  const abandoned = sessions.filter((s) => s.started && !s.submitted);
  const withoutField = abandoned.filter((s) => !s.lastFocus).length;

  const weakSpots = buildColumns(d, formId).map((c) => {
    const reached = sessions.filter((s) => s.focused.has(c.id)).length;
    const abandonedHere = abandoned.filter((s) => s.lastFocus === c.id).length;
    return {
      fieldId: c.id, label: c.label, type: c.type, inCurrent: c.inCurrent,
      reached,
      abandonedHere,
      abandonedShare: ratio(abandonedHere, abandoned.length),
      dropOffRate: ratio(abandonedHere, reached),
      errorSessions: sessions.filter((s) => s.errored.has(c.id)).length
    };
  });

  return {
    form: { id: form.id, title: form.draft.title },
    hasData: sessions.length > 0,
    funnel: funnel(sessions),
    devices: {
      mobile: funnel(sessions.filter((s) => s.device === 'mobile')),
      desktop: funnel(sessions.filter((s) => s.device === 'desktop'))
    },
    abandoned: { total: abandoned.length, withoutField },
    weakSpots
  };
}
