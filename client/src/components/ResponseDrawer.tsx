import { useEffect } from 'react';
import type { ResponseColumn, ResponseItem } from '../components/lib/api';
import { formatAnswer } from '../../../shared/answers';
import { formatDate } from '../components/lib/format';
import { button } from '../components/lib/ui';
import { deviceLabel } from './ResponsesTable';
import { Icon } from './Icon';

interface Props {
  item: ResponseItem;
  columns: ResponseColumn[];
  position: number; // порядковый номер на странице (с 1)
  count: number;    // всего на странице
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

/** Карточка отклика: все ответы целиком, с названиями полей из версии формы, в которой их оставили. */
export function ResponseDrawer({ item, columns, position, count, onClose, onPrev, onNext }: Props) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [onClose]);

  const shown = columns.filter((c) => item.fieldIds.includes(c.id));

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label="Карточка отклика"
        className="flex h-full w-full flex-col border-l border-slate-200 bg-white shadow-xl sm:max-w-md">
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-semibold">Отклик от {formatDate(item.createdAt)}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {deviceLabel(item.device)}, версия формы {item.versionNumber}
            </p>
          </div>
          <button className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Закрыть" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <dl className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {shown.length === 0 && <p className="text-sm text-slate-500">В этой версии формы не было полей.</p>}
          {shown.map((c) => {
            const text = formatAnswer(c.type, item.answers[c.id]);
            return (
              <div key={c.id}>
                <dt className="text-sm text-slate-500">{c.label || 'Без названия'}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm">
                  {text || <span className="text-slate-400">Не заполнено</span>}
                </dd>
              </div>
            );
          })}
        </dl>

        <footer className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
          <button className={button('secondary', '!py-1.5')} disabled={position <= 1} onClick={onPrev}>
            <Icon name="back" /> Предыдущий
          </button>
          <span className="text-sm text-slate-500">{position} из {count}</span>
          <button className={button('secondary', '!py-1.5')} disabled={position >= count} onClick={onNext}>
            Следующий <Icon name="back" className="h-4 w-4 rotate-180" />
          </button>
        </footer>
      </aside>
    </div>
  );
}
