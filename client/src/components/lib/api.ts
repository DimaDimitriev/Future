import type { FieldType, FormField, FormStatus } from '../../../../shared/types';
import { buildQuery } from './responsesQuery';

/** Содержимое формы, которое редактируется в конструкторе (совпадает с DraftContent на сервере). */
export interface DraftContent {
  title: string;
  description: string;
  fields: FormField[];
}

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


export interface ResponseColumn {
  id: string;
  label: string;
  type: FieldType;
  inCurrent: boolean; // поле есть в последней версии формы
}

export interface ResponseItem {
  id: string;
  createdAt: string;
  device: 'mobile' | 'desktop';
  versionNumber: number;
  fieldIds: string[]; // поля, которые были в версии этого отклика
  answers: Record<string, unknown>;
}

export interface ResponsesPage {
  form: { id: string; title: string; slug: string | null };
  columns: ResponseColumn[];
  items: ResponseItem[];
  total: number;        // с учётом фильтров
  overallTotal: number; // всего откликов у формы
  page: number;
  pageSize: number;
}

export interface VersionInfo {
  id: string;
  number: number;
  title: string;
  description: string;
  fields: FormField[];
  createdAt: string;
  isCurrent: boolean;
  responsesCount: number;
  restoredFromNumber: number | null;
}

export interface FunnelStats {
  views: number;
  started: number;
  submitted: number;
  startRate: number | null;
  submitRate: number | null;
  overallRate: number | null;
}

export interface WeakSpot {
  fieldId: string;
  label: string;
  type: FieldType;
  inCurrent: boolean;
  reached: number;
  abandonedHere: number;
  abandonedShare: number | null;
  dropOffRate: number | null;
  errorSessions: number;
}

export interface AnalyticsData {
  form: { id: string; title: string };
  hasData: boolean;
  funnel: FunnelStats;
  devices: { mobile: FunnelStats; desktop: FunnelStats };
  abandoned: { total: number; withoutField: number };
  weakSpots: WeakSpot[];
}

export interface ResponsesParams {
  q?: string;
  from?: string; // ISO
  to?: string;   // ISO
  page?: number;
  pageSize?: number;
}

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
  close: (id: string) => request<FormSummary>('POST', `/forms/${id}/close`, {}),
  listVersions: (id: string) =>
    request<{ currentVersionId: string | null; versions: VersionInfo[] }>('GET', `/forms/${id}/version`),
  rollback: (id: string, versionId: string) => request<FormSummary>('POST', `/forms/${id}/rollback/${versionId}`, {}),
  analytics: (id: string, p: Pick<ResponsesParams, 'from' | 'to'>) =>
    request<AnalyticsData>('GET', `/forms/${id}/analytics${buildQuery({ ...p })}`),
  listResponses: (id: string, p: ResponsesParams) =>
    request<ResponsesPage>('GET', `/forms/${id}/responses${buildQuery({ ...p })}`)
};

/** Ссылка на CSV с теми же фильтрами, что в таблице (без страницы). */
export const responsesExportUrl = (id: string, p: Pick<ResponsesParams, 'q' | 'from' | 'to'>) =>
  `/admin/api/forms/${id}/responses/export${buildQuery({ ...p })}`;