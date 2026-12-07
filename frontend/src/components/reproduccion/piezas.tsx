import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { fechaCorta } from '@/components/nativo/caballo';
import {
  ESTADO_SERVICIO_TEXTO,
  ESTADO_YEGUA_TEXTO,
  TONO_ESTADO_SERVICIO,
  TONO_ESTADO_YEGUA,
  type Ciclo,
  type EstadoServicio,
  type EstadoYegua,
  type PerfilReproductivo,
  type TonoEstado,
} from '../../../../packages/shared/src/reproduccion';

/**
 * Piezas del módulo reproductivo (docs/HARAS.md), compartidas por la página
 * Reproducción, la pestaña de la ficha del caballo y el bloque del Hoy.
 * El estado se muestra como texto neutro con un punto del color del sistema
 * (nunca un relleno de color): verde bien, naranja atender, rojo pérdida.
 */

/** Estados en los que el servicio sigue abierto (espejo de ESTADOS_ABIERTOS en backend/src/reproduccion/ciclo.ts). */
export const ESTADOS_ABIERTOS: readonly EstadoServicio[] = ['servida', 'en_control', 'preñada'];

export const COLOR_TONO: Record<TonoEstado, string> = {
  verde: 'var(--sys-green)',
  azul: 'var(--sys-blue)',
  naranja: 'var(--sys-orange)',
  rojo: 'var(--sys-red)',
  gris: 'var(--sys-gray)',
};

export function Punto({ tono, className }: { tono: TonoEstado; className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block h-2 w-2 shrink-0 rounded-full', className)} style={{ backgroundColor: COLOR_TONO[tono] }} />;
}

/** "● Preñada": punto de tono + texto neutro. */
export function Estado({ tono, children, className }: { tono: TonoEstado; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-[15px] leading-5 text-label-2', className)}>
      <Punto tono={tono} />
      {children}
    </span>
  );
}

export function EstadoYeguaTag({ estado, className }: { estado: EstadoYegua; className?: string }) {
  return <Estado tono={TONO_ESTADO_YEGUA[estado]} className={className}>{ESTADO_YEGUA_TEXTO[estado]}</Estado>;
}

export function EstadoServicioTag({ estado, className }: { estado: EstadoServicio; className?: string }) {
  return <Estado tono={TONO_ESTADO_SERVICIO[estado]} className={className}>{ESTADO_SERVICIO_TEXTO[estado]}</Estado>;
}

/** Sello de certificado por veterinario con matrícula: neutro, con el tilde verde del sistema. */
export function Certificado({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full bg-fill px-2 py-0.5 text-[12px] font-semibold leading-4 text-label', className)}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-sys-green-text">
        <path d="M5 12.5 10 17.5 19 7" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Certificado
    </span>
  );
}

export const dias = (n: number) => (Math.abs(n) === 1 ? `${n} día` : `${n} días`);

/** Días entre dos fechas YYYY-MM-DD (b - a). */
export function diasEntre(a: string, b: string): number {
  const ms = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

export function sumarDias(dia: string, n: number): string {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** "1 sep – 31 ene" */
export const rango = (desde: string, hasta: string) => `${fechaCorta(desde)} – ${fechaCorta(hasta)}`;

/** "en 15 días", "hoy", "hace 3 días" */
export function cuandoTexto(n: number): string {
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  return n > 0 ? `en ${dias(n)}` : `hace ${dias(-n)}`;
}

/** Padrillo del ciclo: "Lord Pampa" o "Don Alberto (de afuera)". */
export const nombrePadrillo = (c: Pick<Ciclo, 'stallion'>) =>
  c.stallion.id || /afuera/i.test(c.stallion.name) ? c.stallion.name : `${c.stallion.name} (de afuera)`;

/** El dato que importa de cada caballo del plantel, en una línea. */
export function datoPerfil(p: PerfilReproductivo): string {
  if (p.kind === 'padrillo') {
    const n = p.servicios_temporada;
    const servicios = n === 1 ? '1 servicio en la temporada' : `${n} servicios en la temporada`;
    return p.available_for_service ? servicios : `${servicios} · no disponible`;
  }
  const c = p.ciclo_actual;
  switch (p.estado) {
    case 'servida':
      return c?.proximo_control
        ? `Servida hace ${dias(c.dias_post_servicio)} · control ${fechaCorta(c.proximo_control.fecha)}`
        : c ? `Servida hace ${dias(c.dias_post_servicio)}` : 'Servida';
    case 'preñada':
      return c ? `${dias(c.dias_post_servicio)} de gestación · parto ${fechaCorta(c.fecha_probable_parto)}` : 'Preñada';
    case 'proxima_a_parir':
      return c ? `Parto ${fechaCorta(c.fecha_probable_parto)} (${cuandoTexto(c.dias_para_parto)})` : 'Próxima a parir';
    case 'con_cria':
      return 'Con cría al pie';
    case 'vacia':
      return c ? `Último servicio ${fechaCorta(c.service_date)}` : 'Vacía';
    default:
      return 'Sin servicio en la temporada';
  }
}

/** Precio informativo del servicio del padrillo: "USD 1.500". */
export function precioServicio(p: Pick<PerfilReproductivo, 'service_price' | 'service_currency'>): string | null {
  if (p.service_price == null) return null;
  return `${p.service_currency ?? 'USD'} ${Number(p.service_price).toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
}
