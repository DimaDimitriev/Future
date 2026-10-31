import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { FormField } from '../../../shared/types';
import { validateAnswers } from '../../../shared/validation';
import { inputClass, button } from '../components/lib/ui';

type Values = Record<string, unknown>;

interface Props {
  title: string;
  description?: string;
  fields: FormField[];
  /** Если не передан — режим предпросмотра: форма проверяется, но не отправляется. */
  onSubmit?: (values: Values) => void | Promise<void>;
  /** Ошибки, пришедшие с сервера. */
  serverErrors?: Record<string, string>;
  /** Общая ошибка отправки (сеть, сервер) — показывается над кнопкой. */
  formError?: string;
  submitLabel?: string;
  /** События для аналитики (только на публичной странице). */
  onTrack?: (e: { type: 'start' | 'field_focus' | 'field_error'; fieldId: string }) => void;
}

const Required = () => <span className="ml-0.5 text-rose-600" aria-hidden="true">*</span>;

/** Общая отрисовка формы: предпросмотр в админке и публичная страница используют один компонент. */
export function FormRenderer({ title, description, fields, onSubmit, serverErrors, formError, submitLabel = 'Отправить', onTrack }: Props) {
  const [values, setValues] = useState<Values>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [previewOk, setPreviewOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [edited, setEdited] = useState<Record<string, boolean>>({});
  const startedRef = useRef(false);
  const lastFocusRef = useRef<string | null>(null);
  const erroredRef = useRef<Set<string>>(new Set());

  const focusField = (id: string) => {
    if (!onTrack) return;
    if (!startedRef.current) {
      startedRef.current = true;
      onTrack({ type: 'start', fieldId: id });
    }
    if (lastFocusRef.current !== id) {
      lastFocusRef.current = id;
      onTrack({ type: 'field_focus', fieldId: id });
    }
  };
  const reportError = (id: string) => {
    if (!onTrack || erroredRef.current.has(id)) return;
    erroredRef.current.add(id);
    onTrack({ type: 'field_error', fieldId: id });
  };

  const errors = useMemo(() => validateAnswers(fields, values), [fields, values]);
  // Ошибка с сервера скрывается, как только человек начал править это поле.
  const errorOf = (id: string): string | undefined =>
    (touched[id] || attempted ? errors[id] : undefined) ?? (edited[id] ? undefined : serverErrors?.[id]);

  useEffect(() => {
    setEdited({});
    if (!serverErrors) return;
    const first = fields.find((f) => serverErrors[f.id]);
    if (first) document.getElementById(`field-${first.id}`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverErrors]);

  const set = (id: string, v: unknown) => {
    setValues((prev) => ({ ...prev, [id]: v }));
    setEdited((e) => ({ ...e, [id]: true }));
    setPreviewOk(false);
  };
  const touch = (id: string) => setTouched((t) => ({ ...t, [id]: true }));
  // Уход с поля: если в нём ошибка — это «затруднение» для аналитики.
  const blur = (id: string) => {
    touch(id);
    if (errors[id]) reportError(id);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    for (const f of fields) if (errors[f.id]) reportError(f.id);
    const first = fields.find((f) => errors[f.id]);
    if (first) {
      document.getElementById(`field-${first.id}`)?.focus();
      return;
    }
    if (!onSubmit) {
      setPreviewOk(true);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(values);
    } finally {
      setBusy(false);
    }
  }

  function control(f: FormField, err: string | undefined): ReactNode {
    const id = `field-${f.id}`;
    const common = {
      id,
      'aria-invalid': err ? true : undefined,
      'aria-describedby': err ? `${id}-err` : undefined
    } as const;
    const str = (typeof values[f.id] === 'string' ? values[f.id] : '') as string;

    switch (f.type) {
      case 'textarea':
        return (
          <textarea {...common} rows={4} className={inputClass(!!err)} placeholder={f.placeholder}
            value={str} onChange={(e) => set(f.id, e.target.value)} onBlur={() => blur(f.id)} />
        );
      case 'select':
        return (
          <select {...common} className={inputClass(!!err)} value={str}
            onChange={(e) => set(f.id, e.target.value)} onBlur={() => blur(f.id)}>
            <option value="">{f.placeholder || 'Выберите…'}</option>
            {(f.options ?? []).map((o, i) => <option key={i} value={o}>{o}</option>)}
          </select>
        );
      case 'date':
        return (
          <input {...common} type="date" className={inputClass(!!err)} value={str}
            onChange={(e) => set(f.id, e.target.value)} onBlur={() => blur(f.id)} />
        );
      default: {
        const type = f.type === 'phone' ? 'tel' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text';
        return (
          <input {...common} type={type} inputMode={f.type === 'number' ? 'decimal' : undefined}
            className={inputClass(!!err)} placeholder={f.placeholder} value={str}
            onChange={(e) => set(f.id, e.target.value)} onBlur={() => blur(f.id)} />
        );
      }
    }
  }

  function renderField(f: FormField) {
    const err = errorOf(f.id);
    const id = `field-${f.id}`;
    const hint = f.hint ? <p className="mt-0.5 text-sm text-slate-500">{f.hint}</p> : null;
    const error = err ? <p id={`${id}-err`} role="alert" className="mt-1 text-sm text-rose-700">{err}</p> : null;

    if (f.type === 'checkbox') {
      return (
        <div key={f.id} onFocus={() => focusField(f.id)}>
          <label className="flex items-start gap-3 py-0.5 text-base sm:text-sm">
            <input id={id} type="checkbox" className="mt-0.5 h-5 w-5 rounded border-slate-300 accent-teal-700"
              checked={values[f.id] === true} aria-invalid={err ? true : undefined}
              onChange={(e) => { set(f.id, e.target.checked); touch(f.id); }} />
            <span>{f.label}{f.required && <Required />}</span>
          </label>
          {hint}{error}
        </div>
      );
    }

    if (f.type === 'radio' || f.type === 'multiselect') {
      const selected = Array.isArray(values[f.id]) ? (values[f.id] as string[]) : [];
      return (
        <fieldset key={f.id} aria-describedby={err ? `${id}-err` : undefined} onFocus={() => focusField(f.id)}>
          <legend className="text-sm font-medium text-slate-800">{f.label}{f.required && <Required />}</legend>
          {hint}
          <div className="mt-2 space-y-2">
            {(f.options ?? []).map((o, i) => (
              <label key={i} className="flex items-start gap-3 py-0.5 text-base sm:text-sm">
                {f.type === 'radio' ? (
                  <input id={i === 0 ? id : undefined} type="radio" name={id} value={o}
                    className="mt-0.5 h-5 w-5 accent-teal-700" checked={values[f.id] === o}
                    onChange={() => { set(f.id, o); touch(f.id); }} />
                ) : (
                  <input id={i === 0 ? id : undefined} type="checkbox"
                    className="mt-0.5 h-5 w-5 rounded border-slate-300 accent-teal-700" checked={selected.includes(o)}
                    onChange={(e) => {
                      set(f.id, e.target.checked ? [...selected, o] : selected.filter((x) => x !== o));
                      touch(f.id);
                    }} />
                )}
                <span>{o}</span>
              </label>
            ))}
          </div>
          {error}
        </fieldset>
      );
    }

    return (
      <div key={f.id} onFocus={() => focusField(f.id)}>
        <label htmlFor={id} className="block text-sm font-medium text-slate-800">
          {f.label}{f.required && <Required />}
        </label>
        {hint}
        <div className="mt-1.5">{control(f, err)}</div>
        {error}
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <header>
        <h1 className="text-xl font-semibold leading-snug">{title || 'Без названия'}</h1>
        {description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{description}</p>}
      </header>
      {fields.length === 0 && <p className="text-sm text-slate-500">В форме пока нет полей.</p>}
      {fields.map(renderField)}
      {fields.length > 0 && (
        <div>
          {formError && (
            <p role="alert" className="mb-3 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-900">
              {formError}
            </p>
          )}
          <button type="submit" disabled={busy} className={button('primary', 'w-full !py-2.5 sm:w-auto')}>
            {busy ? 'Отправка…' : submitLabel}
          </button>
          {previewOk && (
            <p role="status" className="mt-3 rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-900">
              Предпросмотр: поля заполнены верно. Отправка в этом режиме отключена.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
