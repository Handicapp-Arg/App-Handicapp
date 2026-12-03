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

/** Primer nombre ("Ramón Peón" → "Ramón"). */
export function primerNombre(nombre?: string | null): string {
  return nombre?.trim().split(/\s+/)[0] ?? '';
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
  const m = /Respondió:\s*([A-Za-zÁÉÍÓÚáéíóú]+)/.exec(descripcion ?? '');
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
