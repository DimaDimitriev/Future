import { useEffect, useRef, useState } from 'react';
import { api, type AnalyticsData, type FunnelStats } from '../components/lib/api';
import { pct } from '../components/lib/format';
import { dayEndIso, dayStartIso } from '../components/lib/responsesQuery';
import { button, inputClass } from '../components/lib/ui';
import { Link } from '../components/lib/router';
import { Icon } from '../components/Icon';

function Bar({ value, max, tone = 'bg-teal-600' }: { value: number; max: number; tone?: string }) {
  const w = max > 0 && value > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div className="h-2.5 w-full rounded-full bg-slate-100" aria-hidden="true">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${w}%` }} />
    </div>
  );
}

function Funnel({ f }: { f: FunnelStats }) {
  const steps = [
    { label: 'Открыли форму', n: f.views, note: 'все визиты' },
    { label: 'Начали заполнять', n: f.started, note: `${pct(f.startRate)} от открывших` },
    { label: 'Отправили', n: f.submitted, note: `${pct(f.submitRate)} от начавших` }
  ];
  return (
    <ol className="space-y-4">
      {steps.map((s) => (
        <li key={s.label}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="text-sm font-medium">{s.label}</span>
            <span className="text-sm text-slate-600">
              <span className="font-semibold text-slate-900">{s.n}</span> {s.note}
            </span>
          </div>
          <div className="mt-1.5"><Bar value={s.n} max={f.views} /></div>
        </li>
      ))}
    </ol>
  );
}

export default function Analytics({ id }: { id: string }) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current;
    api.analytics(id, { from: dayStartIso(fromDay), to: dayEndIso(toDay) })
      .then((d) => { if (n === seq.current) { setError(null); setData(d); } })
      .catch((e: Error) => { if (n === seq.current) setError(e.message); });
  }, [id, fromDay, toDay, reloadKey]);

  const filtersActive = !!(fromDay || toDay);
  const top = data
    ? [...data.weakSpots].sort((a, b) => b.abandonedHere - a.abandonedHere)[0]
    : undefined;
  const hasErrors = !!data?.weakSpots.some((w) => w.errorSessions > 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Link to={`/admin/forms/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
        <Icon name="back" /> К форме
      </Link>
      <div className="mt-3">
        <h1 className="text-2xl font-semibold tracking-tight">Аналитика</h1>
        {data && <p className="mt-0.5 truncate text-sm text-slate-500">{data.form.title}</p>}
      </div>

      {error && (
        <div role="alert" className="mt-6 rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
          Не удалось загрузить аналитику: {error}{' '}
          <button className="font-medium underline" onClick={() => setReloadKey((k) => k + 1)}>Повторить</button>
        </div>
      )}
      {!data && !error && <p className="mt-6 text-sm text-slate-500">Загрузка…</p>}

      {data && (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">С даты</span>
              <input type="date" className={inputClass()} value={fromDay} max={toDay || undefined}
                onChange={(e) => setFromDay(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">По дату</span>
              <input type="date" className={inputClass()} value={toDay} min={fromDay || undefined}
                onChange={(e) => setToDay(e.target.value)} />
            </label>
            {filtersActive && (
              <button className={button('quiet')} onClick={() => { setFromDay(''); setToDay(''); }}>Сбросить</button>
            )}
          </div>

          {!data.hasData ? (
            <div className="mt-6 rounded-md border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <p className="font-medium">{filtersActive ? 'За этот период данных нет' : 'Данных пока нет'}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
                Статистика появится, когда студенты начнут открывать опубликованную форму.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-6">
              <section className="rounded-md border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-semibold">Воронка</h2>
                  <p className="text-sm text-slate-600">
                    Общая конверсия: <span className="font-semibold text-slate-900">{pct(data.funnel.overallRate)}</span>
                  </p>
                </div>
                <div className="mt-4"><Funnel f={data.funnel} /></div>
              </section>

              <section className="rounded-md border border-slate-200 bg-white p-5">
                <h2 className="font-semibold">Устройства</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-max text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-600">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Устройство</th>
                        <th className="px-4 py-2 font-medium">Открыли</th>
                        <th className="px-4 py-2 font-medium">Начали</th>
                        <th className="px-4 py-2 font-medium">Отправили</th>
                        <th className="px-4 py-2 font-medium">Конверсия</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(['mobile', 'desktop'] as const).map((k) => {
                        const f = data.devices[k];
                        return (
                          <tr key={k}>
                            <td className="py-2.5 pr-4 font-medium">{k === 'mobile' ? 'Телефон' : 'Компьютер'}</td>
                            <td className="px-4 py-2.5">{f.views}</td>
                            <td className="px-4 py-2.5">{f.started} <span className="text-slate-500">({pct(f.startRate)})</span></td>
                            <td className="px-4 py-2.5">{f.submitted} <span className="text-slate-500">({pct(f.submitRate)})</span></td>
                            <td className="px-4 py-2.5 font-semibold">{pct(f.overallRate)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-md border border-slate-200 bg-white p-5">
                <h2 className="font-semibold">Слабые места</h2>
                {data.abandoned.total === 0 && !hasErrors ? (
                  <p className="mt-3 text-sm text-slate-600">
                    {data.funnel.started === 0
                      ? 'Пока никто не начал заполнять форму.'
                      : 'Все, кто начал заполнять, дошли до отправки. Затруднений не видно.'}
                  </p>
                ) : (
                  <>
                    {top && top.abandonedHere > 0 && (
                      <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
                        Чаще всего форму бросают на поле «{top.label || 'Без названия'}»: {top.abandonedHere} из{' '}
                        {data.abandoned.total} не дошедших до отправки ({pct(top.abandonedShare)}).
                      </p>
                    )}
                    <p className="mt-3 text-sm text-slate-600">
                      Не отправили форму: <span className="font-semibold text-slate-900">{data.abandoned.total}</span>.
                      Ниже — на каком поле каждый из них остановился в последний раз.
                    </p>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-max text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs text-slate-600">
                          <tr>
                            <th className="py-2 pr-4 font-medium">Поле</th>
                            <th className="px-4 py-2 font-medium">Дошли до поля</th>
                            <th className="px-4 py-2 font-medium">Остановились на нём</th>
                            <th className="px-4 py-2 font-medium">Ушли от дошедших</th>
                            <th className="px-4 py-2 font-medium">Ошибки при вводе</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.weakSpots.map((w) => (
                            <tr key={w.fieldId} className={top && top.fieldId === w.fieldId && w.abandonedHere > 0 ? 'bg-amber-50/60' : ''}>
                              <td className="max-w-[16rem] truncate py-2.5 pr-4 font-medium" title={w.label}>
                                {w.label || 'Без названия'}
                                {!w.inCurrent && <span className="ml-1 font-normal text-slate-400">(удалено)</span>}
                              </td>
                              <td className="px-4 py-2.5">{w.reached}</td>
                              <td className="min-w-[10rem] px-4 py-2.5">
                                <div className="flex items-center gap-3">
                                  <span className="w-6 shrink-0">{w.abandonedHere}</span>
                                  <Bar value={w.abandonedHere} max={data.abandoned.total} tone="bg-amber-500" />
                                </div>
                              </td>
                              <td className="px-4 py-2.5">{pct(w.dropOffRate)}</td>
                              <td className="px-4 py-2.5">{w.errorSessions}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">
                      «Ошибки при вводе» — сколько человек увидели сообщение об ошибке у этого поля (при уходе с поля
                      или при отправке).
                    </p>
                  </>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
