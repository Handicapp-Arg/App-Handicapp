import { readFileSync } from 'fs';
import { join } from 'path';
import { healthStatusFromNextDue, resolverLibreta, resumenLibreta, sumarDias } from './health-status';

/**
 * `health-status.ts` es una COPIA de `packages/shared/src/sanidad.ts` porque
 * el build del backend no ve `packages/`. Este test es lo que impide que las
 * dos versiones vuelvan a divergir en silencio.
 */
describe('health-status (espejo de packages/shared/src/sanidad.ts)', () => {
  it('es idéntico byte a byte al módulo compartido', () => {
    const backend = readFileSync(join(__dirname, 'health-status.ts'), 'utf8');
    const shared = readFileSync(join(__dirname, '../../../packages/shared/src/sanidad.ts'), 'utf8');
    expect(backend).toBe(shared);
  });

  const hoy = '2026-09-23';

  it('semáforo: vencida, por vencer, vigente, sin datos', () => {
    expect(healthStatusFromNextDue('2026-09-22', hoy)).toBe('rojo');
    expect(healthStatusFromNextDue('2026-09-23', hoy)).toBe('amarillo');
    expect(healthStatusFromNextDue('2026-10-08', hoy)).toBe('amarillo');
    expect(healthStatusFromNextDue('2026-10-09', hoy)).toBe('verde');
    expect(healthStatusFromNextDue(null, hoy)).toBe('sin_datos');
    // Fecha ilegible: falla hacia el lado seguro.
    expect(healthStatusFromNextDue('ayer', hoy)).toBe('rojo');
    // ISO completa y Date, como las devuelve el driver de Postgres.
    expect(healthStatusFromNextDue('2026-09-22T00:00:00.000Z', hoy)).toBe('rojo');
    expect(healthStatusFromNextDue(new Date(2026, 8, 22), hoy)).toBe('rojo');
  });

  it('libreta: usa vacunas reales, el último registro, y deriva el vencimiento si falta', () => {
    const filas = resolverLibreta([
      { type: 'vacuna', name: 'Antigripal (influenza)', date: '2026-01-01', next_due: '2026-04-01' },
      { type: 'vacuna', name: 'Influenza', date: '2026-09-01', next_due: '2026-12-01' },
      { type: 'desparasitacion', name: 'Ivermectina', date: '2026-08-01', next_due: null },
      { type: 'tratamiento', name: 'AIE control', date: '2026-09-20', next_due: '2026-09-21' },
    ], hoy);
    const porKey = Object.fromEntries(filas.map((f) => [f.key, f]));
    expect(porKey.influenza.status).toBe('verde');
    expect(porKey.influenza.next_due).toBe('2026-12-01');
    expect(porKey.desparasitacion.next_due).toBe(sumarDias('2026-08-01', 180));
    expect(porKey.desparasitacion.status).toBe('verde');
    // Un tratamiento no inmuniza: AIE sigue sin datos.
    expect(porKey.aie.status).toBe('sin_datos');
    expect(porKey.tetanos.status).toBe('sin_datos');
  });

  it('resumen: rojo > amarillo > sin_datos > verde, y cuenta las que faltan', () => {
    const filas = resolverLibreta([
      { type: 'vacuna', name: 'Influenza', date: '2026-01-01', next_due: '2026-02-01' },
      { type: 'vacuna', name: 'Tétanos', date: '2026-09-01', next_due: '2026-09-30' },
    ], hoy);
    expect(resumenLibreta(filas)).toEqual({ status: 'rojo', name: 'Influenza', next_due: '2026-02-01', faltan: 3 });
    expect(resumenLibreta(resolverLibreta([], hoy))).toEqual({ status: 'sin_datos', name: null, next_due: null, faltan: 5 });
  });
});

describe('libreta: registros anulados', () => {
  it('un registro anulado no cumple la enfermedad ni cuenta para vencimientos', () => {
    const hoy = '2026-09-23';
    const filas = resolverLibreta([
      { type: 'vacuna', name: 'Influenza', date: '2026-09-01', next_due: '2026-12-01', voided_at: '2026-09-02T10:00:00Z' },
      { type: 'vacuna', name: 'Influenza', date: '2026-01-01', next_due: '2026-04-01' },
    ], hoy);
    const influenza = filas.find((f) => f.key === 'influenza')!;
    expect(influenza.status).toBe('rojo');
    expect(influenza.next_due).toBe('2026-04-01');
  });
});
