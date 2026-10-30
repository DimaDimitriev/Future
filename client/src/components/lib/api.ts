import type { FormField, FormStatus } from '../../../../shared/types';
import type { DraftContent } from '../../../../shared/validation';

export interface FormSummary {
  id: string;
  slug: string | null;
  publicUrl: string | null;
  status: FormStatus;
  title: string;
  closeAt: string | null;
  createdAt: string;
  updatedAt: string;
  responsesCount: number;
  currentVersionNumber: number | null;
  hasUnpublishedChanges: boolean;
}

export interface FormDetail extends FormSummary {
  description: string;
  draft: DraftContent;
  versionsCount: number;
}

export type { DraftContent };

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: string[]) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch('/admin/api' + path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError(0, 'Нет соединения с сервером');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'Ошибка запроса', data?.details);
  return data as T;
}

export const api = {
  listForms: () => request<FormSummary[]>('GET', '/forms'),
  createForm: (b: { title: string; description?: string }) => request<FormSummary>('POST', '/forms', b),
  getForm: (id: string) => request<FormDetail>('GET', `/forms/${id}`),
  updateForm: (
    id: string,
    b: Partial<{ title: string; description: string; fields: FormField[]; closeAt: string | null }>
  ) => request<FormSummary>('PUT', `/forms/${id}`, b),
  deleteForm: (id: string) => request<void>('DELETE', `/forms/${id}`),
  publish: (id: string, b: { closeAt?: string | null } = {}) => request<FormSummary>('POST', `/forms/${id}/publish`, b),
  unpublish: (id: string) => request<FormSummary>('POST', `/forms/${id}/unpublish`, {}),
  close: (id: string) => request<FormSummary>('POST', `/forms/${id}/close`, {})
};