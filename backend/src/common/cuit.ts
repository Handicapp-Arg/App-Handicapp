/**
 * CUIT / CUIL (AFIP / ARCA): 11 dígitos, los dos primeros dicen el tipo
 * (20, 23, 24, 25, 26 o 27 persona; 30, 33 o 34 empresa) y el último es un
 * dígito verificador (módulo 11).
 *
 * El backend tiene una copia literal en `backend/src/common/cuit.ts` (su
 * build no ve `packages/`), custodiada por un test que compara los dos
 * archivos. Si cambia uno, cambia el otro.
 */

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;
const PREFIJOS = ['20', '23', '24', '25', '26', '27', '30', '33', '34'] as const;

/** Solo los dígitos ("20-12345678-6" → "20123456786"). */
export function normalizarCuit(valor: string | null | undefined): string {
  return String(valor ?? '').replace(/\D/g, '');
}

export type ResultadoCuit =
  | { ok: true; cuit: string }
  | { ok: false; error: string };

/** Valida largo, tipo y dígito verificador. Acepta con o sin guiones. */
export function validarCuit(valor: string | null | undefined): ResultadoCuit {
  const cuit = normalizarCuit(valor);
  if (cuit.length !== 11) return { ok: false, error: 'El CUIT tiene 11 números' };
  if (!(PREFIJOS as readonly string[]).includes(cuit.slice(0, 2))) {
    return { ok: false, error: 'El CUIT empieza con 20, 23, 24, 27, 30, 33 o 34' };
  }
  const suma = PESOS.reduce((acc, peso, i) => acc + peso * Number(cuit[i]), 0);
  const resto = 11 - (suma % 11);
  const verificador = resto === 11 ? 0 : resto;
  if (verificador === 10 || verificador !== Number(cuit[10])) {
    return { ok: false, error: 'El CUIT no es válido: revisá los números' };
  }
  return { ok: true, cuit };
}

/** "20123456786" → "20-12345678-6". Si no tiene 11 dígitos, lo deja como vino. */
export function formatearCuit(valor: string | null | undefined): string {
  const cuit = normalizarCuit(valor);
  if (cuit.length !== 11) return String(valor ?? '');
  return `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`;
}
