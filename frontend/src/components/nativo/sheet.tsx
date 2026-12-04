'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconTilde } from './icons';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  /** Ancho máximo en computadora. */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Botón ✓ circular (tinte) arriba a la derecha. */
  onConfirm?: () => void;
  /** Alternativa a onConfirm: el ✓ envía este formulario (submit nativo). */
  formId?: string;
  confirmLabel?: string;
  confirmDisabled?: boolean;
  confirmLoading?: boolean;
  /** El ✓ en rojo: la acción es destructiva (anular, borrar). */
  destructive?: boolean;
  /** Pie fijo (botones). */
  footer?: ReactNode;
  /** Si false, tocar el fondo o Escape no la cierra. */
  dismissible?: boolean;
  hideClose?: boolean;
  children: ReactNode;
  /** Clase del cuerpo (padding, etc.). */
  bodyClassName?: string;
}

const SIZES = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-lg', xl: 'sm:max-w-2xl' };

/**
 * Hoja nativa: en el celular sube desde abajo (fondo agrupado, radio 34 arriba,
 * manija, título compacto, "Cancelar" y ✓). En computadora es un diálogo
 * centrado con el mismo lenguaje.
 */
export function Sheet({
  open, onClose, title, description, size = 'md', onConfirm, formId, confirmLabel = 'Listo',
  confirmDisabled, confirmLoading, destructive, footer, dismissible = true, hideClose, children, bodyClassName,
}: SheetProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && dismissible) onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      ref.current?.querySelector<HTMLElement>('input:not([type=hidden]),textarea,select')?.focus({ preventScroll: true });
    });
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose, dismissible]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
      className="fixed inset-0 z-[1000] flex items-end justify-center sm:items-center sm:p-6">
      <div className="animate-fade-in absolute inset-0 bg-[var(--overlay)]" onClick={dismissible ? onClose : undefined} aria-hidden="true" />
      <div
        ref={ref}
        className={cn(
          'animate-sheet-in relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-grouped',
          'rounded-t-[34px] sm:rounded-[26px] sm:shadow-2xl',
          SIZES[size],
        )}
      >
        {/* Manija */}
        <div className="flex justify-center pt-[6px] sm:hidden" aria-hidden="true">
          <span className="h-[5px] w-9 rounded-full bg-chevron" />
        </div>

        {(title || !hideClose || onConfirm || formId) && (
          <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 pb-2 pt-2.5 sm:pt-4">
            <div className="justify-self-start">
              {!hideClose && (
                <>
                  <button type="button" onClick={onClose} className="text-[17px] text-tint sm:hidden">Cancelar</button>
                  <button type="button" onClick={onClose} aria-label="Cerrar"
                    className="hidden h-8 w-8 items-center justify-center rounded-full bg-fill text-label-2 transition hover:text-label sm:inline-flex">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </>
              )}
            </div>
            <div className="min-w-0 text-center">
              {title && <h2 className="truncate text-[17px] font-semibold leading-[22px] text-label">{title}</h2>}
            </div>
            <div className="justify-self-end">
              {(onConfirm || formId) && (
                <button type={formId ? 'submit' : 'button'} form={formId} onClick={formId ? undefined : onConfirm} disabled={confirmDisabled || confirmLoading}
                  aria-label={confirmLabel} title={confirmLabel}
                  className={cn('inline-flex h-9 w-9 items-center justify-center rounded-full text-white transition active:scale-95 disabled:opacity-40', destructive ? 'bg-[var(--sys-red)]' : 'bg-tint')}>
                  {confirmLoading
                    ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    : <IconTilde size={18} />}
                </button>
              )}
            </div>
          </div>
        )}
        {description && <p className="px-6 pb-2 text-center text-[15px] leading-5 text-label-2">{description}</p>}

        <div className={cn('min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2 sm:px-5', bodyClassName)}>{children}</div>

        {footer && (
          <div className="flex shrink-0 flex-col-reverse gap-2 px-4 pt-2 sm:flex-row sm:justify-end sm:px-5 sm:pb-5"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 16px)' }}>
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
