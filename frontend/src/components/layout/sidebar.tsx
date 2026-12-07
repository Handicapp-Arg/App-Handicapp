'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { usePlanStatus } from '@/hooks/use-plan';
import { useAccesoReproduccion } from '@/hooks/use-reproduccion';
import { useUnreadCount } from '@/hooks/use-notifications';
import { useCommandPalette } from '@/lib/command-palette';
import { seccionesParaRol, itemActivo, rutaDeInicio, type NavItem } from '@/lib/navegacion';
import { AppIcon } from '@/components/nativo/app-icon';
import { Avatar } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';

const ROL_LABEL: Record<string, string> = {
  admin: 'Superadmin', propietario: 'Propietario', establecimiento: 'Establecimiento',
  veterinario: 'Veterinario', encargado: 'Encargado', jinete: 'Jinete', peon: 'Peón',
};

function NavLink({ item, active, collapsed, badge }: { item: NavItem; active: boolean; collapsed: boolean; badge?: number }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={collapsed ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex h-10 items-center gap-3 rounded-[10px] text-[15px] transition-colors',
        collapsed ? 'justify-center px-0' : 'px-2.5',
        active ? 'bg-surface font-semibold text-tint shadow-[0_1px_2px_rgb(0_0_0/0.04)]' : 'font-medium text-label hover:bg-[var(--sidebar-hover-bg)]',
      )}
    >
      <span className={cn('inline-flex w-6 shrink-0 justify-center', active ? 'text-tint' : 'text-tint/90')}>
        <Icon size={20} strokeWidth={2} aria-hidden />
      </span>
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && badge != null && badge > 0 && (
        <span className="rounded-full bg-[var(--sys-red)] px-1.5 text-[11px] font-bold leading-[17px] text-white tabular-nums">{badge > 99 ? '99+' : badge}</span>
      )}
    </Link>
  );
}

/** Menú lateral (computadora): limpio, mismos íconos que las pestañas del celular. */
export function Sidebar() {
  const { user } = useAuth();
  const { data: planStatus } = usePlanStatus();
  const { data: unread } = useUnreadCount();
  const { open: openPalette } = useCommandPalette();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (localStorage.getItem('handicapp:sidebar') === '1') setCollapsed(true);
  }, []);

  const toggle = () => setCollapsed((prev) => {
    const next = !prev;
    localStorage.setItem('handicapp:sidebar', next ? '1' : '0');
    return next;
  });

  const { data: acceso } = useAccesoReproduccion(!!user && user.role !== 'jinete' && user.role !== 'peon');
  const sections = seccionesParaRol(user?.role, { planFeatures: planStatus?.features, cobrosActivos: planStatus?.cobros_activos, reproduccion: acceso?.ve });
  const activeHref = itemActivo(sections.flatMap((s) => s.items), pathname)?.href;
  const badges: Record<string, number> = { avisos: unread?.count ?? 0 };

  return (
    <aside
      className={cn(
        'hidden md:flex sticky top-0 h-screen shrink-0 flex-col border-r border-separator bg-[var(--sidebar-bg)] transition-[width] duration-300 ease-out',
        collapsed ? 'w-[72px]' : 'w-[248px]',
      )}
    >
      {/* Marca */}
      <div className={cn('flex items-center pt-6 pb-4', collapsed ? 'justify-center px-0' : 'gap-2.5 px-5')}>
        <Link href={rutaDeInicio(user?.role)} className="flex items-center gap-2.5" aria-label="HandicApp, inicio">
          <AppIcon size={30} />
          {!collapsed && <span className="text-[19px] font-bold tracking-[-0.02em] text-label">HandicApp</span>}
        </Link>
      </div>

      {/* Buscar (paleta de comandos) */}
      <div className={cn('pb-2', collapsed ? 'px-3' : 'px-4')}>
        <button
          type="button"
          onClick={openPalette}
          title="Buscar (⌘K)"
          className={cn(
            'flex h-9 w-full items-center gap-2 rounded-[10px] bg-fill text-[15px] text-label-2 transition hover:bg-fill-2',
            collapsed ? 'justify-center' : 'px-2.5',
          )}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <><span className="flex-1 text-left">Buscar</span><kbd className="text-[12px] font-medium text-label-3">⌘K</kbd></>}
        </button>
      </div>

      {/* Navegación */}
      <nav aria-label="Secciones" className={cn('flex-1 overflow-y-auto overflow-x-hidden pb-3', collapsed ? 'px-3' : 'px-3')}>
        {sections.map((section) => (
          <div key={section.key} className="pt-3">
            {!collapsed
              ? <p className="px-2.5 pb-1 text-[13px] font-semibold text-label-2">{section.label}</p>
              : <div className="mx-2 mb-2 h-px bg-separator" />}
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink key={item.href} item={item} active={item.href === activeHref} collapsed={collapsed} badge={badges[item.key]} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Cuenta + contraer */}
      <div className={cn('border-t border-separator py-3', collapsed ? 'px-3' : 'px-3')}>
        <Link
          href="/perfil"
          title={collapsed ? 'Perfil' : undefined}
          className={cn(
            'flex items-center gap-2.5 rounded-[12px] py-2 transition-colors hover:bg-[var(--sidebar-hover-bg)]',
            collapsed ? 'justify-center' : 'px-2',
            pathname === '/perfil' && 'bg-surface',
          )}
        >
          <Avatar name={user?.name} avatarUrl={user?.avatar_url} avatarColor={user?.avatar_color} size="sm" />
          {!collapsed && (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[15px] font-semibold text-label">{user?.name}</span>
              <span className="block truncate text-[13px] text-label-2">{ROL_LABEL[user?.role ?? ''] ?? user?.role}</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={toggle}
          title={collapsed ? 'Expandir' : 'Contraer'}
          className={cn(
            'mt-1 flex h-9 w-full items-center gap-2.5 rounded-[10px] text-[13px] font-medium text-label-2 transition-colors hover:bg-[var(--sidebar-hover-bg)]',
            collapsed ? 'justify-center' : 'px-2.5',
          )}
        >
          {collapsed
            ? <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
            : <><PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden /><span>Contraer</span></>}
        </button>
      </div>
    </aside>
  );
}
