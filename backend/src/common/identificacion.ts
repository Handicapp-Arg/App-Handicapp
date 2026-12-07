/**
 * Identificación oficial del caballo y del lugar donde vive: microchip
 * ISO 11784/11785 y RENSPA de SENASA. La usan el móvil y la web directamente.
 *
 * El backend tiene una COPIA literal en `backend/src/common/identificacion.ts`
 * (su build no ve `packages/`), custodiada por un test que compara los dos
 * archivos byte a byte. Si cambia uno, cambia el otro.
 *
 * Este archivo NO importa nada: tiene que poder copiarse tal cual.
 */

/* ─── Microchip ─────────────────────────────────────────────────────────────
 * ISO 11784/11785 (FDX-B), que es el que exige SENASA para equinos
 * (Res. 461/2025 y 831/2026): 15 dígitos decimales. Los 3 primeros son:
 *   - 001 a 899 → código de país ISO 3166 numérico (Argentina es 032);
 *   - 900 a 998 → código del fabricante (chips sin código de país);
 *   - 999       → transpondedor de prueba: no va en un animal.
 * Los 12 restantes son el número del animal. No hay dígito verificador.
 */

export type ResultadoMicrochip =
  | { ok: true; valor: string; origen: 'pais' | 'fabricante'; codigo: string }
  | { ok: false; error: string };

/** Saca espacios, puntos y guiones: el lector y la etiqueta los agrupan. */
export function normalizarMicrochip(valor: string): string {
  return String(valor ?? '').replace(/[\s.\-]/g, '');
}

export function validarMicrochip(valor: string): ResultadoMicrochip {
  const v = normalizarMicrochip(valor);
  if (!/^\d+$/.test(v)) {
    return { ok: false, error: 'El microchip lleva solo números (15 dígitos)' };
  }
  if (v.length !== 15) {
    return { ok: false, error: `El microchip tiene 15 dígitos y cargaste ${v.length}` };
  }
  const codigo = v.slice(0, 3);
  const n = Number(codigo);
  if (n === 0) {
    return { ok: false, error: 'El microchip no puede empezar con 000: los 3 primeros dígitos son el país o el fabricante' };
  }
  if (n === 999) {
    return { ok: false, error: 'Los chips que empiezan con 999 son de prueba: revisá el número' };
  }
  return { ok: true, valor: v, origen: n <= 899 ? 'pais' : 'fabricante', codigo };
}

/* ─── RENSPA ────────────────────────────────────────────────────────────────
 * Registro Nacional Sanitario de Productores Agropecuarios. El formato que
 * muestra SENASA es `NN.NNN.N.NNNNN/NN`:
 *   provincia (2) . partido (3) . tipo (1) . establecimiento (5) / unidad (2)
 * No hay una especificación pública del número ni dígito verificador, así que
 * se valida la FORMA y no más: 13 dígitos con o sin los separadores, o 11 si
 * falta la unidad productiva (`/NN`). Se guarda con el formato de SENASA. La
 * existencia real solo se puede ver en el buscador oficial, que tiene captcha
 * y lo resuelve la persona (botón "Consultar en SENASA").
 */

export const SENASA_RENSPA_URL =
  'https://aps2.senasa.gov.ar/registros/faces/publico/personas/tc_productoresagropecuarios.jsp';

export type ResultadoRenspa =
  | { ok: true; valor: string }
  | { ok: false; error: string };

export function validarRenspa(valor: string): ResultadoRenspa {
  const crudo = String(valor ?? '').trim();
  if (!/^[\d\s./\-]+$/.test(crudo)) {
    return { ok: false, error: 'El RENSPA lleva solo números, puntos y una barra (NN.NNN.N.NNNNN/NN)' };
  }
  const d = crudo.replace(/\D/g, '');
  if (d.length !== 13 && d.length !== 11) {
    return { ok: false, error: 'El RENSPA tiene 13 dígitos: NN.NNN.N.NNNNN/NN' };
  }
  const base = `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 6)}.${d.slice(6, 11)}`;
  return { ok: true, valor: d.length === 13 ? `${base}/${d.slice(11, 13)}` : base };
}

/**
 * RENSPA que vale para el caballo: el suyo, o el de su caballeriza si no
 * tiene uno propio. La ficha, la libreta en PDF, el certificado y la
 * exportación usan esta misma regla.
 */
export function renspaEfectivo(
  renspaCaballo: string | null | undefined,
  renspaCaballeriza: string | null | undefined,
): { valor: string; origen: 'caballo' | 'caballeriza' } | null {
  if (renspaCaballo) return { valor: renspaCaballo, origen: 'caballo' };
  if (renspaCaballeriza) return { valor: renspaCaballeriza, origen: 'caballeriza' };
  return null;
}

/* ─── Microchip obligatorio para moverse ────────────────────────────────────
 * Res. SENASA 831/2026, art. 3: desde el 01/03/2027 todo equino que se
 * movilice tiene que tener microchip. NO bloquea nada en la app (ni la carga
 * de la libreta ni el certificado): es un aviso para el dueño.
 */

export const FECHA_MICROCHIP_OBLIGATORIO = '2027-03-01';

/** Aviso para un caballo sin microchip, o null si lo tiene. `hoy` en YYYY-MM-DD. */
export function avisoMicrochip(microchip: string | null | undefined, hoy: string): string | null {
  if (microchip) return null;
  return hoy < FECHA_MICROCHIP_OBLIGATORIO
    ? 'Sin microchip: desde el 1/3/2027 es obligatorio para trasladarlo'
    : 'Sin microchip: es obligatorio para trasladarlo (desde el 1/3/2027)';
}
