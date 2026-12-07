'use client';

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  LogOut, Search, Sparkles, type LucideIcon,
} from 'lucide-react';
import { useShortcut } from './use-shortcut';
import { useAuth } from './auth-context';
import { cn } from './cn';
import { itemsParaRol, type NavIcon } from './navegacion';
import { useAccesoReproduccion } from '@/hooks/use-reproduccion';
import { Sheet } from '@/components/nativo/sheet';

export interface CommandEntry {
  id: string;
  label: string;
  hint?: string;
  icon?: LucideIcon | NavIcon;
  /** Lo que se ejecuta al elegir el comando. */
  perform: () => void;
  /** Términos extras para buscar (sin tildes, todo en minúsculas). */
  keywords?: string[];
  group?: string;
}

interface CommandPaletteContextValue {
  open: () => void;
  close: () => void;
  register: (entries: CommandEntry[]) => () => void;
}

const Ctx = createContext<CommandPaletteContextValue | null>(null);

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function fuzzyScore(haystack: string, query: string): number {
  if (!query) return 1;
  const h = normalize(haystack);
  const q = normalize(query);
  if (h.includes(q)) return q.length / h.length + 1;
  // ranking básico — todos los chars en orden
  let i = 0;
  let score = 0;
  for (const c of q) {
    const idx = h.indexOf(c, i);
    if (idx === -1) return 0;
    score += 1 / (idx + 1);
    i = idx + 1;
  }
  return score / q.length;
}

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { logout, user } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const [external, setExternal] = useState<CommandEntry[]>([]);

  const open = useCallback(() => {
    setIsOpen(true);
    setQuery('');
    setActiveIndex(0);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);

  const register = useCallback((entries: CommandEntry[]) => {
    setExternal((prev) => [...prev, ...entries]);
    return () => {
      setExternal((prev) => prev.filter((e) => !entries.some((x) => x.id === e.id)));
    };
  }, []);

  // Cmd+K / Ctrl+K
  useShortcut('mod+k', (e) => {
    e.preventDefault();
    isOpen ? close() : open();
  }, { allowInInputs: true });

  // Atajos de navegación: salen del módulo de navegación y solo llevan a lo que el rol ve.
  const { data: acceso } = useAccesoReproduccion(!!user && user.role !== 'jinete' && user.role !== 'peon');
  const verReproduccion = acceso?.ve;
  const navItems = useMemo(() => itemsParaRol(user?.role, { reproduccion: verReproduccion }), [user?.role, verReproduccion]);
  const irPorAtajo = (atajo: string) => {
    const item = navItems.find((i) => i.atajo === atajo);
    if (item) router.push(item.href);
  };
  useShortcut('g h', () => irPorAtajo('g h'));
  useShortcut('g c', () => irPorAtajo('g c'));
  useShortcut('g e', () => irPorAtajo('g e'));
  useShortcut('g a', () => irPorAtajo('g a'));
  useShortcut('g o', () => irPorAtajo('g o'));
  useShortcut('g f', () => irPorAtajo('g f'));
  useShortcut('g n', () => irPorAtajo('g n'));

  const builtIns = useMemo<CommandEntry[]>(() => {
    const go = (path: string) => () => { router.push(path); close(); };
    const navEntries: CommandEntry[] = navItems.map((i) => ({
      id: `go:${i.key}`,
      label: `Ir a ${i.label}`,
      icon: i.icon,
      perform: go(i.href),
      keywords: i.keywords,
      group: 'Navegación',
      hint: i.atajo,
    }));
    return [
      ...navEntries,
      {
        id: 'auth:logout',
        label: 'Cerrar sesión',
        icon: LogOut,
        perform: async () => { close(); await logout(); },
        keywords: ['logout', 'salir'],
        group: 'Cuenta',
      },
    ];
  }, [router, navItems, logout, close]);

  const allEntries = useMemo(() => [...builtIns, ...external], [builtIns, external]);

  const filtered = useMemo(() => {
    if (!query) return allEntries;
    return allEntries
      .map((e) => {
        const haystack = [e.label, e.hint ?? '', ...(e.keywords ?? [])].join(' ');
        return { e, score: fuzzyScore(haystack, query) };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.e);
  }, [allEntries, query]);

  const grouped = useMemo(() => {
    const groups = new Map<string, CommandEntry[]>();
    for (const e of filtered) {
      const g = e.group ?? 'Otros';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push(e);
    }
    return Array.from(groups.entries());
  }, [filtered]);

  // Focus input al abrir
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  if (typeof document === 'undefined') {
    return <Ctx.Provider value={{ open, close, register }}>{children}</Ctx.Provider>;
  }

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex((i) => Math.min(i + 1, filtered.length - 1)); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setActiveIndex((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) target.perform();
    }
  };

  return (
    <Ctx.Provider value={{ open, close, register }}>
      {children}
      <Sheet open={isOpen} onClose={close} title="Buscar" size="lg" bodyClassName="px-4 pb-5 pt-1 sm:px-5">
        <div className="sticky top-0 z-10 -mx-1 bg-grouped px-1 pb-3">
          <label className="flex h-10 items-center gap-2 rounded-full bg-fill px-3.5">
            <Search className="h-[18px] w-[18px] shrink-0 text-label-3" aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
              onKeyDown={handleKey}
              placeholder="Buscar página o acción"
              className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-label outline-none placeholder:text-label-3"
              aria-label="Buscar comando"
            />
            <kbd className="hidden rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-label-2 sm:inline">⌘K</kbd>
          </label>
        </div>

        {grouped.length === 0 ? (
          <p className="py-10 text-center text-[15px] text-label-2">Sin resultados para “{query}”.</p>
        ) : (
          <div className="space-y-5">
            {grouped.map(([group, entries]) => (
              <section key={group}>
                <h3 className="mb-2 pl-4 text-[15px] font-semibold leading-5 text-label">{group}</h3>
                <ul className="overflow-hidden rounded-[26px] bg-surface">
                  {entries.map((entry) => {
                    const idx = filtered.indexOf(entry);
                    const active = idx === activeIndex;
                    const Icon = entry.icon ?? Sparkles;
                    return (
                      <li key={entry.id} className="group/row">
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={entry.perform}
                          className={cn(
                            'flex min-h-[52px] w-full items-center gap-3 pl-4 text-left transition-colors',
                            active ? 'bg-fill' : 'hover:bg-[rgba(118,118,128,0.06)]',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] text-white',
                              entry.id === 'auth:logout' ? 'bg-[var(--sys-red)]' : 'bg-[var(--sys-gray)]',
                            )}
                          >
                            <Icon className="h-[18px] w-[18px]" aria-hidden />
                          </span>
                          <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
                            <span className="min-w-0 flex-1 truncate text-[17px] leading-[22px] text-label">{entry.label}</span>
                            {entry.hint && (
                              <kbd className="hidden shrink-0 rounded-md bg-fill px-1.5 py-0.5 text-[11px] font-semibold text-label-2 sm:inline">
                                {entry.hint}
                              </kbd>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Sheet>
    </Ctx.Provider>
  );
}

export function useCommandPalette(): CommandPaletteContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCommandPalette debe usarse dentro de CommandPaletteProvider');
  return ctx;
}
