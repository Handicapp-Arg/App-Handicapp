'use client';

import { Alert } from '@/components/nativo/alert';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'default';
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', variant = 'default', onConfirm, onCancel,
}: ConfirmDialogProps) {
  return (
    <Alert
      title={title}
      message={message}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      danger={variant === 'danger'}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
