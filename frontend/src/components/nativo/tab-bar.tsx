'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useUnreadCount } from '@/hooks/use-notifications';
import { tabsParaRol, itemActivo, accionPrincipal } from '@/lib/navegacion';
import { IconPlus } from './icons';
import { cn } from '@/lib/cn';

/**
 * Barra de pestañas de vidrio (iOS 26): flota sobre el contenido, abajo.
 * Solo en pantallas angostas (en computadora manda el menú lateral).
 * Pestañas por rol + el "+" verde de la acción principal (si el rol la tiene).
 */
export function TabBar() {
  const { user } = useAuth();
  const pathname = usePathname();
  const { data: unread } = useUnreadCount();
  const unreadCount = unread?.count ?? 0;

  const tabs = tabsParaRol(user?.role);
  const activeHref = itemActivo(tabs, pathname)?.href;
  const accion = accionPrincipal(user?.role);
  // Dentro de la ficha de un caballo, el "+" ya sabe de qué caballo se trata.
  const caballoActual = pathname.match(/^\/caballos\/([^/]+)$/)?.[1];
  const hrefAccion = accion && caballoActual ? `${accion.href}&caballo=${caballoActual}` : accion?.href;
  // El badge de avisos va en Perfil (la campana no tiene pestaña propia).
  const badges: Record<string, number> = { perfil: unreadCount };

  if (!tabs.length) return null;

  return (
    <div
      className="md:hidden fixed inset-x-0 bottom-0 z-50 pointer-events-none"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 12px)' }}
    >
      <div className="mx-4 flex items-center gap-2.5">
        <nav
          aria-label="Secciones"
          className="glass pointer-events-auto flex-1 rounded-full p-1 shadow-[0_8px_30px_rgb(0_0_0/0.12)]"
        >
          <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
            {tabs.map((tab) => {
              const active = tab.href === activeHref;
              const Icon = tab.icon;
              const badge = badges[tab.key];
              return (
                <li key={tab.key}>
                  <Link
                    href={tab.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex h-[54px] flex-col items-center justify-center gap-[3px] rounded-full transition-colors active:opacity-70',
                      active ? 'bg-fill text-tint' : 'text-label',
                    )}
                  >
                    <span className="relative inline-flex">
                      <Icon size={tab.key === 'caballos' ? 24 : 22} aria-hidden />
                      {badge != null && badge > 0 && (
                        <span className="absolute -right-2 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[var(--sys-red)] px-1 text-[11px] font-bold leading-none text-white tabular-nums">
                          {badge > 9 ? '9+' : badge}
                        </span>
                      )}
                    </span>
                    <span className="max-w-full truncate px-1 text-[10px] font-semibold leading-none">
                      {tab.tabLabel ?? tab.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {accion && (
          <Link
            href={hrefAccion ?? accion.href}
            aria-label={accion.label}
            title={accion.label}
            className="pointer-events-auto flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-tint text-white shadow-[0_8px_24px_rgb(0_0_0/0.18)] transition-transform active:scale-95"
          >
            <IconPlus size={28} />
          </Link>
        )}
      </div>
    </div>
  );
}
