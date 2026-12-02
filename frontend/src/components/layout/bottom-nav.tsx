'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useUnreadCount } from '@/hooks/use-notifications';
import { tabsParaRol, itemActivo } from '@/lib/navegacion';

// Activo en grafito: el cuero queda reservado al CTA principal.
const ACTIVE = 'var(--color-primary)';
const INACTIVE = 'var(--sidebar-fg-faint)';

export function BottomNav() {
  const { user } = useAuth();
  const pathname = usePathname();
  const { data: unread } = useUnreadCount();
  const unreadCount = unread?.count ?? 0;

  const links = tabsParaRol(user?.role);
  const activeHref = itemActivo(links, pathname)?.href;
  // El badge de avisos va en Perfil (la campana no tiene tab propio).
  const badges: Record<string, number> = { perfil: unreadCount };

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--sidebar-bg)] border-t border-[var(--sidebar-border)]"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        boxShadow: '0 -1px 0 0 rgb(0 0 0 / 0.05), 0 -4px 12px 0 rgb(0 0 0 / 0.04)',
      }}
    >
      <div className="flex items-stretch">
        {links.map((link) => {
          const active = link.href === activeHref;
          const Icon = link.icon;
          const badge = badges[link.key];

          return (
            <Link
              key={link.href}
              href={link.href}
              className="relative flex flex-1 flex-col items-center justify-center gap-1 pt-2.5 pb-1 transition-opacity active:opacity-70"
            >
              {/* Indicador activo — línea en top, igual que mobile */}
              {active && (
                <span
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full transition-all"
                  style={{ backgroundColor: ACTIVE }}
                />
              )}

              {/* Ícono con badge */}
              <span className="relative">
                <span style={{ color: active ? ACTIVE : INACTIVE, display: 'inline-flex' }}>
                  <Icon size={22} strokeWidth={active ? 2 : 1.8} />
                </span>
                {badge != null && badge > 0 && (
                  <span className="absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-danger-500)] px-1 text-[9px] font-bold text-white tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>

              <span
                className="text-[10px] font-semibold leading-none tracking-tight"
                style={{ color: active ? ACTIVE : INACTIVE }}
              >
                {link.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
