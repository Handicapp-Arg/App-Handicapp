// expo-server-sdk es ESM y jest no lo transforma; el push no se usa acá.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { armarAvisoVencimientos } from './medical-reminders.service';
import { diasEntre, sumarDiasISO } from '../common/fechas';

describe('avisos de vencimiento (uno por caballo)', () => {
  const hoy = '2026-12-03';
  const a = { id: 'a', name: 'Influenza', next_due: '2026-12-09' };
  const b = { id: 'b', name: 'AIE', next_due: '2026-12-05' };

  it('un registro: título con la urgencia y fecha sin correrse de día', () => {
    const r = armarAvisoVencimientos([a], 'Malbec', hoy);
    expect(r.title).toBe('📋 Vence en 6 días — Influenza');
    expect(r.message).toBe('Influenza de Malbec vence el 09 dic 2026');
  });

  it('varios registros se agrupan en un solo aviso', () => {
    const r = armarAvisoVencimientos([a, b], 'Malbec', hoy);
    expect(r.title).toBe('📋 Vence en 2 días — 2 vencimientos de Malbec');
    expect(r.message).toBe('AIE: 05 dic 2026 · Influenza: 09 dic 2026');
  });

  it('la relevancia cambia con el tramo o los registros, no con cada día', () => {
    const d6 = armarAvisoVencimientos([a], 'M', '2026-12-03').relevance_key;
    const d5 = armarAvisoVencimientos([a], 'M', '2026-12-04').relevance_key;
    const d3 = armarAvisoVencimientos([a], 'M', '2026-12-06').relevance_key;
    const otro = armarAvisoVencimientos(
      [a, b],
      'M',
      '2026-12-03',
    ).relevance_key;
    expect(d6).toBe(d5);
    expect(d3).not.toBe(d5);
    expect(otro).not.toBe(d6);
  });

  it('fechas sin zona', () => {
    expect(sumarDiasISO('2026-08-31', 1)).toBe('2026-09-01');
    expect(diasEntre('2026-08-25', '2026-12-10')).toBe(107);
  });
});
