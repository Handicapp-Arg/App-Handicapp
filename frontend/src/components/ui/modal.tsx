'use client';

import type { ReactNode } from 'react';
import { Sheet } from '@/components/nativo/sheet';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: ReactNode;
  children: ReactNode;
  /** Si false, click fuera no cierra el modal (útil para forms con cambios sin guardar). */
  dismissible?: boolean;
  /** Esconde la X del header. Default false. */
  hideCloseButton?: boolean;
}

/**
 * Modal de la app = hoja nativa (sube desde abajo en el celular, diálogo
 * centrado en computadora). El contenido va en una celda de superficie.
 */
export function Modal({ open, onClose, title, description, size = 'md', footer, dismissible = true, hideCloseButton, children }: ModalProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size={size}
      footer={footer}
      dismissible={dismissible}
      hideClose={hideCloseButton}
    >
      <div className="rounded-[26px] bg-surface p-4 sm:p-5">{children}</div>
    </Sheet>
  );
}
