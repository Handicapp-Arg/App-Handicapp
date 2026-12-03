export type Currency = 'ARS' | 'USD';

/**
 * Formato de moneda canónico de HandicApp.
 *
 * - ARS: `$1.234`   → símbolo `$`, sin espacio, miles con punto (locale es-AR).
 * - USD: `US$1.234` → notación `US$`, sin espacio.
 *
 * Sin decimales salvo que el monto los tenga (ej. `$1.234,50`).
 * Devuelve '' para null/undefined/NaN.
 *
 * IMPORTANTE: esta función y `frontend/src/lib/currency.ts#formatMoney` DEBEN producir
 * EXACTAMENTE el mismo string para el mismo input. Si cambiás una, cambiá la otra.
 */
export function formatMoney(amount: number | null | undefined, currency: Currency = 'ARS'): string {
  if (amount == null || Number.isNaN(Number(amount))) return '';
  const n = Number(amount);
  const hasDecimals = !Number.isInteger(n);
  const formatted = n.toLocaleString('es-AR', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${currency === 'USD' ? 'US$' : '$'}${formatted}`;
}

/** @deprecated Usar `formatMoney`. Alias de compatibilidad. */
export const formatCurrency = formatMoney;

export const CURRENCY_OPTIONS: { value: Currency; label: string }[] = [
  { value: 'ARS', label: '$ ARS' },
  { value: 'USD', label: 'US$ USD' },
];

/**
 * Lee un número escrito a la argentina. El teclado decimal en español pone
 * coma: con `parseFloat`, "1500,50" daba 1500 y "1.500" daba 1,5.
 *  - "1.500,50" → 1500.5   - "1500,5" → 1500.5
 *  - "1.500"    → 1500     - "1500.50" → 1500.5
 * Devuelve NaN si no se puede leer.
 */
export function numeroAR(texto: string | null | undefined): number {
  let t = String(texto ?? '').trim().replace(/\s|\$/g, '');
  if (!t) return NaN;
  if (t.includes(',')) {
    t = t.replace(/\./g, '').replace(',', '.');
  } else if ((t.match(/\./g) ?? []).length > 1 || /^\d{1,3}\.\d{3}$/.test(t)) {
    // Puntos como separador de miles.
    t = t.replace(/\./g, '');
  }
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Monto para la API: positivo, con hasta dos decimales, como texto. undefined si no sirve. */
export function montoParaApi(texto: string | null | undefined): string | undefined {
  const n = numeroAR(texto);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return String(Math.round(n * 100) / 100);
}
