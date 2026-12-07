import { readFileSync } from 'fs';
import { join } from 'path';
import { formatearCuit, normalizarCuit, validarCuit } from './cuit';

describe('cuit (espejo de packages/shared/src/cuit.ts)', () => {
  it('es una copia literal', () => {
    const norm = (s: string) => s.replace(/\r\n/g, '\n');
    const backend = readFileSync(join(__dirname, 'cuit.ts'), 'utf8');
    const shared = readFileSync(join(__dirname, '../../../packages/shared/src/cuit.ts'), 'utf8');
    expect(norm(backend)).toBe(norm(shared));
  });
});

describe('validarCuit', () => {
  it.each(['20-12345678-6', '20123456786', '30-71963894-1', ' 27 12345678 0 '.replace(/ /g, '')])('acepta %s', (c) => {
    expect(validarCuit(c).ok).toBe(true);
  });

  it('devuelve los 11 dígitos sin guiones', () => {
    expect(validarCuit('30-71963894-1')).toEqual({ ok: true, cuit: '30719638941' });
  });

  it.each([
    ['20-12345678-5', 'no es válido'],
    ['2012345678', '11 números'],
    ['99-12345678-6', 'empieza con'],
    ['', '11 números'],
  ])('rechaza %s', (c, error) => {
    const r = validarCuit(c);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(error);
  });

  it('formatea y normaliza', () => {
    expect(formatearCuit('20123456786')).toBe('20-12345678-6');
    expect(normalizarCuit('20-12345678-6')).toBe('20123456786');
    expect(formatearCuit('123')).toBe('123');
  });
});
