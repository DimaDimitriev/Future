import { useEffect, useRef, useState } from 'react';
import { api, responsesExportUrl, type ResponsesPage } from '../components/lib/api';
import { dayEndIso, dayStartIso } from '../components/lib/responsesQuery';
import { button, inputClass } from '../components/lib/ui';
import { Link } from '../components/lib/router';
import { Icon } from '../components/Icon';
import { ResponsesTable } from '../components/ResponsesTable';
import { ResponseDrawer } from '../components/ResponseDrawer';

const PAGE_SIZE = 25;

export default function Responses({ id }: { id: string }) {
  const [data, setData] = useState<ResponsesPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');          // поиск с задержкой
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [page, setPage] = useState(1);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const seq = useRef(0);

  // Поиск применяем через 300 мс после последнего нажатия.
  useEffect(() => {
    const t = window.setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const from = dayStartIso(fromDay);
  const to = dayEndIso(toDay);

  useEffect(() => {
    const n = ++seq.current;
    setLoading(true);
    api.listResponses(id, { q, from, to, page, pageSize: PAGE_SIZE })
      .then((d) => {
        if (n !== seq.current) return; // устаревший ответ
        setError(null);
        setData(d);
        // Страница опустела (например, после смены фильтра) — возвращаемся на последнюю.
        if (d.items.length === 0 && d.total > 0 && page > 1) setPage(Math.ceil(d.total / PAGE_SIZE));
      })
      .catch((e: Error) => { if (n === seq.current) setError(e.message); })
      .finally(() => { if (n === seq.current) setLoading(false); });
  }, [id, q, from, to, page, reloadKey]);

  const filtersActive = !!(q || fromDay || toDay);
  const resetFilters = () => { setSearch(''); setQ(''); setFromDay(''); setToDay(''); setPage(1); };

  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const opened = openIndex !== null ? items[openIndex] : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to={`/admin/forms/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
        <Icon name="back" /> К форме
      </Link>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">Отклики</h1>
          {data && <p className="mt-0.5 truncate text-sm text-slate-500">{data.form.title}</p>}
        </div>
        {data && data.total > 0 && (
          <a className={button('secondary')} href={responsesExportUrl(id, { q, from, to })}>
            Скачать CSV{filtersActive ? ' (с фильтрами)' : ''}
          </a>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          Не удалось загрузить отклики: {error}{' '}
          <button className="font-medium underline" onClick={() => setReloadKey((k) => k + 1)}>Повторить</button>
        </div>
      )}

      {data && data.overallTotal > 0 && (
        <div className="mt-6 flex flex-wrap items-end gap-3">
          <label className="block min-w-[12rem] flex-1 sm:max-w-xs">
            <span className="mb-1 block text-sm font-medium text-slate-700">Поиск по ответам</span>
            <input type="search" className={inputClass()} value={search} placeholder="Имя, email, телефон…"
              onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">С даты</span>
            <input type="date" className={inputClass()} value={fromDay} max={toDay || undefined}
              onChange={(e) => { setFromDay(e.target.value); setPage(1); }} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">По дату</span>
            <input type="date" className={inputClass()} value={toDay} min={fromDay || undefined}
              onChange={(e) => { setToDay(e.target.value); setPage(1); }} />
          </label>
          {filtersActive && <button className={button('quiet')} onClick={resetFilters}>Сбросить</button>}
        </div>
      )}

      <div className="mt-5">
        {!data && !error && <p className="text-sm text-slate-500">Загрузка…</p>}

        {data && data.overallTotal === 0 && (
          <div className="rounded-md border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="font-medium">Откликов пока нет</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
              Они появятся здесь, как только студенты начнут заполнять опубликованную форму.
            </p>
          </div>
        )}

        {data && data.overallTotal > 0 && data.total === 0 && (
          <div className="rounded-md border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="font-medium">Ничего не найдено</p>
            <p className="mt-1 text-sm text-slate-600">Измените запрос или период.</p>
            <button className={button('secondary', 'mt-4')} onClick={resetFilters}>Сбросить фильтры</button>
          </div>
        )}

        {data && data.total > 0 && (
          <div className={loading ? 'opacity-60 transition-opacity' : ''}>
            <p className="mb-2 text-sm text-slate-600" aria-live="polite">
              {filtersActive ? `Найдено: ${data.total} из ${data.overallTotal}` : `Всего откликов: ${data.total}`}
            </p>
            <ResponsesTable columns={data.columns} items={items} onOpen={(it) => setOpenIndex(items.indexOf(it))} />
            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between">
                <button className={button('secondary')} disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</button>
                <span className="text-sm text-slate-600">Страница {page} из {totalPages}</span>
                <button className={button('secondary')} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Вперёд</button>
              </div>
            )}
          </div>
        )}
      </div>

      {data && opened && openIndex !== null && (
        <ResponseDrawer
          item={opened}
          columns={data.columns}
          position={openIndex + 1}
          count={items.length}
          onClose={() => setOpenIndex(null)}
          onPrev={() => setOpenIndex(Math.max(0, openIndex - 1))}
          onNext={() => setOpenIndex(Math.min(items.length - 1, openIndex + 1))}
        />
      )}
    </div>
  );
}
