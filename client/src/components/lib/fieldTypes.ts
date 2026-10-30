import type { FieldType, FormField } from '../../../../shared/types';
import { newId } from './format';

export interface FieldTypeMeta {
  type: FieldType;
  label: string;
  glyph: string;
  placeholder: boolean;
  options: boolean;
  constraint: 'length' | 'range' | null;
}

export const FIELD_TYPE_META: FieldTypeMeta[] = [
  { type: 'text', label: 'Короткий текст', glyph: 'Aa', placeholder: true, options: false, constraint: 'length' },
  { type: 'textarea', label: 'Длинный текст', glyph: '¶', placeholder: true, options: false, constraint: 'length' },
  { type: 'phone', label: 'Телефон', glyph: '☎', placeholder: true, options: false, constraint: null },
  { type: 'email', label: 'Email', glyph: '@', placeholder: true, options: false, constraint: 'length' },
  { type: 'url', label: 'Ссылка', glyph: '↗', placeholder: true, options: false, constraint: 'length' },
  { type: 'number', label: 'Число', glyph: '#', placeholder: true, options: false, constraint: 'range' },
  { type: 'date', label: 'Дата', glyph: '31', placeholder: false, options: false, constraint: null },
  { type: 'checkbox', label: 'Флажок', glyph: '✓', placeholder: false, options: false, constraint: null },
  { type: 'select', label: 'Выпадающий список', glyph: '▾', placeholder: true, options: true, constraint: null },
  { type: 'radio', label: 'Один из списка', glyph: '◉', placeholder: false, options: true, constraint: null },
  { type: 'multiselect', label: 'Несколько из списка', glyph: '☑', placeholder: false, options: true, constraint: null }
];

export const metaOf = (type: FieldType): FieldTypeMeta =>
  FIELD_TYPE_META.find((m) => m.type === type) ?? FIELD_TYPE_META[0];

export function createField(type: FieldType): FormField {
  const meta = metaOf(type);
  const field: FormField = { id: newId(), type, label: meta.label, required: false };
  if (meta.options) field.options = ['Вариант 1', 'Вариант 2'];
  return field;
}