import type { ResponseColumn, ResponseItem } from '../components/lib/api';
import { formatAnswer } from '../../../shared/answers';
import { formatDate } from '../components/lib/format';

export const deviceLabel = (d: 'mobile' | 'desktop') => (d === 'mobile' ? 'Телефон' : 'Компьютер');

export function ResponsesTable({
  columns, items, onOpen
}: { columns: ResponseColumn[]; items: ResponseItem[]; onOpen: (item: ResponseItem) => void }) {
  const th = 'whitespace-nowrap px-3 py-2.5 font-medium';
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
      <table className="w-full min-w-max text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
          <tr>
            <th className={th}>Дата отправки</th>
            <th className={th}>Устройство</th>
            {columns.map((c) => (
              <th key={c.id} className={th}>
                {c.label || 'Без названия'}
                {!c.inCurrent && <span className="ml-1 font-normal text-slate-400">(удалено)</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((it) => (
            <tr key={it.id} className="cursor-pointer hover:bg-slate-50" onClick={() => onOpen(it)}>
              <td className="whitespace-nowrap px-3 py-2.5">
                <button className="font-medium text-teal-800 hover:underline" onClick={() => onOpen(it)}>
                  {formatDate(it.createdAt)}
                </button>
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">{deviceLabel(it.device)}</td>
              {columns.map((c) => {
                const text = it.fieldIds.includes(c.id) ? formatAnswer(c.type, it.answers[c.id]) : '';
                return (
                  <td key={c.id} className="max-w-[16rem] truncate px-3 py-2.5" title={text || undefined}>
                    {text || <span className="text-slate-300">—</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
