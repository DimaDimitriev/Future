import type { FieldType } from './types.js';

/** Человекочитаемое значение ответа: для таблицы откликов, карточки и CSV. */
export function formatAnswer(type: FieldType, value: unknown): string {
  if (value === undefined || value === null) return '';
  switch (type) {
    case 'checkbox':
      return value === true ? 'Да' : 'Нет';
    case 'multiselect':
      return Array.isArray(value) ? value.join(', ') : String(value);
    case 'date': {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
      return m ? `${m[3]}.${m[2]}.${m[1]}` : String(value);
    }
    default:
      return String(value);
  }
}
