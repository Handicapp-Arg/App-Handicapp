'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AuthTransition } from '@/components/auth-transition';
import { AppIcon } from '@/components/nativo/app-icon';

/**
 * Acceso (ingresar, crear cuenta, recuperar): igual que en el iPhone. Fondo
 * agrupado con un halo suave del tinte arriba, el ícono de la app, el nombre y
 * el formulario centrado en una sola columna. Sin foto. Sigue al tema del sistema.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const esIngreso = usePathname() === '/login';

  return (
    <div className="relative min-h-screen overflow-hidden bg-grouped">
      {/* Halo del tinte: da profundidad sin competir con el botón. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,var(--tint-soft)_0%,transparent_70%)]"
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[400px] flex-col px-4 pb-8 pt-16 md:justify-center md:pt-8">
        <div className={`flex flex-col items-center text-center ${esIngreso ? 'mb-8' : 'mb-6'}`}>
          <AppIcon size={esIngreso ? 88 : 64} />
          {esIngreso && (
            <p className="mt-5 text-[34px] font-bold leading-[41px] tracking-[-0.025em] text-label">HandicApp</p>
          )}
          {esIngreso && <p className="mt-1 text-[17px] text-label-2">Tus caballos, al día.</p>}
        </div>

        <AuthTransition>{children}</AuthTransition>

        <p className="mt-10 text-center text-[13px] text-label-2">
          Al continuar aceptás los{' '}
          <Link href="/terminos" className="font-semibold text-label hover:underline">Términos</Link>{' '}y la{' '}
          <Link href="/privacidad" className="font-semibold text-label hover:underline">Privacidad</Link>.
        </p>
      </div>
    </div>
  );
}
