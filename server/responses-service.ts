import { db } from './db.js';
import { HttpError } from './errors.js';
import { toCsv } from './csv.js';
import type { DbSchema, FieldType, FormResponse } from '../shared/types.js';
import { formatAnswer } from '../shared/answers.js';

export interface ResponseQuery {
  q: string;
  from: number | null; // мс, включительно
  to: number | null;   // мс, включительно
  page: number;
  pageSize: number;
}

export interface ResponseColumn {
  id: string;
  label: string;
  type: FieldType;
  inCurrent: boolean; // поле есть в последней версии формы
}

/** Разбор и проверка query-параметров: q, from, to (ISO), page, pageSize. */
export function parseResponseQuery(raw: Record<string, unknown>): ResponseQuery {
  const str = (k: string): string | undefined => {
    const v = raw[k];
    if (v === undefined || v === '') return undefined;
    if (typeof v !== 'string') throw new HttpError(400, `Некорректный параметр ${k}`);
    return v;
  };
  const date = (k: string): number | null => {
    const v = str(k);
    if (v === undefined) return null;
    const t = Date.parse(v);
    if (Number.isNaN(t)) throw new HttpError(400, `Некорректная дата в параметре ${k}`);
    return t;
  };
  const int = (k: string, def: number, min: number, max: number): number => {
    const v = str(k);
    if (v === undefined) return def;
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `Некорректный параметр ${k}`);
    return n;
  };
  return {
    q: (str('q') ?? '').trim().slice(0, 200),
    from: date('from'),
    to: date('to'),
    page: int('page', 1, 1, 1_000_000),
    pageSize: int('pageSize', 25, 1, 100)
  };
}

/**
 * Столбцы таблицы: объединение полей всех версий (по id поля). Порядок — как в последней версии,
 * затем поля, которых там уже нет (из старых версий). Название берётся из самой свежей версии, где поле есть.
 */
export function buildColumns(d: Readonly<DbSchema>, formId: string): ResponseColumn[] {
  const versions = d.versions.filter((v) => v.formId === formId).sort((a, b) => b.number - a.number);
  const latestIds = new Set((versions[0]?.fields ?? []).map((f) => f.id));
  const seen = new Map<string, ResponseColumn>();
  for (const v of versions) {
    for (const f of v.fields) {
      if (!seen.has(f.id)) seen.set(f.id, { id: f.id, label: f.label, type: f.type, inCurrent: latestIds.has(f.id) });
    }
  }
  const all = [...seen.values()];
  return [...all.filter((c) => c.inCurrent), ...all.filter((c) => !c.inCurrent)];
}

function select(d: Readonly<DbSchema>, formId: string, query: ResponseQuery) {
  const form = d.forms.find((f) => f.id === formId);
  if (!form) throw new HttpError(404, 'Форма не найдена');

  const columns = buildColumns(d, formId);
  const typeOf = new Map(columns.map((c) => [c.id, c.type] as const));
  const needle = query.q.toLowerCase();

  const all = d.responses.filter((r) => r.formId === formId);
  const rows = all
    .filter((r) => {
      const t = Date.parse(r.createdAt);
      if (query.from !== null && t < query.from) return false;
      if (query.to !== null && t > query.to) return false;
      if (!needle) return true;
      return Object.entries(r.answers).some(([id, v]) => {
        const type = typeOf.get(id);
        if (!type || type === 'checkbox') return false; // «Да/Нет» в поиске только мешают
        return formatAnswer(type, v).toLowerCase().includes(needle);
      });
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { form, columns, rows, overallTotal: all.length };
}

export function listResponses(formId: string, query: ResponseQuery) {
  const d = db.read();
  const { form, columns, rows, overallTotal } = select(d, formId, query);
  const versionById = new Map(d.versions.filter((v) => v.formId === formId).map((v) => [v.id, v] as const));
  const start = (query.page - 1) * query.pageSize;

  return {
    form: { id: form.id, title: form.draft.title, slug: form.slug },
    columns,
    items: rows.slice(start, start + query.pageSize).map((r: FormResponse) => {
      const v = versionById.get(r.versionId);
      return {
        id: r.id,
        createdAt: r.createdAt,
        device: r.device,
        versionNumber: v?.number ?? 0,
        fieldIds: (v?.fields ?? []).map((f) => f.id),
        answers: r.answers
      };
    }),
    total: rows.length,
    overallTotal,
    page: query.page,
    pageSize: query.pageSize
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
const formatDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** CSV с теми же фильтрами, что и в таблице; записи — от старых к новым. */
export function exportResponsesCsv(formId: string, query: ResponseQuery) {
  const d = db.read();
  const { form, columns, rows } = select(d, formId, query);
  const versionNumber = new Map(d.versions.filter((v) => v.formId === formId).map((v) => [v.id, v.number] as const));

  const header = ['Дата отправки', 'Устройство', 'Версия формы', ...columns.map((c) => c.label)];
  const body = [...rows].reverse().map((r) => [
    formatDateTime(r.createdAt),
    r.device === 'mobile' ? 'Телефон' : 'Компьютер',
    String(versionNumber.get(r.versionId) ?? ''),
    ...columns.map((c) => formatAnswer(c.type, r.answers[c.id]))
  ]);

  const day = new Date().toISOString().slice(0, 10);
  return { filename: `otkliki-${form.slug ?? form.id.slice(0, 8)}-${day}.csv`, csv: toCsv([header, ...body]) };
}
