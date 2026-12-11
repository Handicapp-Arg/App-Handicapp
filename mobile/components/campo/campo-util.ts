/**
 * Helpers de presentación del equipo "Campo" (peón y jinete). Sin colores ni
 * llamadas: solo textos y reglas que comparten las pantallas de campo.
 */
import { diaLargo } from '../../lib/fechas';
import type { Horse } from '../../../packages/shared/src';

/** "Jueves 3 de diciembre". */
export function hoyLargo(iso: string): string {
  const t = diaLargo(iso);
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

export function capitalizar(t: string): string {
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** Rojo (vencida) o amarillo (por vencer). "Sin cargar" no es alarma. */
export function necesitaAtencion(health: Horse['health'] | undefined): boolean {
  return health?.status === 'rojo' || health?.status === 'amarillo';
}

/** "08:10:00" → "8:10". */
export function horaCorta(t?: string | null): string {
  if (!t) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return '';
  return `${parseInt(m[1], 10)}:${m[2]}`;
}

/** "Galope · Respondió: Bien. nota" → "Bien". */
export function respuestaDe(descripcion?: string | null): string | null {
  const m = /Respondió:\s*(Algo raro|[A-Za-zÁÉÍÓÚáéíóú]+)/.exec(descripcion ?? '');
  return m ? m[1] : null;
}

/** "Galope · 8 km · 45 min" (lo que haya). */
export function resumenMonta(it: { discipline: string | null; distance_km: number | null; duration_min: number | null }): string {
  return [
    it.discipline ?? 'Monta',
    it.distance_km != null ? `${String(it.distance_km).replace('.', ',')} km` : null,
    it.duration_min != null ? `${it.duration_min} min` : null,
  ].filter(Boolean).join(' · ');
}

/** km con una decimal y coma: 7.5 → "7,5". */
export function km(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

/**
 * Número interno del caballo (caravana, número de manga). El campo
 * `internal_number` es opcional y puede no venir todavía del servidor: se lee
 * de forma tolerante, sin depender del tipo compartido.
 */
export function numeroDe(h: unknown): string | null {
  const n = (h as { internal_number?: unknown } | null | undefined)?.internal_number;
  if (n == null) return null;
  const t = String(n).trim();
  return t || null;
}

/** "N.º 214" para mostrar en tarjetas y filas. */
export function etiquetaNumero(h: unknown): string | null {
  const n = numeroDe(h);
  return n ? `N.º ${n}` : null;
}

/** Sin mayúsculas, tildes ni espacios de más: "Ñandú " → "nandu". */
export function normalizar(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

/** Para comparar números: sin espacios, "#" ni ceros a la izquierda ("007" = "7"). */
function numeroLimpio(t: string): string {
  return normalizar(t).replace(/^(n\.?\s*º?|#)\s*/, '').replace(/\s+/g, '').replace(/^0+(?=.)/, '');
}

/**
 * Búsqueda rápida de la lista (en el teléfono, sobre lo ya cargado): por
 * nombre, por número y, si se pide, por propietario.
 */
export function coincideCaballo(h: Horse, termino: string, opts?: { propietario?: boolean }): boolean {
  const t = normalizar(termino);
  if (!t) return true;
  if (normalizar(h.name).includes(t)) return true;
  const n = numeroDe(h);
  if (n && numeroLimpio(n).includes(numeroLimpio(termino))) return true;
  if (opts?.propietario && normalizar(h.owner?.name ?? '').includes(t)) return true;
  return false;
}

/**
 * Caballos cuyo número coincide con lo tipeado ("Ingresar número" del
 * escáner): primero los exactos; si no hay ninguno, los que empiezan así.
 */
export function buscarPorNumero<T extends Horse>(lista: readonly T[], termino: string): { exactos: T[]; parecidos: T[] } {
  const t = numeroLimpio(termino);
  if (!t) return { exactos: [], parecidos: [] };
  const exactos: T[] = []; const parecidos: T[] = [];
  for (const h of lista) {
    const n = numeroDe(h);
    if (!n) continue;
    const limpio = numeroLimpio(n);
    if (limpio === t) exactos.push(h);
    else if (limpio.startsWith(t)) parecidos.push(h);
  }
  return { exactos, parecidos };
}
