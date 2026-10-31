import type { FormStatus } from '../../../shared/types';

const MAP: Record<FormStatus, { label: string; dot: string }> = {
  draft: { label: 'Черновик', dot: 'bg-slate-400' },
  published: { label: 'Опубликована', dot: 'bg-teal-600' },
  closed: { label: 'Закрыта', dot: 'bg-rose-500' }
};

export function StatusLabel({ status }: { status: FormStatus }) {
  const s = MAP[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700">
      <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden="true" />
      {s.label}
    </span>
  );
}
