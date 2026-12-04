'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AuthTransition } from '@/components/auth-transition';
import { AppIcon } from '@/components/nativo/app-icon';
import { cn } from '@/lib/cn';

/**
 * Acceso (ingresar, crear cuenta, recuperar): foto a sangre con el ícono de la
 * app y el formulario en listas agrupadas debajo. En computadora, la foto queda
 * a la izquierda y el formulario a la derecha. Sin selector de tema: sigue al sistema.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const esIngreso = pathname === '/login';

  return (
    <div className="min-h-screen bg-grouped md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Foto */}
      <div className={cn('relative overflow-hidden md:sticky md:top-0 md:h-screen', esIngreso ? 'h-[440px]' : 'h-[260px]', 'md:h-screen')}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/acceso.jpg" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.38)_0%,rgba(0,0,0,0.18)_45%,var(--grouped)_100%)] md:bg-[linear-gradient(180deg,rgba(0,0,0,0.25)_0%,rgba(0,0,0,0.55)_100%)]" />
        <div className={cn('relative flex h-full flex-col items-center px-6 text-center text-white', esIngreso ? 'justify-center pb-16' : 'justify-center pb-10', 'md:pb-0')}>
          <AppIcon size={esIngreso ? 96 : 72} />
          <p className="mt-5 text-[34px] font-bold leading-[41px] tracking-[-0.025em] [text-shadow:0_2px_16px_rgb(0_0_0/0.35)]">HandicApp</p>
          <p className="mt-1 text-[17px] font-medium text-white/90 [text-shadow:0_1px_10px_rgb(0_0_0/0.35)]">Tus caballos, al día.</p>
        </div>
      </div>

      {/* Formulario */}
      {/* En Ingresar el formulario sube sobre la foto; donde hay título, no lo pisa. */}
      <div className={cn('relative flex flex-col px-4 pb-8 md:mt-0 md:min-h-screen md:justify-center md:px-10', esIngreso ? '-mt-14' : '-mt-2')}>
        <div className="mx-auto w-full max-w-[400px]">
          <AuthTransition>{children}</AuthTransition>
          <p className="mt-10 text-center text-[13px] text-label-2">
            Al continuar aceptás los{' '}
            <Link href="/terminos" className="font-semibold text-label hover:underline">Términos</Link>{' '}y la{' '}
            <Link href="/privacidad" className="font-semibold text-label hover:underline">Privacidad</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
