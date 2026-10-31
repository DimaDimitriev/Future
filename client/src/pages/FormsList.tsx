import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type FormSummary } from '../components/lib/api';
import { absoluteUrl, copyText, formatDate } from '../components/lib/format';
import { button, inputClass } from '../components/lib/ui';
import { Link, navigate } from '../components/lib/router';
import { Modal, ConfirmModal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';
import { useToast } from '../components/Toast';
import { Icon } from '../components/Icon';

function CreateModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      const f = await api.createForm({ title: title.trim(), description: description.trim() });
      navigate(`/admin/forms/${f.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Не удалось создать форму', 'error');
      setBusy(false);
    }
  }

  return (
    <Modal title="Новая форма" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Название</span>
          <input autoFocus className={inputClass()} value={title} maxLength={200}
            placeholder="Например, Запись на день открытых дверей" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Описание</span>
          <textarea rows={3} className={inputClass()} value={description} maxLength={2000}
            placeholder="Что студент увидит под названием" onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={button('secondary')} onClick={onClose}>Отмена</button>
          <button type="submit" className={button('primary')} disabled={!title.trim() || busy}>Создать форму</button>
        </div>
      </form>
    </Modal>
  );
}

export default function FormsList() {
  const toast = useToast();
  const [forms, setForms] = useState<FormSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<FormSummary | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.listForms().then(setForms).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function copyLink(f: FormSummary) {
    if (!f.publicUrl) return;
    const ok = await copyText(absoluteUrl(f.publicUrl));
    toast(ok ? 'Ссылка скопирована' : 'Не удалось скопировать ссылку', ok ? 'success' : 'error');
  }

  async function remove(f: FormSummary) {
    setToDelete(null);
    try {
      await api.deleteForm(f.id);
      setForms((list) => (list ? list.filter((x) => x.id !== f.id) : list));
      toast('Форма удалена');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось удалить форму', 'error');
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Формы</h1>
        <button className={button('primary')} onClick={() => setCreating(true)}>
          <Icon name="plus" /> Создать форму
        </button>
      </div>

      <div className="mt-6">
        {error && (
          <div role="alert" className="rounded-md border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            Не удалось загрузить список: {error}{' '}
            <button className="font-medium underline" onClick={load}>Повторить</button>
          </div>
        )}
        {!error && forms === null && <p className="text-sm text-slate-500">Загрузка…</p>}
        {forms && forms.length === 0 && (
          <div className="rounded-md border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="font-medium">Форм пока нет</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
              Создайте форму, добавьте поля, опубликуйте её и отправьте студентам ссылку.
            </p>
            <button className={button('primary', 'mt-4')} onClick={() => setCreating(true)}>Создать форму</button>
          </div>
        )}
        {forms && forms.length > 0 && (
          <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
            {forms.map((f) => (
              <li key={f.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <Link to={`/admin/forms/${f.id}`} className="block truncate font-medium hover:underline">
                    {f.title || 'Без названия'}
                  </Link>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-600">
                    <StatusLabel status={f.status} />
                    <Link to={`/admin/forms/${f.id}/responses`} className="text-teal-800 hover:underline">
                      Откликов: {f.responsesCount}
                    </Link>
                    {f.hasUnpublishedChanges && <span className="text-amber-700">Есть неопубликованные изменения</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-5 text-xs text-slate-500">
                    <span>Создана {formatDate(f.createdAt)}</span>
                    <span>Изменена {formatDate(f.updatedAt)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Link to={`/admin/forms/${f.id}/analytics`} className={button('quiet', '!px-2.5 !py-1.5')}>
                    Аналитика
                  </Link>
                  {f.publicUrl && (
                    <button className={button('quiet', '!px-2.5 !py-1.5')} onClick={() => copyLink(f)}>
                      <Icon name="link" /> Копировать ссылку
                    </button>
                  )}
                  {f.status === 'published' && f.publicUrl && (
                    <a href={f.publicUrl} target="_blank" rel="noreferrer" className={button('quiet', '!px-2.5 !py-1.5')}>
                      <Icon name="external" /> Открыть
                    </a>
                  )}
                  <button className={button('quiet', '!px-2.5 !py-1.5 hover:!text-rose-700')} onClick={() => setToDelete(f)}>
                    <Icon name="trash" /> Удалить
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {creating && <CreateModal onClose={() => setCreating(false)} />}
      {toDelete && (
        <ConfirmModal
          title="Удалить форму?"
          text={`Форма «${toDelete.title}», все её версии, ${toDelete.responsesCount} откликов и аналитика будут удалены безвозвратно.`}
          confirmLabel="Удалить форму"
          danger
          onConfirm={() => remove(toDelete)}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
