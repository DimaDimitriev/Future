// Типы, общие для сервера и клиента.

export type FieldType =
  | 'text' | 'textarea' | 'phone' | 'checkbox' | 'date'
  | 'email' | 'url' | 'number' | 'select' | 'radio' | 'multiselect';

export interface FieldConstraints {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
}

export interface FormField {
  id: string;
  type: FieldType;
  label: string;
  placeholder?: string;
  hint?: string;
  required: boolean;
  options?: string[];
  constraints?: FieldConstraints;
}

export interface FormVersion {
  id: string;
  formId: string;
  number: number;
  title: string;
  description: string;
  fields: FormField[];
  createdAt: string;
  restoredFrom?: string; // id версии, копией которой является эта (откат)
}

export type FormStatus = 'draft' | 'published' | 'closed';

export interface Form {
  id: string;
  slug: string | null;
  status: FormStatus;
  currentVersionId: string | null; // опубликованная версия
  draft: { title: string; description: string; fields: FormField[] }; // рабочий черновик
  closeAt: string | null; // авто-закрытие по дате
  createdAt: string;
  updatedAt: string;
}

export interface FormResponse {
  id: string;
  formId: string;
  versionId: string;
  sessionId: string;
  device: 'mobile' | 'desktop';
  answers: Record<string, unknown>;
  createdAt: string;
}

export type AnalyticsEventType = 'view' | 'start' | 'submit' | 'field_focus' | 'field_error';

export interface AnalyticsEvent {
  id: string;
  formId: string;
  versionId: string;
  sessionId: string;
  type: AnalyticsEventType;
  fieldId?: string;
  device: 'mobile' | 'desktop';
  createdAt: string;
}

export interface DbSchema {
  forms: Form[];
  versions: FormVersion[];
  responses: FormResponse[];
  events: AnalyticsEvent[];
}
