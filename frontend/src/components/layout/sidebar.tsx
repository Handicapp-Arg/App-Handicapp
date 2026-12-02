'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { usePlanStatus } from '@/hooks/use-plan';
import { HorseshoeH } from '@/components/icons/equine';
import { seccionesParaRol, itemActivo, type NavItem } from '@/lib/navegacion';
import { ThemeToggle } from '@/components/ui/theme-toggle';

function NavLink({ item, active, collapsed }: { item: NavItem; active: boolean; collapsed: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      title={collapsed ? item.label : undefined}
      className={`group relative flex items-center gap-3 rounded-xl py-2.5 text-sm transition-all duration-200 ${
        collapsed ? 'justify-center px-0' : 'px-3'
      } ${
        active
          ? 'bg-[color-mix(in_srgb,var(--color-primary)_12%,transparent)] font-semibold text-[var(--color-primary)]'
          : 'font-medium text-[var(--sidebar-fg-muted)] hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-fg)]'
      }`}
    >
      <span className={`shrink-0 transition-colors ${active ? 'text-[var(--color-primary)]' : 'text-[var(--sidebar-fg-faint)] group-hover:text-[var(--sidebar-fg-muted)]'}`}>
        <Icon size={20} className="h-5 w-5" strokeWidth={1.8} />
      </span>
      {!collapsed && <span className="flex-1 truncate tracking-[-0.01em] leading-none">{item.label}</span>}
    </Link>
  );
}

function SectionDivider({ label, collapsed }: { label: string; collapsed: boolean }) {
  if (collapsed) {
    return <div className="mx-3 my-2 h-px bg-[var(--sidebar-border)]" />;
  }
  return (
    <div className="px-3 pt-5 pb-1.5">
      <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-[var(--sidebar-fg-faint)]">{label}</p>
    </div>
  );
}

export function Sidebar() {
  const { user } = useAuth();
  const { data: planStatus } = usePlanStatus();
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

  const sections = seccionesParaRol(user?.role, { planFeatures: planStatus?.features });
  const activeHref = itemActivo(sections.flatMap((s) => s.items), pathname)?.href;

  return (
    <aside
      className={`hidden md:flex sticky top-0 h-screen flex-col border-r border-[var(--sidebar-border)] bg-[var(--sidebar-bg)] text-[var(--sidebar-fg)] transition-[width] duration-300 ease-out ${
        collapsed ? 'w-[68px]' : 'w-[220px]'
      }`}
    >

      {/* Brand — isotipo + wordmark (oculto al contraer) */}
      <div className={`pt-6 pb-5 ${collapsed ? 'px-0' : 'px-5'}`}>
        <Link href="/" className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
          <HorseshoeH size={26} strokeWidth={2} className="text-[var(--color-primary)] shrink-0" />
          {!collapsed && (
            <span className="font-display text-[20px] font-semibold tracking-[-0.01em] text-[var(--sidebar-fg)] whitespace-nowrap">
              HandicApp
            </span>
          )}
        </Link>
      </div>

      {/* Nav con secciones */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-2">
        {sections.map((section) => (
          <div key={section.key}>
            <SectionDivider label={section.label} collapsed={collapsed} />
            <div className="space-y-px">
              {section.items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={item.href === activeHref}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer — tema + botón contraer */}
      <div className="border-t border-[var(--sidebar-border)] px-2.5 py-3 space-y-2">
        {!collapsed && (
          <div className="flex items-center justify-between gap-2 px-1.5">
            <span className="text-[11px] font-medium text-[var(--sidebar-fg-faint)]">Tema</span>
            <ThemeToggle />
          </div>
        )}
        <button
          type="button"
          onClick={toggle}
          title={collapsed ? 'Expandir' : 'Contraer'}
          className={`flex w-full items-center gap-2.5 rounded-lg py-2 text-[12.5px] font-medium text-[var(--sidebar-fg-faint)] transition-colors hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-fg-muted)] cursor-pointer ${
            collapsed ? 'justify-center px-0' : 'px-2'
          }`}
        >
          {collapsed
            ? <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.8} />
            : <><PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.8} /><span>Contraer</span></>}
        </button>
      </div>

    </aside>
  );
}
