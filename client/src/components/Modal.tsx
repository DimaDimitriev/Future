import { useEffect, type ReactNode } from 'react';
import { button } from '../components/lib/ui';

export function Modal({
  title, onClose, children, footer
}: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full rounded-t-lg border border-slate-200 bg-white p-5 shadow-xl sm:max-w-md sm:rounded-lg"
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="mt-3">{children}</div>
        {footer && <div className="mt-5 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({
  title, text, confirmLabel, danger = false, onConfirm, onCancel
}: {
  title: string; text: string; confirmLabel: string; danger?: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button className={button('secondary')} onClick={onCancel}>Отмена</button>
          <button className={button(danger ? 'danger' : 'primary')} onClick={onConfirm} autoFocus>{confirmLabel}</button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-slate-600">{text}</p>
    </Modal>
  );
}
