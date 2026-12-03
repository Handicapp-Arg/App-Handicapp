import { createHmac } from 'crypto';
import { firmaMercadoPagoValida } from './firma-mercadopago';

const secret = 'clave-del-panel';
function firmar(manifest: string) {
  return createHmac('sha256', secret).update(manifest).digest('hex');
}

describe('firmaMercadoPagoValida', () => {
  const ts = '1704908010';
  const v1 = firmar(`id:123456;request-id:req-1;ts:${ts};`);

  it('acepta una notificación firmada por MercadoPago', () => {
    expect(
      firmaMercadoPagoValida({
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: 'req-1',
        dataId: '123456',
        secret,
      }),
    ).toBe(true);
  });

  it('rechaza una firma alterada, otro id o sin header', () => {
    expect(
      firmaMercadoPagoValida({
        xSignature: `ts=${ts},v1=${'0'.repeat(64)}`,
        xRequestId: 'req-1',
        dataId: '123456',
        secret,
      }),
    ).toBe(false);
    expect(
      firmaMercadoPagoValida({
        xSignature: `ts=${ts},v1=${v1}`,
        xRequestId: 'req-1',
        dataId: '999',
        secret,
      }),
    ).toBe(false);
    expect(
      firmaMercadoPagoValida({
        xSignature: undefined,
        xRequestId: 'req-1',
        dataId: '123456',
        secret,
      }),
    ).toBe(false);
  });

  it('el id alfanumérico va en minúsculas en el manifest', () => {
    const firma = firmar(`id:abc123;request-id:r;ts:${ts};`);
    expect(
      firmaMercadoPagoValida({
        xSignature: `ts=${ts},v1=${firma}`,
        xRequestId: 'r',
        dataId: 'ABC123',
        secret,
      }),
    ).toBe(true);
  });
});
