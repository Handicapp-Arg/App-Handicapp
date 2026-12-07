import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  SENASA_RENSPA_URL, normalizarMicrochip, validarMicrochip, validarRenspa, avisoMicrochip,
} from '../../packages/shared/src/identificacion';
import { hoyISO } from '../../packages/shared/src/sanidad';

/**
 * Microchip y RENSPA en el móvil: la regla es la compartida con la web y el
 * backend (`packages/shared/src/identificacion.ts`).
 */
export { validarMicrochip, validarRenspa };

/** "Sin microchip: desde el 1/3/2027 es obligatorio para trasladarlo", o null. */
export function avisoSinMicrochip(microchip: string | null | undefined): string | null {
  return avisoMicrochip(microchip, hoyISO());
}


/** Mensaje de error, o null si está vacío o es válido. */
export function errorMicrochip(valor: string): string | null {
  if (!valor.trim()) return null;
  const r = validarMicrochip(valor);
  return r.ok ? null : r.error;
}
export function errorRenspa(valor: string): string | null {
  if (!valor.trim()) return null;
  const r = validarRenspa(valor);
  return r.ok ? null : r.error;
}

/** Lo que viaja al backend: normalizado, o null si quedó vacío. */
export function microchipParaGuardar(valor: string): string | null {
  return normalizarMicrochip(valor) || null;
}
export function renspaParaGuardar(valor: string): string | null {
  if (!valor.trim()) return null;
  const r = validarRenspa(valor);
  return r.ok ? r.valor : valor.trim();
}

/** Mientras se escribe: dígitos y separadores (se acepta lo pegado de la etiqueta). */
export const limpiarMicrochip = (v: string) => v.replace(/[^\d\s.-]/g, '').slice(0, 20);
export const limpiarRenspa = (v: string) => v.replace(/[^\d\s./-]/g, '').slice(0, 20);

/** Texto corto del origen del chip: "País 032" o "Fabricante 985". */
export function origenMicrochip(microchip: string | null | undefined): string | null {
  if (!microchip) return null;
  const r = validarMicrochip(microchip);
  if (!r.ok) return null;
  return r.origen === 'pais' ? `Código de país ${r.codigo}` : `Código de fabricante ${r.codigo}`;
}

/**
 * Abre el buscador oficial de RENSPA de SENASA. Tiene captcha: no se
 * automatiza. Se copia el número para pegarlo allá.
 */
export async function consultarRenspaEnSenasa(renspa?: string | null): Promise<void> {
  if (renspa) await Clipboard.setStringAsync(renspa).catch(() => undefined);
  await Linking.openURL(SENASA_RENSPA_URL);
}
