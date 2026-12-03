import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppIcon } from '@/components/nativo/app-icon';
import { cn } from '@/lib/cn';

/**
 * Armazón de las páginas públicas (perfil del caballo, historial compartido,
 * invitaciones, legales): fondo agrupado, marca con el ícono de la app y
 * columna centrada. Sin el layout del dashboard.
 */
export function PaginaPublica({
  children, className, ancho = 'max-w-2xl', sinMarca,
}: { children: ReactNode; className?: string; ancho?: string; sinMarca?: boolean }) {
  return (
    <div className="min-h-dvh bg-grouped">
      {!sinMarca && (
        <header className={cn('mx-auto flex items-center gap-2.5 px-4 pb-2 pt-5 sm:px-6', ancho)}>
          <MarcaPublica />
        </header>
      )}
      <main className={cn('mx-auto px-4 pb-10 sm:px-6', ancho, className)}>{children}</main>
    </div>
  );
}

export function MarcaPublica({ claro }: { claro?: boolean }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5" aria-label="HandicApp">
      <AppIcon size={30} />
      <span className={cn('text-[17px] font-semibold tracking-[-0.01em]', claro ? 'text-white' : 'text-label')}>HandicApp</span>
    </Link>
  );
}

/** Estado centrado (cargando, error, vacío) para páginas públicas. */
export function EstadoPublico({
  icon, title, message, children,
}: { icon?: ReactNode; title?: string; message?: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-grouped px-8 text-center">
      {icon ?? <AppIcon size={64} />}
      {title && <h1 className="mt-5 text-[20px] font-semibold leading-6 text-label">{title}</h1>}
      {message && <p className="mt-1.5 max-w-sm text-[15px] leading-5 text-label-2">{message}</p>}
      {children}
    </div>
  );
}

export function CargandoPublico() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-grouped" role="status" aria-label="Cargando">
      <AppIcon size={64} className="animate-pulse" />
    </div>
  );
}
