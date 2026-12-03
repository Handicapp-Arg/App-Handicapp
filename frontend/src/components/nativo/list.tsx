import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Chevron } from './icons';

/**
 * Lista agrupada inset (Ajustes de iOS): superficie, radio 26, filas ≥ 52 px,
 * separador con sangría hasta el texto, chevron gris.
 */
export function GroupedList({
  header,
  headerAction,
  footer,
  children,
  className,
}: {
  header?: ReactNode;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('min-w-0', className)}>
      {(header || headerAction) && (
        <div className="mb-2 flex items-baseline justify-between gap-3 pl-5 pr-5">
          {header && <h2 className="text-[15px] font-semibold leading-5 text-label">{header}</h2>}
          {headerAction}
        </div>
      )}
      <div className="overflow-hidden rounded-[26px] bg-surface">
        <ul className="divide-y-0">{children}</ul>
      </div>
      {footer && <p className="mt-2 px-5 text-[13px] leading-[18px] text-label-2">{footer}</p>}
    </section>
  );
}

/** Tile de ícono de color (Ajustes): 30–36 px, radio 8–10, ícono blanco. */
export function IconTile({
  color,
  size = 30,
  children,
  className,
}: {
  color: string;
  size?: 30 | 36;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center text-white', size === 36 ? 'rounded-[10px]' : 'rounded-[8px]', className)}
      style={{ width: size, height: size, backgroundColor: color }}
    >
      {children}
    </span>
  );
}

interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Valor a la derecha (secundario 17 px). */
  value?: ReactNode;
  /** Elemento a la izquierda (tile, avatar, foto). */
  leading?: ReactNode;
  /** Elemento a la derecha en lugar del valor (botón, toggle…). */
  trailing?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** Muestra el chevron (por defecto, si la fila navega). */
  chevron?: boolean;
  destructive?: boolean;
  tint?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Fila de lista agrupada. Se usa dentro de <GroupedList>. */
export function ListRow({
  title, subtitle, value, leading, trailing, href, onClick, chevron, destructive, tint, disabled, className,
}: ListRowProps) {
  const showChevron = chevron ?? !!href;
  const body = (
    <>
      {leading && <span className="flex shrink-0 items-center py-2.5">{leading}</span>}
      <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
        <span className="min-w-0 flex-1 text-left">
          <span
            className={cn(
              'block truncate text-[17px] leading-[22px]',
              destructive ? 'text-sys-red-text' : tint ? 'text-tint' : 'text-label',
            )}
          >
            {title}
          </span>
          {subtitle && <span className="mt-0.5 block truncate text-[15px] leading-5 text-label-2">{subtitle}</span>}
        </span>
        {value != null && value !== '' && (
          <span className="max-w-[55%] shrink-0 truncate text-right text-[17px] leading-[22px] text-label-2">{value}</span>
        )}
        {trailing}
        {showChevron && <Chevron className="shrink-0 text-chevron" />}
      </span>
    </>
  );
  const rowCls = cn(
    'flex min-h-[52px] w-full items-center gap-3 pl-4 transition-colors',
    (href || onClick) && !disabled && 'hover:bg-[rgba(118,118,128,0.06)] active:bg-fill cursor-pointer',
    disabled && 'opacity-50',
    className,
  );
  return (
    <li className="group/row">
      {href && !disabled ? (
        <Link href={href} className={rowCls}>{body}</Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} disabled={disabled} className={rowCls}>{body}</button>
      ) : (
        <div className={rowCls}>{body}</div>
      )}
    </li>
  );
}

/* ─── Formularios como en Ajustes ─── */

/** Grupo de campos: superficie radio 26 con filas de 52 px. */
export function FormGroup({ header, footer, children, className }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0', className)}>
      {header && <h3 className="mb-2 pl-5 text-[15px] font-semibold leading-5 text-label">{header}</h3>}
      <div className="overflow-hidden rounded-[26px] bg-surface">{children}</div>
      {footer && <p className="mt-2 px-5 text-[13px] leading-[18px] text-label-2">{footer}</p>}
    </section>
  );
}

/**
 * Fila de campo: etiqueta 17 a la izquierda y el control a la derecha.
 * El control lleva la clase `field-input` (sin bordes, fondo transparente).
 */
export function FormRow({ label, htmlFor, children, stacked }: { label: ReactNode; htmlFor?: string; children: ReactNode; stacked?: boolean }) {
  return (
    <div className={cn('group/field flex gap-3 pl-4', stacked ? 'flex-col items-stretch pt-3' : 'min-h-[52px] items-center')}>
      <label htmlFor={htmlFor} className={cn('shrink-0 text-[17px] text-label', !stacked && 'w-[118px] sm:w-[140px]')}>{label}</label>
      <div className={cn('flex min-w-0 flex-1 items-center self-stretch border-b border-separator pr-4 group-last/field:border-b-0', stacked && 'pb-3')}>
        {children}
      </div>
    </div>
  );
}
