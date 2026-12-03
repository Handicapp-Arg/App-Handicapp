import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Verifica la firma `x-signature` que manda MercadoPago en cada webhook
 * (https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks).
 *
 * El header trae `ts=<epoch>,v1=<hmac>`. El HMAC-SHA256 se calcula, con la
 * clave secreta del panel de MP, sobre el "manifest"
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` (las partes que falten se
 * omiten, y el id va en minúsculas si es alfanumérico).
 */
export function firmaMercadoPagoValida(input: {
  xSignature: string | undefined;
  xRequestId: string | undefined;
  dataId: string | undefined;
  secret: string;
}): boolean {
  const { xSignature, xRequestId, dataId, secret } = input;
  if (!xSignature || !secret) return false;

  let ts: string | undefined;
  let v1: string | undefined;
  for (const parte of xSignature.split(',')) {
    const [clave, ...resto] = parte.split('=');
    const valor = resto.join('=').trim();
    if (clave?.trim() === 'ts') ts = valor;
    if (clave?.trim() === 'v1') v1 = valor;
  }
  if (!ts || !v1) return false;

  let manifest = '';
  if (dataId)
    manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;

  const esperado = createHmac('sha256', secret).update(manifest).digest('hex');
  const a = Buffer.from(esperado, 'utf8');
  const b = Buffer.from(v1, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
