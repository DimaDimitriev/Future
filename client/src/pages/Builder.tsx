 import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldType, FormField } from '../../../shared/types';
import { api, ApiError, type DraftContent, type FormSummary, type VersionInfo } from '../components/lib/api';
import { absoluteUrl, copyText, formatDate, fromLocalInput, newId, toLocalInput } from '../components/lib/format';
import { FIELD_TYPE_META, createField } from '../components/lib/fieldTypes';
import { button, inputClass } from '../components/lib/ui';
import { Link } from '../components/lib/router';
import { ConfirmModal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';
import { useToast } from '../components/Toast';
import { Icon } from '../components/Icon';
import { FieldCard } from '../components/FieldCard';
import { FormRenderer } from '../components/FormRenderer';
import { VersionHistory } from '../components/VersionHistory';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';
type Action = 'publish' | 'close' | 'unpublish';

function SaveIndicator({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  if (state === 'error') {
    return (
      <span role="alert" className="text-sm text-rose-700">
        Не сохранено: {error}{' '}
        <button className="font-medium underline" onClick={onRetry}>Повторить</button>
      </span>
    );
  }
  const text = state === 'saving' ? 'Сохранение…' : state === 'dirty' ? 'Изменения не сохранены' : 'Черновик сохранён';
  return <span className="text-sm text-slate-500" aria-live="polite">{text}</span>;
}

export default function Builder({ id }: { id: string }) {
  const toast = useToast();
  const [meta, setMeta] = useState<FormSummary | null>(null);
  const [draft, setDraft] = useState<DraftContent | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishErrors, setPublishErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'close' | 'unpublish' | null>(null);
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [closeInput, setCloseInput] = useState('');
  const [rollbackTarget, setRollbackTarget] = useState<VersionInfo | null>(null);
  const [versionsKey, setVersionsKey] = useState(0);

  const latest = useRef<DraftContent | null>(null);
  const dirty = useRef(false);
  const saving = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  /* ---------- загрузка ---------- */
  useEffect(() => {
    let cancelled = false;
    api.getForm(id)
      .then((d) => {
        if (cancelled) return;
        const { draft: dr, ...rest } = d;
        setMeta(rest);
        setCloseInput(toLocalInput(rest.closeAt));
        latest.current = dr;
        setDraft(dr);
      })
      .catch((e: Error) => {
        if (!cancelled) setLoadError(e instanceof ApiError && e.status === 404 ? 'Форма не найдена' : e.message);
      });
    return () => { cancelled = true; };
  }, [id]);

  /* ---------- автосохранение черновика ---------- */
  const save = useCallback(async (): Promise<boolean> => {
    window.clearTimeout(timer.current);
    while (saving.current) await new Promise((r) => setTimeout(r, 40));
    if (!dirty.current || !latest.current) return true;
    const snap = latest.current;
    saving.current = true;
    dirty.current = false;
    setSaveState('saving');
    try {
      const s = await api.updateForm(id, { title: snap.title, description: snap.description, fields: snap.fields });
      setMeta((m) => (m ? { ...m, ...s } : m));
      setSaveError(null);
      setSaveState(dirty.current ? 'dirty' : 'saved');
      return true;
    } catch (e) {
      dirty.current = true;
      setSaveError(e instanceof Error ? e.message : 'неизвестная ошибка');
      setSaveState('error');
      return false;
    } finally {
      saving.current = false;
    }
  }, [id]);

  // При уходе со страницы дописываем несохранённое.
  useEffect(() => () => { void save(); }, [save]);

  useEffect(() => {
    if (saveState === 'saved') return;
    const on = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', on);
    return () => window.removeEventListener('beforeunload', on);
  }, [saveState]);

  const edit = useCallback((updater: (d: DraftContent) => DraftContent) => {
    if (!latest.current) return;
    const next = updater(latest.current);
    latest.current = next;
    dirty.current = true;
    setDraft(next);
    setSaveState('dirty');
    setPublishErrors([]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void save(); }, 800);
  }, [save]);

  /* ---------- операции над полями ---------- */
  const updateField = (fid: string, patch: Partial<FormField>) =>
    edit((d) => ({ ...d, fields: d.fields.map((f) => (f.id === fid ? { ...f, ...patch } : f)) }));

  const moveField = (from: number, to: number) =>
    edit((d) => {
      if (from === to || to < 0 || to >= d.fields.length) return d;
      const fields = [...d.fields];
      const [m] = fields.splice(from, 1);
      fields.splice(to, 0, m);
      return { ...d, fields };
    });

  const addField = (type: FieldType) => {
    const f = createField(type);
    edit((d) => ({ ...d, fields: [...d.fields, f] }));
    setSelectedId(f.id);
    setTimeout(() => document.getElementById(`card-${f.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };

  const duplicateField = (index: number) =>
    edit((d) => {
      const src = d.fields[index];
      const copy: FormField = { ...structuredClone(src), id: newId(), label: src.label ? `${src.label} (копия)` : src.label };
      const fields = [...d.fields];
      fields.splice(index + 1, 0, copy);
      return { ...d, fields };
    });

  const deleteField = (fid: string) => {
    edit((d) => ({ ...d, fields: d.fields.filter((f) => f.id !== fid) }));
    if (selectedId === fid) setSelectedId(null);
  };

  /* ---------- публикация ---------- */
  async function run(kind: Action) {
    if (!meta) return;
    setBusy(true);
    setConfirm(null);
    setPublishErrors([]);
    try {
      let s: FormSummary;
      if (kind === 'publish') {
        if (!(await save())) {
          toast('Сначала исправьте ошибку сохранения', 'error');
          return;
        }
        const closeAtPast = !!meta.closeAt && Date.parse(meta.closeAt) <= Date.now();
        s = await api.publish(id, closeAtPast ? { closeAt: null } : {});
        toast(meta.status === 'published' ? 'Изменения опубликованы' : 'Опубликовано');
      } else if (kind === 'close') {
        s = await api.close(id);
        toast('Приём откликов закрыт');
      } else {
        s = await api.unpublish(id);
        toast('Форма снята с публикации');
      }
      setMeta((m) => (m ? { ...m, ...s } : m));
      setCloseInput(toLocalInput(s.closeAt));
      setVersionsKey((k) => k + 1);
    } catch (e) {
      if (e instanceof ApiError && e.details?.length) setPublishErrors(e.details);
      toast(e instanceof Error ? e.message : 'Что-то пошло не так', 'error');
    } finally {
      setBusy(false);
    }
  }

  /** Откат: новая версия — копия выбранной. Черновик заменяется ею. */
  async function rollback(v: VersionInfo) {
    setRollbackTarget(null);
    setBusy(true);
    window.clearTimeout(timer.current);
    while (saving.current) await new Promise((r) => setTimeout(r, 40));
    const wasDirty = dirty.current;
    dirty.current = false;
    try {
      await api.rollback(id, v.id);
      const d = await api.getForm(id);
      const { draft: dr, ...rest } = d;
      setMeta(rest);
      setCloseInput(toLocalInput(rest.closeAt));
      latest.current = dr;
      setDraft(dr);
      setSelectedId(null);
      setPublishErrors([]);
      setSaveState('saved');
      setSaveError(null);
      setVersionsKey((k) => k + 1);
      toast(`Выполнен откат к версии ${v.number}`);
    } catch (e) {
      // Откат не удался — возвращаем несохранённые правки в очередь на сохранение.
      if (wasDirty) {
        dirty.current = true;
        setSaveState('dirty');
        timer.current = window.setTimeout(() => { void save(); }, 800);
      }
      toast(e instanceof Error ? e.message : 'Не удалось выполнить откат', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function applyCloseAt(value: string | null) {
    try {
      const s = await api.updateForm(id, { closeAt: value });
      setMeta((m) => (m ? { ...m, ...s } : m));
      setCloseInput(toLocalInput(s.closeAt));
      toast(value ? 'Дата закрытия сохранена' : 'Автозакрытие отключено');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось сохранить дату', 'error');
    }
  }

  async function copyLink() {
    if (!meta?.publicUrl) return;
    const ok = await copyText(absoluteUrl(meta.publicUrl));
    toast(ok ? 'Ссылка скопирована' : 'Не удалось скопировать ссылку', ok ? 'success' : 'error');
  }

  /* ---------- состояния загрузки ---------- */
  if (loadError) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-medium">{loadError}</p>
        <Link to="/admin" className={button('secondary', 'mt-4')}>К списку форм</Link>
      </div>
    );
  }
  if (!meta || !draft) return <p className="px-4 py-8 text-sm text-slate-500">Загрузка…</p>;

  const errorIdx = new Set(
    publishErrors.map((e) => /^Поле №(\d+):/.exec(e)?.[1]).filter(Boolean).map((n) => Number(n) - 1)
  );
  const generalErrors = publishErrors.filter((e) => !/^Поле №\d+:/.test(e));
  const fieldErrors = publishErrors.filter((e) => /^Поле №\d+:/.test(e));

  const primary: { label: string } | null =
    meta.status === 'published'
      ? meta.hasUnpublishedChanges ? { label: 'Опубликовать изменения' } : null
      : { label: meta.status === 'closed' ? 'Открыть снова' : 'Опубликовать' };
  const closeAtChanged = closeInput !== toLocalInput(meta.closeAt);
  const closedByDate = meta.status === 'closed' && !!meta.closeAt && Date.parse(meta.closeAt) <= Date.now();

  return (
    <div>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
            <Icon name="back" /> Формы
          </Link>
          <div className="min-w-0 flex-1 truncate font-medium">{draft.title.trim() || 'Без названия'}</div>
          <SaveIndicator state={saveState} error={saveError} onRetry={() => void save()} />
          <div className="flex flex-wrap gap-2">
            <Link to={`/admin/forms/${id}/analytics`} className={button('secondary')}>Аналитика</Link>
            <Link to={`/admin/forms/${id}/responses`} className={button('secondary')}>
              Отклики{meta.responsesCount > 0 ? ` (${meta.responsesCount})` : ''}
            </Link>
            {meta.status === 'published' && (
              <button className={button('secondary')} disabled={busy} onClick={() => setConfirm('close')}>Закрыть приём</button>
            )}
            {meta.status !== 'draft' && (
              <button className={button('secondary')} disabled={busy} onClick={() => setConfirm('unpublish')}>Снять с публикации</button>
            )}
            {primary && (
              <button className={button('primary')} disabled={busy} onClick={() => void run('publish')}>{primary.label}</button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pt-4 lg:hidden">
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm" role="tablist">
          {(['edit', 'preview'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`rounded px-3 py-1.5 font-medium ${tab === t ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>
              {t === 'edit' ? 'Конструктор' : 'Предпросмотр'}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-8">
        {/* ---------- Редактор ---------- */}
        <div className={`${tab === 'edit' ? 'block' : 'hidden'} space-y-6 lg:block`}>
          {publishErrors.length > 0 && (
            <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
              <p className="font-medium">Форму нельзя опубликовать. Что исправить:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {[...generalErrors, ...fieldErrors].map((e, i) => <li key={i}>{e}</li>)}
              </ul>
            </div>
          )}

          <section className="space-y-4 rounded-md border border-slate-200 bg-white p-4">
            <h2 className="font-semibold">О форме</h2>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Название</span>
              <input className={inputClass(!draft.title.trim())} value={draft.title} maxLength={200}
                onChange={(e) => edit((d) => ({ ...d, title: e.target.value }))} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Описание</span>
              <textarea rows={3} className={inputClass()} value={draft.description} maxLength={2000}
                onChange={(e) => edit((d) => ({ ...d, description: e.target.value }))} />
            </label>
          </section>

          <section className="space-y-4 rounded-md border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <h2 className="font-semibold">Публикация</h2>
              <StatusLabel status={meta.status} />
              {meta.currentVersionNumber && <span className="text-sm text-slate-500">Версия {meta.currentVersionNumber}</span>}
            </div>
            {meta.hasUnpublishedChanges && (
              <p className="text-sm text-amber-800">
                Есть изменения, которых студенты ещё не видят. Они появятся после нажатия «Опубликовать изменения».
              </p>
            )}
            {closedByDate && meta.closeAt && (
              <p className="text-sm text-slate-600">Форма закрылась автоматически {formatDate(meta.closeAt)}.</p>
            )}
            {meta.publicUrl ? (
              <div>
                <span className="mb-1 block text-sm font-medium text-slate-700">Ссылка для студентов</span>
                <div className="flex gap-2">
                  <input readOnly className={inputClass()} value={absoluteUrl(meta.publicUrl)}
                    onFocus={(e) => e.currentTarget.select()} aria-label="Публичная ссылка" />
                  <button className={button('secondary')} onClick={() => void copyLink()}><Icon name="copy" /> Копировать</button>
                  {meta.status === 'published' && (
                    <a className={button('secondary')} href={meta.publicUrl} target="_blank" rel="noreferrer">
                      <Icon name="external" /> Открыть
                    </a>
                  )}
                </div>
                {meta.status !== 'published' && (
                  <p className="mt-1 text-sm text-slate-500">Сейчас по этой ссылке студенты видят страницу «форма недоступна».</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-600">Ссылка появится после публикации.</p>
            )}
            <div>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">Закрыть приём откликов автоматически</span>
                <input type="datetime-local" className={`${inputClass()} sm:max-w-xs`} value={closeInput}
                  onChange={(e) => setCloseInput(e.target.value)} />
              </label>
              <div className="mt-2 flex gap-2">
                {closeAtChanged && closeInput && (
                  <button className={button('secondary', '!py-1.5')}
                    onClick={() => void applyCloseAt(fromLocalInput(closeInput))}>Сохранить дату</button>
                )}
                {meta.closeAt && (
                  <button className={button('quiet', '!py-1.5')} onClick={() => void applyCloseAt(null)}>Убрать дату</button>
                )}
              </div>
            </div>
          </section>

          {meta.currentVersionNumber !== null && (
            <VersionHistory
              formId={id}
              refreshKey={`${versionsKey}:${meta.currentVersionNumber}`}
              disabled={busy}
              onRollback={setRollbackTarget}
            />
          )}

          <section>
            <h2 className="mb-3 font-semibold">Поля формы</h2>
            {draft.fields.length === 0 && (
              <p className="mb-3 rounded-md border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-600">
                В форме пока нет полей. Выберите тип ниже, и поле появится в списке.
              </p>
            )}
            <div className="space-y-2">
              {draft.fields.map((f: FormField, i: number) => (
                <FieldCard
                  key={f.id}
                  field={f}
                  index={i}
                  total={draft.fields.length}
                  selected={selectedId === f.id}
                  hasError={errorIdx.has(i)}
                  dropTarget={dragIndex !== null && overIndex === i && dragIndex !== i}
                  onSelect={() => setSelectedId(selectedId === f.id ? null : f.id)}
                  onChange={(patch) => updateField(f.id, patch)}
                  onMove={(to) => moveField(i, to)}
                  onDuplicate={() => duplicateField(i)}
                  onDelete={() => deleteField(f.id)}
                  onDragStart={() => setDragIndex(i)}
                  onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
                  onDragOver={() => { if (dragIndex !== null) setOverIndex(i); }}
                  onDrop={() => {
                    if (dragIndex !== null) moveField(dragIndex, i);
                    setDragIndex(null);
                    setOverIndex(null);
                  }}
                />
              ))}
            </div>

            <div className="mt-4 rounded-md border border-slate-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-medium text-slate-700">Добавить поле</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {FIELD_TYPE_META.map((m) => (
                  <button key={m.type} className={button('secondary', '!justify-start !px-2.5 !py-2')} onClick={() => addField(m.type)}>
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-100 text-xs font-semibold text-slate-600">
                      {m.glyph}
                    </span>
                    <span className="truncate">{m.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* ---------- Предпросмотр ---------- */}
        <aside className={`${tab === 'preview' ? 'block' : 'hidden'} lg:sticky lg:top-20 lg:block lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto`}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Предпросмотр</h2>
            <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm">
              {(['mobile', 'desktop'] as const).map((d) => (
                <button key={d} aria-pressed={device === d} onClick={() => setDevice(d)}
                  className={`rounded px-2.5 py-1 font-medium ${device === d ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>
                  {d === 'mobile' ? 'Телефон' : 'Компьютер'}
                </button>
              ))}
            </div>
          </div>
          <div className={`mx-auto max-w-full rounded-md border border-slate-200 bg-white p-5 ${device === 'mobile' ? 'w-[375px]' : 'w-full'}`}>
            <FormRenderer title={draft.title} description={draft.description} fields={draft.fields} />
          </div>
        </aside>
      </div>

      {rollbackTarget && (
        <ConfirmModal
          title={`Вернуться к версии ${rollbackTarget.number}?`}
          text={`Будет создана новая версия — копия версии ${rollbackTarget.number}. Все прежние версии и отклики сохранятся. ${
            meta.status === 'published' ? 'Студенты сразу увидят восстановленную форму. ' : ''
          }Несохранённые правки в черновике будут заменены.`}
          confirmLabel="Вернуться к версии"
          onConfirm={() => void rollback(rollbackTarget)}
          onCancel={() => setRollbackTarget(null)}
        />
      )}
      {confirm === 'close' && (
        <ConfirmModal
          title="Закрыть приём откликов?"
          text="По ссылке студенты увидят страницу «Приём откликов завершён». Форму можно открыть снова."
          confirmLabel="Закрыть приём"
          onConfirm={() => void run('close')}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === 'unpublish' && (
        <ConfirmModal
          title="Снять форму с публикации?"
          text="Ссылка перестанет работать. Отклики и версии сохранятся, форму можно опубликовать снова."
          confirmLabel="Снять с публикации"
          onConfirm={() => void run('unpublish')}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}