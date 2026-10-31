export type SubmitOutcome =
  | { kind: 'ok' }
  | { kind: 'field_errors'; errors: Record<string, string> }
  | { kind: 'closed' }
  | { kind: 'error'; message: string };

/** Идентификатор сессии заполнения: нужен серверу, чтобы повторная отправка не создавала дубль. */
export function makeSessionId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return 's_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function submitAnswers(
  slug: string,
  versionId: string,
  sessionId: string,
  answers: Record<string, unknown>
): Promise<SubmitOutcome> {
  let res: Response;
  try {
    res = await fetch(`/f/${encodeURIComponent(slug)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionId, sessionId, answers })
    });
  } catch {
    return { kind: 'error', message: 'Не удалось отправить: проверьте соединение и попробуйте ещё раз.' };
  }
  const data = await res.json().catch(() => null);
  if (res.ok) return { kind: 'ok' };
  if (res.status === 422 && data?.fieldErrors) return { kind: 'field_errors', errors: data.fieldErrors };
  if (res.status === 404) return { kind: 'closed' };
  return { kind: 'error', message: data?.error ?? 'Не удалось отправить форму. Попробуйте позже.' };
}

export type TrackType = 'view' | 'start' | 'field_focus' | 'field_error';

/** Событие аналитики. Не блокирует форму: любые сбои игнорируются. */
export function trackEvent(slug: string, versionId: string, sessionId: string, type: TrackType, fieldId?: string): void {
  try {
    void fetch(`/f/${encodeURIComponent(slug)}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionId, sessionId, type, fieldId }),
      keepalive: true
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}
