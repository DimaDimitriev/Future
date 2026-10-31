import { useEffect, useState } from 'react';
import { api, type VersionInfo } from '../components/lib/api';
import { formatDate } from '../components/lib/format';
import { metaOf } from '../components/lib/fieldTypes';
import { button } from '../components/lib/ui';

interface Props {
  formId: string;
  /** Меняется после публикации/отката — список перезагружается. */
  refreshKey: string;
  disabled?: boolean;
  onRollback: (v: VersionInfo) => void;
}

export function VersionHistory({ formId, refreshKey, disabled, onRollback }: Props) {
  const [versions, setVersions] = useState<VersionInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.listVersions(formId)
      .then((r) => { if (!cancelled) { setVersions(r.versions); setError(null); } })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [formId, refreshKey]);

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4">
      <h2 className="font-semibold">История версий</h2>
      <p className="mt-1 text-sm text-slate-600">
        Каждая публикация создаёт новую версию. Отклики остаются привязанными к той версии, которую видел студент.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-rose-700">Не удалось загрузить версии: {error}</p>}
      {!versions && !error && <p className="mt-3 text-sm text-slate-500">Загрузка…</p>}
      {versions && versions.length === 0 && <p className="mt-3 text-sm text-slate-500">Форма ещё не публиковалась.</p>}
      {versions && versions.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-md border border-slate-200">
          {versions.map((v) => (
            <li key={v.id} className="px-3 py-3" data-version={v.number}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-medium">Версия {v.number}</span>
                {v.isCurrent && (
                  <span className="rounded bg-teal-50 px-1.5 py-0.5 text-xs font-medium text-teal-800">Текущая</span>
                )}
                <span className="text-sm text-slate-500">{formatDate(v.createdAt)}</span>
                <span className="ml-auto flex gap-1">
                  <button className={button('quiet', '!px-2 !py-1')} aria-expanded={open === v.id}
                    onClick={() => setOpen(open === v.id ? null : v.id)}>
                    {open === v.id ? 'Скрыть состав' : 'Состав'}
                  </button>
                  {!v.isCurrent && (
                    <button className={button('secondary', '!px-2.5 !py-1')} disabled={disabled}
                      onClick={() => onRollback(v)}>
                      Вернуться к версии
                    </button>
                  )}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                Полей: {v.fields.length}, откликов: {v.responsesCount}
                {v.restoredFromNumber !== null && <span>, восстановлена из версии {v.restoredFromNumber}</span>}
              </p>
              {open === v.id && (
                <ul className="mt-2 space-y-1 rounded-md bg-slate-50 p-3 text-sm">
                  <li className="font-medium">{v.title}</li>
                  {v.fields.length === 0 && <li className="text-slate-500">Полей нет</li>}
                  {v.fields.map((f) => (
                    <li key={f.id} className="flex gap-2 text-slate-700">
                      <span className="w-40 shrink-0 text-slate-500">{metaOf(f.type).label}</span>
                      <span className="min-w-0 break-words">
                        {f.label || 'Без названия'}{f.required ? ' *' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
