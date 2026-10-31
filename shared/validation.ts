// Общая валидация: используется и сервером, и клиентом (публичная форма, конструктор).
import type { FieldType, FormField, FieldConstraints } from './types.js';

export const FIELD_TYPES: FieldType[] = [
  'text', 'textarea', 'phone', 'checkbox', 'date', 'email', 'url', 'number', 'select', 'radio', 'multiselect'
];
export const CHOICE_TYPES: FieldType[] = ['select', 'radio', 'multiselect'];
const LENGTH_TYPES: FieldType[] = ['text', 'textarea', 'phone', 'email', 'url'];

export interface DraftContent {
  title: string;
  description: string;
  fields: FormField[];
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/* ---------- Валидация структуры формы (админ) ---------- */

/** strict=false — сохранение черновика (допускает недописанные поля); strict=true — публикация. */
export function validateDraft(input: unknown, strict: boolean): string[] {
  const errors: string[] = [];
  if (!isRec(input)) return ['Некорректные данные формы'];
  const { title, description, fields } = input;

  if (typeof title !== 'string' || !title.trim()) errors.push('Название обязательно');
  else if (title.length > 200) errors.push('Название длиннее 200 символов');

  if (typeof description !== 'string') errors.push('Описание должно быть строкой');
  else if (description.length > 2000) errors.push('Описание длиннее 2000 символов');

  if (!Array.isArray(fields)) {
    errors.push('Поля должны быть массивом');
    return errors;
  }
  if (fields.length > 100) errors.push('Не больше 100 полей');
  if (strict && fields.length === 0) errors.push('Добавьте хотя бы одно поле');

  const ids = new Set<string>();
  fields.forEach((f, i) => {
    const where = `Поле №${i + 1}`;
    if (!isRec(f)) { errors.push(`${where}: некорректные данные`); return; }

    if (typeof f.id !== 'string' || !f.id) errors.push(`${where}: нет id`);
    else if (ids.has(f.id)) errors.push(`${where}: повторяющийся id`);
    else ids.add(f.id);

    if (!FIELD_TYPES.includes(f.type as FieldType)) { errors.push(`${where}: неизвестный тип`); return; }
    const type = f.type as FieldType;

    if (typeof f.label !== 'string') errors.push(`${where}: название должно быть строкой`);
    else if (f.label.length > 300) errors.push(`${where}: название длиннее 300 символов`);
    else if (strict && !f.label.trim()) errors.push(`${where}: укажите название`);

    if (typeof f.required !== 'boolean') errors.push(`${where}: «обязательное» должно быть true/false`);

    for (const k of ['placeholder', 'hint'] as const) {
      const v = f[k];
      if (v !== undefined && (typeof v !== 'string' || v.length > 300)) errors.push(`${where}: некорректное поле ${k}`);
    }

    if (f.options !== undefined) {
      if (!Array.isArray(f.options) || f.options.some((o) => typeof o !== 'string')) {
        errors.push(`${where}: варианты ответа должны быть массивом строк`);
      } else if (f.options.length > 100) errors.push(`${where}: не больше 100 вариантов`);
    }
    if (strict && CHOICE_TYPES.includes(type)) {
      const opts = (Array.isArray(f.options) ? f.options : []).map((o) => String(o).trim());
      if (opts.length === 0 || opts.some((o) => !o)) errors.push(`${where}: добавьте непустые варианты ответа`);
      else if (new Set(opts).size !== opts.length) errors.push(`${where}: варианты ответа повторяются`);
    }

    if (f.constraints !== undefined) {
      if (!isRec(f.constraints)) errors.push(`${where}: некорректные ограничения`);
      else {
        const c = f.constraints;
        for (const k of ['minLength', 'maxLength', 'min', 'max']) {
          if (c[k] !== undefined && !isNum(c[k])) errors.push(`${where}: ограничение ${k} должно быть числом`);
        }
        if (isNum(c.minLength) && c.minLength < 0) errors.push(`${where}: минимальная длина не может быть отрицательной`);
        if (isNum(c.minLength) && isNum(c.maxLength) && c.minLength > c.maxLength)
          errors.push(`${where}: минимальная длина больше максимальной`);
        if (isNum(c.min) && isNum(c.max) && c.min > c.max) errors.push(`${where}: min больше max`);
      }
    }
  });
  return errors;
}

/** Приводит уже провалидированный ввод к каноническому виду (стабильный порядок ключей, без лишнего). */
export function normalizeDraft(input: unknown): DraftContent {
  const r: Rec = isRec(input) ? input : {};
  const fields = (Array.isArray(r.fields) ? r.fields : []).filter(isRec).map(normalizeField);
  return {
    title: String(r.title ?? '').trim(),
    description: String(r.description ?? '').trim(),
    fields
  };
}

function normalizeField(f: Rec): FormField {
  const type = f.type as FieldType;
  const out: FormField = {
    id: String(f.id),
    type,
    label: String(f.label ?? '').trim(),
    required: f.required === true
  };
  const placeholder = typeof f.placeholder === 'string' ? f.placeholder.trim() : '';
  if (placeholder) out.placeholder = placeholder;
  const hint = typeof f.hint === 'string' ? f.hint.trim() : '';
  if (hint) out.hint = hint;

  if (CHOICE_TYPES.includes(type)) {
    out.options = (Array.isArray(f.options) ? f.options : []).map((o) => String(o).trim());
  }

  if (isRec(f.constraints)) {
    const c = f.constraints;
    const keys: (keyof FieldConstraints)[] =
      type === 'number' ? ['min', 'max'] : LENGTH_TYPES.includes(type) ? ['minLength', 'maxLength'] : [];
    const res: FieldConstraints = {};
    for (const k of keys) if (isNum(c[k])) res[k] = c[k] as number;
    if (Object.keys(res).length) out.constraints = res;
  }
  return out;
}

/* ---------- Валидация ответов (публичная форма: клиент и сервер) ---------- */

export function validateAnswers(fields: FormField[], answers: unknown): Record<string, string> {
  const errors: Record<string, string> = {};
  const a: Rec = isRec(answers) ? answers : {};
  for (const f of fields) {
    const err = validateOne(f, a[f.id]);
    if (err) errors[f.id] = err;
  }
  return errors;
}

export function validateOne(f: FormField, v: unknown): string | null {
  if (f.type === 'checkbox') {
    if (v !== undefined && v !== null && typeof v !== 'boolean') return 'Некорректное значение';
    return f.required && v !== true ? 'Необходимо отметить' : null;
  }

  const empty =
    v === undefined || v === null ||
    (typeof v === 'string' && v.trim() === '') ||
    (Array.isArray(v) && v.length === 0);
  if (empty) return f.required ? 'Обязательное поле' : null;

  const c = f.constraints ?? {};
  switch (f.type) {
    case 'text': case 'textarea': case 'phone': case 'email': case 'url': {
      if (typeof v !== 'string') return 'Некорректное значение';
      const s = v.trim();
      if (s.length > 10000) return 'Слишком длинное значение';
      if (f.type === 'phone') {
        const digits = s.replace(/\D/g, '').length;
        if (!/^\+?[\d\s\-().]+$/.test(s) || digits < 7 || digits > 15) return 'Введите корректный номер телефона';
      }
      if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return 'Введите корректный email';
      if (f.type === 'url') {
        try {
          const u = new URL(s);
          if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'Ссылка должна начинаться с http:// или https://';
        } catch {
          return 'Введите корректную ссылку';
        }
      }
      if (c.minLength !== undefined && s.length < c.minLength) return `Минимум символов: ${c.minLength}`;
      if (c.maxLength !== undefined && s.length > c.maxLength) return `Максимум символов: ${c.maxLength}`;
      return null;
    }
    case 'number': {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim().replace(',', '.')) : NaN;
      if (!Number.isFinite(n)) return 'Введите число';
      if (c.min !== undefined && n < c.min) return `Не меньше ${c.min}`;
      if (c.max !== undefined && n > c.max) return `Не больше ${c.max}`;
      return null;
    }
    case 'date': {
      if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Введите корректную дату';
      const [y, m, d] = v.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      const ok = dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
      return ok ? null : 'Введите корректную дату';
    }
    case 'select': case 'radio':
      return typeof v === 'string' && (f.options ?? []).includes(v) ? null : 'Выберите вариант из списка';
    case 'multiselect': {
      const opts = f.options ?? [];
      const ok = Array.isArray(v) && v.every((x) => typeof x === 'string' && opts.includes(x)) && new Set(v).size === v.length;
      return ok ? null : 'Выберите варианты из списка';
    }
    default:
      return null;
  }
}

/** Приводит уже провалидированные ответы к каноническому виду для хранения. Лишние ключи отбрасываются. */
export function normalizeAnswers(fields: FormField[], answers: unknown): Record<string, unknown> {
  const a: Rec = isRec(answers) ? answers : {};
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = a[f.id];
    if (f.type === 'checkbox') { out[f.id] = v === true; continue; }
    const empty =
      v === undefined || v === null ||
      (typeof v === 'string' && v.trim() === '') ||
      (Array.isArray(v) && v.length === 0);
    if (empty) continue;
    if (f.type === 'number') out[f.id] = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'));
    else if (f.type === 'multiselect') out[f.id] = v;
    else out[f.id] = String(v).trim();
  }
  return out;
}
