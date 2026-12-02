import { Platform } from 'react-native';

/**
 * App Store 3.1.1: en iOS no se puede vender una suscripción con un pago
 * externo (MercadoPago). Ahí la app solo MUESTRA el plan: nada de precios,
 * botones de compra, checkout ni textos que manden a pagar a otro lado.
 * En Android sigue todo como siempre.
 *
 * Toda pantalla que muestre precios de planes o un CTA de compra pregunta acá.
 */
export const VENDE_PLANES = Platform.OS !== 'ios';

/** El aviso neutro de límite que se usa en iOS en vez del texto del back. */
export const LIMITE_PLAN_NEUTRO = 'Llegaste al límite de tu plan.';

/**
 * Traduce el error del back cuando se pasa el tope del plan. El texto del
 * servidor invita a "actualizar tu plan": en iOS eso no se puede decir.
 */
export function mensajeLimitePlan(status: number | undefined, mensaje: string | undefined): string | undefined {
  if (!VENDE_PLANES && status === 403 && mensaje && /plan/i.test(mensaje)) return LIMITE_PLAN_NEUTRO;
  return mensaje;
}
