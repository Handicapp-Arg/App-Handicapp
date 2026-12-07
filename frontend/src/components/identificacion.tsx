'use client';

import { ExternalLink } from 'lucide-react';
import {
  SENASA_RENSPA_URL, validarMicrochip, validarRenspa, normalizarMicrochip, avisoMicrochip,
} from '../../../packages/shared/src/identificacion';
import { hoyISO } from '../../../packages/shared/src/sanidad';
import { ListRow } from '@/components/nativo/list';

/**
 * Microchip y RENSPA en la web: la regla de validación es la compartida con
 * el móvil y el backend (`packages/shared/src/identificacion.ts`).
 */

/** Mensaje de error del microchip, o null si está vacío o es válido. */
export function errorMicrochip(valor: string): string | null {
  if (!valor.trim()) return null;
  const r = validarMicrochip(valor);
  return r.ok ? null : r.error;
}

/** Mensaje de error del RENSPA, o null si está vacío o es válido. */
export function errorRenspa(valor: string): string | null {
  if (!valor.trim()) return null;
  const r = validarRenspa(valor);
  return r.ok ? null : r.error;
}

/** Lo que se manda al backend: normalizado, o null si quedó vacío. */
export function microchipParaGuardar(valor: string): string | null {
  return normalizarMicrochip(valor) || null;
}
export function renspaParaGuardar(valor: string): string | null {
  if (!valor.trim()) return null;
  const r = validarRenspa(valor);
  return r.ok ? r.valor : valor.trim();
}

/** Solo dígitos y separadores mientras se escribe (sin cortar lo pegado con espacios). */
export function limpiarMicrochip(valor: string): string {
  return valor.replace(/[^\d\s.-]/g, '').slice(0, 20);
}
export function limpiarRenspa(valor: string): string {
  return valor.replace(/[^\d\s./-]/g, '').slice(0, 20);
}

/**
 * Abre el buscador oficial de RENSPA de SENASA. Tiene captcha: no se
 * automatiza, lo resuelve la persona. Se copia el número para pegarlo allá.
 */
function abrirConsultaSenasa(renspa?: string | null) {
  if (renspa && typeof navigator !== 'undefined' && navigator.clipboard) {
    navigator.clipboard.writeText(renspa).catch(() => { /* sin permiso: no importa */ });
  }
  window.open(SENASA_RENSPA_URL, '_blank', 'noopener,noreferrer');
}

export function BotonConsultarSenasa({ renspa }: { renspa?: string | null }) {
  return (
    <button
      type="button"
      onClick={() => abrirConsultaSenasa(renspa)}
      className="inline-flex shrink-0 items-center gap-1 text-[15px] font-semibold text-tint"
      title="Abre la consulta de SENASA con el número copiado."
    >
      Consultar en SENASA <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Filas de la ficha: microchip y RENSPA (propio o el de la caballeriza). */
export function FilasIdentificacion({
  microchip, renspa, renspaCaballeriza,
}: { microchip: string | null; renspa?: string | null; renspaCaballeriza?: string | null }) {
  const renspaVigente = renspa || renspaCaballeriza || null;
  const chip = microchip ? validarMicrochip(microchip) : null;
  // Res. SENASA 831/2026: desde el 1/3/2027 es obligatorio para moverse. Aviso, no bloqueo.
  const aviso = avisoMicrochip(microchip, hoyISO());
  return (
    <>
      <ListRow
        title="Microchip"
        subtitle={chip?.ok
          ? (chip.origen === 'pais' ? `Código de país ${chip.codigo}` : `Código de fabricante ${chip.codigo}`)
          : aviso ? <span className="text-sys-orange-text">{aviso}</span> : undefined}

        value={microchip ? <span className="font-mono text-[15px]">{microchip}</span> : <span className="text-label-3">Sin cargar</span>}
        chevron={false}
      />
      <ListRow
        title="RENSPA"
        subtitle={renspaVigente ? (
          <span className="font-mono">
            {renspaVigente}{!renspa && renspaCaballeriza ? <span className="font-sans"> · de la caballeriza</span> : null}
          </span>
        ) : 'Sin cargar'}
        trailing={<BotonConsultarSenasa renspa={renspaVigente} />}
        chevron={false}
      />
    </>
  );
}
