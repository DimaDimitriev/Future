import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FormField } from '../../shared/types';
import { FormRenderer } from './components/FormRenderer';
import { Icon } from './components/Icon';
import { makeSessionId, submitAnswers, trackEvent } from './components/lib/publicApi';

interface Payload {
  slug: string;
  versionId: string;
  title: string;
  description: string;
  fields: FormField[];
}

function readPayload(): Payload | null {
  try {
    const raw = document.getElementById('__FORM__')?.textContent;
    return raw ? (JSON.parse(raw) as Payload) : null;
  } catch {
    return null;
  }
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-white sm:bg-slate-50 sm:px-4 sm:py-10">
      <div className="mx-auto w-full max-w-xl bg-white px-5 py-6 sm:rounded-lg sm:border sm:border-slate-200 sm:px-8 sm:py-8">
        {children}
      </div>
    </main>
  );
}

function Message({ title, text, ok }: { title: string; text: string; ok?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    ref.current?.focus();
  }, []);
  return (
    <div className="py-6 text-center" role="status">
      {ok && (
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
          <Icon name="check" className="h-6 w-6" />
        </span>
      )}
      <h1 ref={ref} tabIndex={-1} className="mt-4 text-xl font-semibold outline-none">{title}</h1>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-600">{text}</p>
    </div>
  );
}

export default function PublicForm() {
  const [payload] = useState(readPayload);
  const [sessionId] = useState(makeSessionId);
  const [phase, setPhase] = useState<'form' | 'thanks' | 'closed'>('form');
  const [serverErrors, setServerErrors] = useState<Record<string, string> | undefined>();
  const [formError, setFormError] = useState<string | undefined>();

  // «Просмотр» считается, когда форма реально отрисовалась в браузере (боты без JS не попадают).
  useEffect(() => {
    if (payload) trackEvent(payload.slug, payload.versionId, sessionId, 'view');
  }, [payload, sessionId]);

  if (!payload) {
    return <Shell><Message title="Форма не найдена" text="Проверьте ссылку или обновите страницу." /></Shell>;
  }

  async function submit(values: Record<string, unknown>) {
    if (!payload) return;
    setServerErrors(undefined);
    setFormError(undefined);
    const r = await submitAnswers(payload.slug, payload.versionId, sessionId, values);
    if (r.kind === 'ok') setPhase('thanks');
    else if (r.kind === 'closed') setPhase('closed');
    else if (r.kind === 'field_errors') {
      setServerErrors(r.errors);
      setFormError('Проверьте выделенные поля.');
    } else setFormError(r.message);
  }

  if (phase === 'thanks') {
    return (
      <Shell>
        <Message ok title="Спасибо за отклик!" text={`Ваш ответ на форму «${payload.title}» получен. Эту страницу можно закрыть.`} />
      </Shell>
    );
  }
  if (phase === 'closed') {
    return (
      <Shell>
        <Message
          title="Приём откликов завершён"
          text="Пока вы заполняли форму, приём ответов закончился, поэтому ваш ответ не сохранён. Свяжитесь с организатором."
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <FormRenderer
        title={payload.title}
        description={payload.description}
        fields={payload.fields}
        onSubmit={submit}
        serverErrors={serverErrors}
        formError={formError}
        onTrack={(e) => trackEvent(payload.slug, payload.versionId, sessionId, e.type, e.fieldId)}
      />
    </Shell>
  );
}
