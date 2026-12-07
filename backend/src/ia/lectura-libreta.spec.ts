import {
  ESQUEMA_LECTURA, LecturaInvalidaError, fechaLeida, interpretarLectura,
} from './lectura-libreta';
import { resolverLibreta } from '../medical/health-status';

const HOY = '2026-12-07';

const reg = (x: Record<string, unknown> = {}) => ({
  tipo: 'aie',
  nombre: '',
  fecha: '2026-11-20',
  vencimiento: '',
  veterinario: '',
  matricula: '',
  laboratorio: '',
  marca: '',
  serie: '',
  protocolo: '',
  resultado: '',
  observaciones: '',
  confianza: 0.9,
  ...x,
});

const lectura = (registros: unknown[], x: Record<string, unknown> = {}) => ({
  es_documento_sanitario: true,
  caballo: '',
  problema: '',
  registros,
  ...x,
});

describe('interpretarLectura', () => {
  it('un AIE negativo queda como sanidad, con protocolo, laboratorio y veterinario en notas', () => {
    const r = interpretarLectura(lectura([reg({
      nombre: 'Anemia Infecciosa Equina - IDGA',
      laboratorio: 'Laboratorio Equino Sur',
      protocolo: '12345',
      resultado: 'Negativo',
      veterinario: 'Juan Pérez',
      matricula: 'MP 4567',
    })], { caballo: 'Malbec' }), HOY);

    expect(r.caballo_en_foto).toBe('Malbec');
    expect(r.propuestas).toHaveLength(1);
    const p = r.propuestas[0];
    expect(p.registro).toEqual({
      type: 'sanidad',
      name: 'Anemia Infecciosa Equina - IDGA',
      date: '2026-11-20',
      brand: 'Laboratorio Equino Sur',
      batch: '12345',
      notes: 'Resultado: Negativo · Veterinario según el documento: Juan Pérez (mat. MP 4567)',
    });
    expect(p.avisos).toEqual([]);
    expect(p.confianza).toBe(0.9);
  });

  it('lo propuesto cumple la fila de la libreta (el nombre se reconoce como la enfermedad)', () => {
    const r = interpretarLectura(lectura([
      reg({ tipo: 'aie', nombre: 'Coggins' }),
      reg({ tipo: 'influenza', nombre: 'Vacuna X', fecha: '2026-11-01' }),
      reg({ tipo: 'tetanos', nombre: '', fecha: '2026-10-01' }),
    ]), HOY);
    const nombres = r.propuestas.map((p) => p.registro.name);
    expect(nombres).toEqual(['Coggins', 'Influenza equina (Vacuna X)', 'Tétanos']);
    const libreta = resolverLibreta(r.propuestas.map((p, i) => ({ ...p.registro, id: String(i), next_due: null })));
    const conDatos = libreta.filter((f) => f.last).map((f) => f.key);
    expect(conDatos).toEqual(expect.arrayContaining(['aie', 'influenza', 'tetanos']));
  });

  it('un AIE POSITIVO va como análisis (no deja la libreta al día) y avisa', () => {
    const p = interpretarLectura(lectura([reg({ resultado: 'POSITIVO' })]), HOY).propuestas[0];
    expect(p.registro.type).toBe('analisis');
    expect(p.avisos.join(' ')).toMatch(/POSITIVO/);
  });

  it('"no reactivo" no se confunde con positivo', () => {
    const p = interpretarLectura(lectura([reg({ resultado: 'No reactivo' })]), HOY).propuestas[0];
    expect(p.registro.type).toBe('sanidad');
  });

  it('sin fecha legible: fecha vacía, aviso y confianza baja', () => {
    const p = interpretarLectura(lectura([reg({ fecha: '', confianza: 0.95 })]), HOY).propuestas[0];
    expect(p.registro.date).toBe('');
    expect(p.avisos[0]).toMatch(/fecha/);
    expect(p.confianza).toBeLessThanOrEqual(0.4);
  });

  it('una fecha imposible o del futuro no se acepta', () => {
    expect(fechaLeida('2026-02-30', HOY)).toBeNull();
    expect(fechaLeida('2027-01-10', HOY)).toBeNull();
    expect(fechaLeida('1985-01-10', HOY)).toBeNull();
    expect(fechaLeida('2026-12-07', HOY)).toBe('2026-12-07');
  });

  it('el vencimiento solo vale si es posterior a la aplicación', () => {
    const [a, b] = interpretarLectura(lectura([
      reg({ tipo: 'influenza', fecha: '2026-11-01', vencimiento: '2027-02-01' }),
      reg({ tipo: 'influenza', fecha: '2026-11-01', vencimiento: '2026-10-01' }),
    ]), HOY).propuestas;
    expect(a.registro.next_due).toBe('2027-02-01');
    expect(b.registro.next_due).toBeUndefined();
  });

  it('marca y laboratorio juntos, serie en lote y protocolo a las notas', () => {
    const p = interpretarLectura(lectura([reg({
      tipo: 'encefalomielitis', nombre: 'Encefalomielitis bivalente', marca: 'Encefalovac', laboratorio: 'Biogénesis', serie: 'L-88', protocolo: '99',
    })]), HOY).propuestas[0];
    expect(p.registro).toMatchObject({ type: 'vacuna', brand: 'Encefalovac · Biogénesis', batch: 'L-88' });
    expect(p.registro.notes).toContain('Protocolo: 99');
  });

  it('descarta un registro mal formado sin tirar abajo los demás', () => {
    const r = interpretarLectura(lectura([
      reg({ tipo: 'gripe_aviar' }),
      reg({ confianza: 'mucha' }),
      'basura',
      reg({ tipo: 'desparasitacion', nombre: 'Ivermectina' }),
    ]), HOY);
    expect(r.propuestas.map((p) => p.registro.type)).toEqual(['desparasitacion']);
  });

  it('tolera datos ausentes como null (proveedores sin esquema estricto)', () => {
    const r = interpretarLectura(lectura([reg({ marca: null, serie: undefined, confianza: '0.7' })]), HOY);
    expect(r.propuestas).toHaveLength(1);
    expect(r.propuestas[0].confianza).toBe(0.7);
  });

  it('la confianza queda entre 0 y 1', () => {
    const [a, b] = interpretarLectura(lectura([reg({ confianza: 7 }), reg({ confianza: -2 })]), HOY).propuestas;
    expect(a.confianza).toBe(1);
    expect(b.confianza).toBe(0);
  });

  it('avisa si la foto no es un documento sanitario o tiene un problema', () => {
    const r = interpretarLectura(lectura([], { es_documento_sanitario: false, problema: 'La foto está borrosa' }), HOY);
    expect(r.propuestas).toEqual([]);
    expect(r.avisos).toEqual(['La foto no parece un documento sanitario equino.', 'La foto está borrosa']);
  });

  it('avisa si es un documento pero no encontró registros', () => {
    expect(interpretarLectura(lectura([]), HOY).avisos[0]).toMatch(/No se encontraron/);
  });

  it('una respuesta sin la forma esperada es un error', () => {
    expect(() => interpretarLectura(null, HOY)).toThrow(LecturaInvalidaError);
    expect(() => interpretarLectura([], HOY)).toThrow(LecturaInvalidaError);
    expect(() => interpretarLectura({ registros: 'x' }, HOY)).toThrow(LecturaInvalidaError);
  });

  it('el esquema exige todos los campos y no admite otros (salida estructurada estricta)', () => {
    const item = ESQUEMA_LECTURA.properties.registros.items;
    expect(item.additionalProperties).toBe(false);
    expect([...item.required].sort()).toEqual(Object.keys(item.properties).sort());
    expect([...ESQUEMA_LECTURA.required].sort()).toEqual(Object.keys(ESQUEMA_LECTURA.properties).sort());
  });
});
