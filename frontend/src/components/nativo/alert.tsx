'use client';

import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Alerta del sistema (confirmaciones): centrada, título + mensaje y dos botones. */
export function Alert({
  open = true, title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger, onConfirm, onCancel,
}: {
  open?: boolean;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div role="alertdialog" aria-modal="true" className="animate-fade-in fixed inset-0 z-[1100] flex items-center justify-center p-8">
      <div className="absolute inset-0 bg-[var(--overlay)]" onClick={onCancel} aria-hidden="true" />
      <div className="animate-modal-in relative w-full max-w-[300px] overflow-hidden rounded-[22px] bg-[var(--glass-strong)] text-center shadow-2xl backdrop-blur-2xl">
        <div className="px-5 pb-4 pt-5">
          <h2 className="text-[17px] font-semibold leading-[22px] text-label">{title}</h2>
          {message && <div className="mt-1 text-[13px] leading-[18px] text-label">{message}</div>}
        </div>
        <div className="grid grid-cols-2 border-t border-separator">
          <button type="button" onClick={onCancel} autoFocus
            className="h-11 border-r border-separator text-[17px] text-tint transition active:bg-fill">
            {cancelLabel}
          </button>
          <button type="button" onClick={onConfirm}
            className={`h-11 text-[17px] font-semibold transition active:bg-fill ${danger ? 'text-sys-red-text' : 'text-tint'}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
