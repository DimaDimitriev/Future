import type { DragEvent, ReactNode } from 'react';
import type { FormField } from '../../../shared/types';
import { metaOf } from '../components/lib/fieldTypes';
import { button, inputClass } from '../components/lib/ui';
import { Icon } from './Icon';

interface Props {
  field: FormField;
  index: number;
  total: number;
  selected: boolean;
  hasError: boolean;
  dropTarget: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<FormField>) => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: () => void;
  onDrop: () => void;
}

const iconBtn =
  'inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent';

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function ConstraintInput({
  label, field, k, onChange, min
}: {
  label: string; field: FormField; k: 'minLength' | 'maxLength' | 'min' | 'max';
  onChange: (patch: Partial<FormField>) => void; min?: number;
}) {
  const value = field.constraints?.[k];
  return (
    <Labeled label={label}>
      <input
        type="number"
        min={min}
        className={inputClass()}
        value={value ?? ''}
        onChange={(e) => {
          const next = { ...(field.constraints ?? {}) };
          if (e.target.value === '') delete next[k];
          else next[k] = Number(e.target.value);
          onChange({ constraints: Object.keys(next).length ? next : undefined });
        }}
      />
    </Labeled>
  );
}

function OptionsEditor({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const options = field.options ?? [];
  const set = (next: string[]) => onChange({ options: next });
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">Варианты ответа</span>
      <ul className="space-y-2">
        {options.map((o, i) => (
          <li key={i} className="flex items-center gap-2">
            <input
              className={inputClass()}
              value={o}
              aria-label={`Вариант ${i + 1}`}
              onChange={(e) => set(options.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button
              type="button"
              className={iconBtn}
              aria-label={`Удалить вариант ${i + 1}`}
              disabled={options.length <= 1}
              onClick={() => set(options.filter((_, j) => j !== i))}
            >
              <Icon name="x" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={button('quiet', 'mt-2 !px-2 !py-1.5')}
        onClick={() => set([...options, `Вариант ${options.length + 1}`])}
      >
        <Icon name="plus" /> Добавить вариант
      </button>
    </div>
  );
}

function FieldSettings({ field, onChange }: { field: FormField; onChange: (patch: Partial<FormField>) => void }) {
  const meta = metaOf(field.type);
  return (
    <div className="space-y-4 border-t border-slate-200 px-4 py-4">
      <Labeled label={field.type === 'checkbox' ? 'Текст рядом с флажком' : 'Название поля'}>
        <input className={inputClass()} value={field.label} onChange={(e) => onChange({ label: e.target.value })} />
      </Labeled>
      {field.type !== 'checkbox' && (
        <Labeled label="Подсказка под названием">
          <input className={inputClass()} value={field.hint ?? ''} onChange={(e) => onChange({ hint: e.target.value })} />
        </Labeled>
      )}
      {meta.placeholder && (
        <Labeled label={field.type === 'select' ? 'Текст до выбора' : 'Placeholder'}>
          <input
            className={inputClass()}
            value={field.placeholder ?? ''}
            onChange={(e) => onChange({ placeholder: e.target.value })}
          />
        </Labeled>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-slate-300 accent-teal-700"
          checked={field.required}
          onChange={(e) => onChange({ required: e.target.checked })}
        />
        {field.type === 'checkbox' ? 'Нужно отметить, чтобы отправить форму' : 'Обязательное поле'}
      </label>
      {meta.options && <OptionsEditor field={field} onChange={onChange} />}
      {meta.constraint === 'length' && (
        <div className="grid grid-cols-2 gap-3">
          <ConstraintInput label="Минимум символов" field={field} k="minLength" min={0} onChange={onChange} />
          <ConstraintInput label="Максимум символов" field={field} k="maxLength" min={0} onChange={onChange} />
        </div>
      )}
      {meta.constraint === 'range' && (
        <div className="grid grid-cols-2 gap-3">
          <ConstraintInput label="Не меньше" field={field} k="min" onChange={onChange} />
          <ConstraintInput label="Не больше" field={field} k="max" onChange={onChange} />
        </div>
      )}
    </div>
  );
}

export function FieldCard(p: Props) {
  const { field } = p;
  const meta = metaOf(field.type);
  const border = p.hasError ? 'border-rose-400' : p.selected ? 'border-teal-600' : 'border-slate-200';

  const onHandleDragStart = (e: DragEvent<HTMLButtonElement>) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', field.id);
    const card = e.currentTarget.closest('[data-card]');
    if (card) e.dataTransfer.setDragImage(card, 16, 16);
    p.onDragStart();
  };

  return (
    <div
      id={`card-${field.id}`}
      data-card
      className={`rounded-md border bg-white ${border} ${p.dropTarget ? 'ring-2 ring-teal-600/40' : ''}`}
      onDragOver={(e) => { e.preventDefault(); p.onDragOver(); }}
      onDrop={(e) => { e.preventDefault(); p.onDrop(); }}
    >
      <div className="flex items-center gap-1 px-2 py-2">
        <button
          type="button"
          draggable
          aria-label="Перетащить поле"
          title="Перетащить"
          className={`${iconBtn} cursor-grab active:cursor-grabbing`}
          onDragStart={onHandleDragStart}
          onDragEnd={p.onDragEnd}
        >
          <Icon name="grip" />
        </button>
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-1 py-1 text-left"
          aria-expanded={p.selected}
          onClick={p.onSelect}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
            {meta.glyph}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">
              {field.label.trim() || 'Без названия'}
              {field.required && <span className="ml-0.5 text-rose-600">*</span>}
            </span>
            <span className="block truncate text-xs text-slate-500">{meta.label}</span>
          </span>
        </button>
        <button type="button" className={iconBtn} aria-label="Поднять выше" disabled={p.index === 0}
          onClick={() => p.onMove(p.index - 1)}><Icon name="up" /></button>
        <button type="button" className={iconBtn} aria-label="Опустить ниже" disabled={p.index === p.total - 1}
          onClick={() => p.onMove(p.index + 1)}><Icon name="down" /></button>
        <button type="button" className={iconBtn} aria-label="Дублировать поле" onClick={p.onDuplicate}>
          <Icon name="copy" />
        </button>
        <button type="button" className={`${iconBtn} hover:!text-rose-700`} aria-label="Удалить поле" onClick={p.onDelete}>
          <Icon name="trash" />
        </button>
      </div>
      {p.selected && <FieldSettings field={field} onChange={p.onChange} />}
    </div>
  );
}
