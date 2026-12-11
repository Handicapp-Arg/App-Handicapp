import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Horse } from '@/types';
import { cn } from '@/lib/cn';
import { hoyISO } from '../../../../packages/shared/src/sanidad';
import { EstadoChip } from './controls';
import { IconCaballo, Chevron } from './icons';
import { IconTile } from './list';

/* ─── Fechas: siempre "1 sep", nunca "01-sept" ni "Invalid Date" ─── */

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '';
  // Fechas de calendario (YYYY-MM-DD, o con medianoche UTC pegada) se leen al mediodía: sin corrimiento de zona.
  const dia = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z?)?$/.test(iso) ? iso.slice(0, 10) : null;
  const d = new Date(dia ? `${dia}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '').replace('sept', 'sep');
}

export function fechaLarga(iso: string | null | undefined): string {
  if (!iso) return '';
  // Fechas de calendario (YYYY-MM-DD, o con medianoche UTC pegada) se leen al mediodía: sin corrimiento de zona.
  const dia = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z?)?$/.test(iso) ? iso.slice(0, 10) : null;
  const d = new Date(dia ? `${dia}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '').replace('sept', 'sep');
}

/** "Jueves 3 de diciembre" */
export function hoyLargo(d = new Date()): string {
  const s = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ─── Datos del caballo ─── */

const SEXO: Record<string, string> = { macho: 'Macho', hembra: 'Yegua', castrado: 'Castrado' };

export function edadAnios(birth: string | null | undefined): number | null {
  // Años cumplidos comparando fechas YYYY-MM-DD con el "hoy" argentino (sin zona del navegador).
  if (!birth) return null;
  const b = String(birth).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) return null;
  const hoy = hoyISO();
  const a = Number(hoy.slice(0, 4)) - Number(b.slice(0, 4)) - (hoy.slice(5) < b.slice(5) ? 1 : 0);
  return a >= 0 ? a : null;
}

/** "Yegua · 6 años · alazana" */
export function datoCaballo(h: Pick<Horse, 'sex' | 'birth_date' | 'color'>): string {
  const partes: string[] = [];
  if (h.sex) partes.push(SEXO[h.sex] ?? h.sex);
  const e = edadAnios(h.birth_date);
  if (e != null) partes.push(e === 1 ? '1 año' : `${e} años`);
  if (h.color) partes.push(h.color.toLowerCase());
  return partes.join(' · ');
}

/** Chip sanitario del caballo a partir del semáforo del backend. */
export function chipSanitario(health: Horse['health']): { tono: 'ok' | 'alerta' | 'aviso'; label: string } | null {
  if (!health) return null;
  if (health.status === 'rojo') return { tono: 'alerta', label: health.name ? `${health.name} vencida` : 'Vencida' };
  if (health.status === 'amarillo') return { tono: 'aviso', label: health.name ? `${health.name} por vencer` : 'Por vencer' };
  if (health.status === 'sin_datos') return { tono: 'aviso', label: 'Vacunas sin cargar' };
  return { tono: 'ok', label: 'Al día' };
}

/* ─── Foto ─── */

/** Foto del caballo o, si no tiene, el ícono de caballo sobre un degradé verde sobrio. */
export function FotoCaballo({ url, name, className, iconSize = 18 }: { url?: string | null; name?: string | null; className?: string; iconSize?: number }) {
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[linear-gradient(160deg,#5E7A6C,#2F4A3D)] text-white/85', className)}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={name ?? ''} className="absolute inset-0 h-full w-full object-cover" />
        : <IconCaballo size={iconSize} />}
    </span>
  );
}

/**
 * Tarjeta de caballo: foto a sangre radio 28, degradé abajo, nombre 22/700
 * blanco, dato 13 blanco 85 %, chip de vidrio arriba a la izquierda.
 */
export function TarjetaCaballo({
  horse, href, className, conChevron, children,
}: {
  horse: Pick<Horse, 'id' | 'name' | 'image_url' | 'sex' | 'birth_date' | 'color' | 'health' | 'internal_number'>;
  href?: string;
  className?: string;
  conChevron?: boolean;
  children?: ReactNode;
}) {
  const chip = chipSanitario(horse.health);
  // Con número interno del haras/stud ("214"), va delante: es por lo que se lo busca.
  const dato = [horse.internal_number ? `N.º ${horse.internal_number}` : null, datoCaballo(horse)].filter(Boolean).join(' · ');
  const body = (
    <>
      <FotoCaballo url={horse.image_url} name={horse.name} iconSize={64} className="absolute inset-0 h-full w-full" />
      <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0)_45%,rgba(0,0,0,0.62)_100%)]" />
      {chip && (
        <span className="absolute left-3 top-3">
          <EstadoChip tono={chip.tono} vidrio>{chip.label}</EstadoChip>
        </span>
      )}
      <span className="absolute inset-x-4 bottom-3.5 flex items-end justify-between gap-2 text-white">
        <span className="min-w-0">
          <span className="block truncate text-[22px] font-bold leading-7 tracking-[-0.01em]">{horse.name}</span>
          {dato && <span className="block truncate text-[13px] leading-[18px] text-white/85">{dato}</span>}
        </span>
        {conChevron && (
          <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black/35 backdrop-blur-md">
            <Chevron className="h-3 w-2 text-white" />
          </span>
        )}
      </span>
      {children}
    </>
  );
  const cls = cn('relative block overflow-hidden rounded-[28px] bg-fill transition active:scale-[0.99]', className);
  return href ? <Link href={href} className={cls} aria-label={`${horse.name}${chip ? `, ${chip.label}` : ''}`}>{body}</Link> : <div className={cls}>{body}</div>;
}

/* ─── Categorías de evento ─── */

const I = {
  pulso: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 12h4l2.5-6 5 12 2.5-6h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  cruz: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>,
  plata: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v18M16.5 7.5c-.6-1.4-2.3-2.3-4.5-2.3-2.6 0-4.3 1.3-4.3 3.2 0 4.4 9 2.4 9 6.9 0 2-1.9 3.4-4.7 3.4-2.4 0-4.2-1-4.8-2.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
  herradura: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 4C5 5.5 4 8 4 11c0 4.4 3.6 8 8 8s8-3.6 8-8c0-3-1-5.5-3-7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>,
  calendario: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="3" stroke="currentColor" strokeWidth="2.2" /><path d="M4 10h16M8.5 3.5v3M15.5 3.5v3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
  nota: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2.5" stroke="currentColor" strokeWidth="2.2" /><path d="M9 9h6M9 13h6M9 17h3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>,
  aviso: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 8v5M12 16.5v.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.2" /></svg>,
  trofeo: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>,
};

/** Colores del sistema por categoría de evento (como en Ajustes). */
export const CATEGORIA_EVENTO: Record<string, { label: string; color: string; icon: ReactNode }> = {
  entrenamiento: { label: 'Entrenamiento', color: 'var(--sys-green)', icon: I.pulso },
  salud: { label: 'Salud', color: 'var(--sys-pink)', icon: I.cruz },
  gasto: { label: 'Gasto', color: 'var(--sys-blue)', icon: I.plata },
  tarea: { label: 'Tarea', color: 'var(--sys-orange)', icon: I.herradura },
  herraje: { label: 'Herraje', color: 'var(--sys-orange)', icon: I.herradura },
  rutina: { label: 'Rutina', color: 'var(--sys-orange)', icon: I.herradura },
  turno: { label: 'Turno', color: 'var(--sys-red)', icon: I.calendario },
  nota: { label: 'Nota', color: 'var(--sys-gray)', icon: I.nota },
  carrera: { label: 'Carrera', color: 'var(--sys-indigo)', icon: I.trofeo },
  aviso: { label: 'Aviso', color: 'var(--sys-red)', icon: I.aviso },
};

export function categoriaEvento(type: string) {
  return CATEGORIA_EVENTO[type] ?? CATEGORIA_EVENTO.nota;
}

/** Tile 36×36 de la categoría del evento. */
export function TileCategoria({ type, size = 36 }: { type: string; size?: 30 | 36 }) {
  const c = categoriaEvento(type);
  return <IconTile color={c.color} size={size}>{c.icon}</IconTile>;
}
