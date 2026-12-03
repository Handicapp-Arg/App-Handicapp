'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastVariant = 'success' | 'error' | 'info';

interface ToastOptions {
  /** Título opcional en negrita. */
  title?: string;
  /** Duración en ms antes del auto-cierre. Default 4000 (6000 para error). */
  duration?: number;
}

interface Toast {
  id: number;
  message: string;
  variant: ToastVariant;
  title?: string;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant, opts?: ToastOptions) => void;
  success: (message: string, opts?: ToastOptions) => void;
  error: (message: string, opts?: ToastOptions) => void;
  info: (message: string, opts?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

// Pastilla de vidrio estilo iOS: ícono en color del sistema, texto del sistema.
const VARIANT_STYLES: Record<ToastVariant, { icon: typeof CheckCircle2; color: string }> = {
  success: { icon: CheckCircle2, color: 'var(--sys-green)' },
  error: { icon: XCircle, color: 'var(--sys-red)' },
  info: { icon: Info, color: 'var(--sys-blue)' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, variant: ToastVariant = 'info', opts?: ToastOptions) => {
      const id = ++idRef.current;
      setToasts((prev) => [...prev, { id, message, variant, title: opts?.title }]);
      const duration = opts?.duration ?? (variant === 'error' ? 6000 : 4000);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      success: (message, opts) => toast(message, 'success', opts),
      error: (message, opts) => toast(message, 'error', opts),
      info: (message, opts) => toast(message, 'info', opts),
    }),
    [toast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-x-0 top-0 z-[1100] flex flex-col items-center gap-2 px-4"
            style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 12px)' }}
          >
            {toasts.map((t) => {
              const { icon: Icon, color } = VARIANT_STYLES[t.variant];
              return (
                <div
                  key={t.id}
                  role="status"
                  aria-live="polite"
                  className="glass animate-fade-in-up pointer-events-auto flex w-fit min-w-0 max-w-[min(100%,26rem)] items-center gap-2.5 rounded-full py-2.5 pl-3.5 pr-2 shadow-[0_8px_30px_rgba(0,0,0,0.14)]"
                >
                  <Icon className="h-[22px] w-[22px] shrink-0" style={{ color }} aria-hidden />
                  <div className="min-w-0 flex-1">
                    {t.title && <p className="text-[15px] font-semibold leading-5 text-label">{t.title}</p>}
                    <p className={cn('text-[15px] leading-5', t.title ? 'text-label-2' : 'font-medium text-label')}>
                      {t.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismiss(t.id)}
                    aria-label="Cerrar"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-label-3 transition hover:bg-fill hover:text-label"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

const NOOP_TOAST: ToastContextValue = {
  toast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
};

/**
 * Devuelve el API de toasts. Si se usa fuera de <ToastProvider> (p. ej. en
 * páginas públicas donde el provider no está montado) hace no-op en vez de
 * romper — así los hooks compartidos pueden llamarlo sin riesgo.
 */
export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? NOOP_TOAST;
}
