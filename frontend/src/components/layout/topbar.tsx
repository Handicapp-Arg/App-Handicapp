'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useRef, useEffect } from 'react';
import { LogOut, User as UserIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useUnreadCount } from '@/hooks/use-notifications';
import { Avatar } from '@/components/ui/avatar';
import { IconCampana } from '@/components/nativo/icons';
import { cn } from '@/lib/cn';
import { Container, anchoDeRuta } from '@/components/ui/container';

/** Rutas con foto a sangre arriba: en el celular llevan su propia barra sobre la foto. */
export function esRutaConFoto(pathname: string) {
  return /^\/caballos\/[^/]+$/.test(pathname);
}

/**
 * Barra de navegación (iOS): botones de vidrio circulares a la derecha —
 * campana de avisos y avatar—. Sin logo al centro ni hamburguesa.
 * En el celular el avatar lleva al Perfil; en computadora abre un menú.
 */
export function Topbar() {
  const { user, logout } = useAuth();
  const { data: unread } = useUnreadCount();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unreadCount = unread?.count ?? 0;
  const conFoto = esRutaConFoto(pathname);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <header
      className={cn('relative z-30 flex h-[60px] items-center px-4 sm:px-6 lg:px-8', conFoto && 'hidden md:flex')}
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Mismo ancho que el contenido: los botones quedan sobre su borde derecho. */}
      <Container width={anchoDeRuta(pathname)} className="flex items-center justify-end gap-2.5">
        <Link href="/notificaciones" aria-label={unreadCount ? `Avisos, ${unreadCount} sin leer` : 'Avisos'} className="glass-button relative">
          <IconCampana size={20} />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--sys-red)] px-1 text-[11px] font-bold leading-none text-white tabular-nums">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Link>
  
        {/* Celular: avatar → Perfil */}
        <Link href="/perfil" aria-label="Perfil" className="rounded-full md:hidden">
          <Avatar name={user?.name} avatarUrl={user?.avatar_url} avatarColor={user?.avatar_color} className="!h-11 !w-11 text-[16px]" />
        </Link>
  
        {/* Computadora: menú de cuenta */}
        <div className="relative hidden md:block" ref={ref}>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="Cuenta"
            className="rounded-full transition active:scale-95"
          >
            <Avatar name={user?.name} avatarUrl={user?.avatar_url} avatarColor={user?.avatar_color} className="!h-11 !w-11 text-[16px]" />
          </button>
          {open && (
            <div role="menu" className="animate-scale-in absolute right-0 top-full mt-2 w-60 overflow-hidden rounded-[14px] bg-[var(--glass-strong)] py-1 shadow-[var(--shadow-lg)] backdrop-blur-2xl">
              <div className="px-4 py-2.5">
                <p className="truncate text-[15px] font-semibold text-label">{user?.name}</p>
                <p className="truncate text-[13px] text-label-2">{user?.email}</p>
              </div>
              <div className="h-px bg-separator" />
              <Link href="/perfil" role="menuitem" onClick={() => setOpen(false)}
                className="flex items-center justify-between px-4 py-2.5 text-[15px] text-label transition hover:bg-fill">
                Perfil <UserIcon className="h-4 w-4 text-label-2" aria-hidden />
              </Link>
              <div className="h-px bg-separator" />
              <button type="button" role="menuitem" onClick={() => { setOpen(false); logout(); }}
                className="flex w-full items-center justify-between px-4 py-2.5 text-[15px] text-sys-red-text transition hover:bg-fill">
                Cerrar sesión <LogOut className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
        </div>
      </Container>
    </header>
  );
}
