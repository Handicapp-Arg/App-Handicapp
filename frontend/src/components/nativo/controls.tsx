'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Control segmentado: pista gris radio 999, alto 36, seleccionado blanco con
 * sombra suave, texto 14/600. Accesible como tablist.
 */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
  scroll,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: ReactNode; badge?: number }[];
  ariaLabel: string;
  className?: string;
  /** Si hay muchas opciones, permite desplazar en vez de achicar. */
  scroll?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex h-9 items-stretch gap-0.5 rounded-full bg-fill p-[3px]',
        scroll && 'no-scrollbar overflow-x-auto',
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 text-[14px] font-semibold transition-all',
              scroll ? 'shrink-0 grow' : 'flex-1',
              active
                ? 'bg-white text-black shadow-[0_2px_6px_rgba(0,0,0,0.12)] dark:bg-[#636366] dark:text-white'
                : 'text-label hover:text-label-2',
            )}
          >
            <span className="truncate">{o.label}</span>
            {o.badge != null && o.badge > 0 && (
              <span className="rounded-full bg-[var(--sys-red)] px-1.5 text-[11px] font-bold leading-4 text-white">{o.badge}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Interruptor 51×31, encendido en tinte, perilla blanca 27. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50',
        checked ? 'bg-tint' : 'bg-fill-2',
      )}
    >
      <span
        className={cn(
          'absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15),0_1px_1px_rgba(0,0,0,0.16)] transition-transform duration-200',
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]',
        )}
      />
    </button>
  );
}

/** Barra de avance (rutina, plan). */
export function Progress({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-fill', className)}
    >
      <div className="h-full rounded-full bg-tint transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Chip de estado (vidrio sobre fotos o fondo de relleno). */
export function EstadoChip({
  tono,
  children,
  vidrio,
}: {
  tono: 'ok' | 'alerta' | 'aviso' | 'neutro';
  children: ReactNode;
  vidrio?: boolean;
}) {
  const color =
    tono === 'ok' ? 'var(--sys-green)' : tono === 'alerta' ? 'var(--sys-red)' : tono === 'aviso' ? 'var(--sys-orange)' : 'var(--sys-gray)';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-2.5 text-[13px] font-semibold leading-4',
        vidrio ? 'bg-white/85 text-black backdrop-blur-md dark:bg-[rgba(30,30,32,0.72)] dark:text-white' : 'bg-fill text-label',
      )}
    >
      <span aria-hidden="true" className="flex h-4 w-4 items-center justify-center rounded-full text-white" style={{ backgroundColor: color }}>
        {tono === 'ok' ? (
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none"><path d="M5 12.5 10 17.5 19 7" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        ) : (
          <span className="text-[11px] font-extrabold leading-none">!</span>
        )}
      </span>
      {children}
    </span>
  );
}
