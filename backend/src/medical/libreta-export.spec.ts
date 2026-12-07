import {
  COLUMNAS_CSV,
  ESQUEMA_LIBRETA,
  VERSION_ESQUEMA,
  equinoExport,
  libretaCsv,
  libretaExport,
  type EquinoEntrada,
} from './libreta-export';

const vet = {
  id: 'vet1',
  name: 'Dra. Gómez',
  role: 'veterinario',
  vet_license_number: 'MP 9999',
  vet_province: 'Córdoba',
  vet_license_status: 'approved',
};

function entrada(over: Partial<EquinoEntrada> = {}): EquinoEntrada {
  return {
    horse: {
      id: 'h1',
      name: 'Malbec',
      sex: 'macho',
      birth_date: '2018-10-01',
      color: 'zaino',
      microchip: '032001234567890',
      renspa: null,
      registration_number: 'SBA 123',
      registration_source: 'studbook_ar',
      breed: { name: 'SPC' },
      owner: { id: 'd1', name: 'Ana Pérez' },
      establishment: { id: 'e1', name: 'Haras Prueba' },
    },
    caballeriza: { id: 'o1', name: 'Haras Prueba', renspa: '06.882.0.00395/00' },
    copropietarios: [{ id: 'd1', nombre: 'Ana Pérez', porcentaje: 100 }],
    registros: [
      {
        id: 'r1',
        type: 'analisis',
        name: 'AIE (Coggins)',
        date: '2026-11-20',
        next_due: '2027-01-19',
        brand: 'Laboratorio Sur',
        batch: 'Protocolo 4521',
        notes: 'Muestra, con "comillas"',
        recorded_by: 'vet1',
        recorder: vet,
        created_at: new Date('2026-11-20T15:00:00Z'),
        voided_at: null,
        void_reason: null,
      },
      {
        id: 'r2',
        type: 'vacuna',
        name: 'Influenza',
        date: '2026-10-01',
        next_due: '2026-12-30',
        brand: null,
        batch: null,
        notes: null,
        recorded_by: 'd1',
        recorder: { id: 'd1', name: 'Ana Pérez', role: 'propietario' },
        created_at: new Date('2026-10-01T15:00:00Z'),
        voided_at: new Date('2026-10-02T15:00:00Z'),
        voider: { id: 'd1', name: 'Ana Pérez' },
        void_reason: 'Caballo equivocado',
      },
    ],
    altas: new Map(),
    ...over,
  };
}

describe('exportación de la libreta (esquema 1.1.0)', () => {
  it('lleva esquema, versión y la advertencia de registro de apoyo', () => {
    const doc = libretaExport([entrada()], { id: 'd1', name: 'Ana', role: 'propietario' });
    expect(doc.esquema).toBe(ESQUEMA_LIBRETA);
    expect(doc.version_esquema).toBe(VERSION_ESQUEMA);
    expect(doc.sistema.advertencia).toMatch(/No reemplaza/);
    expect(doc.equinos).toHaveLength(1);
  });

  it('identificación: microchip ISO con su código y RENSPA efectivo de la caballeriza', () => {
    const e = equinoExport(entrada(), '2026-12-07');
    expect(e.identificacion.microchip).toEqual({
      numero: '032001234567890',
      norma: 'ISO 11784/11785',
      tipo_codigo: 'pais',
      codigo: '032',
    });
    expect(e.identificacion.aviso).toBeNull();
    expect(e.radicacion).toMatchObject({ renspa: '06.882.0.00395/00', renspa_origen: 'caballeriza' });
    expect(e.tenedor).toEqual({ id: 'e1', nombre: 'Haras Prueba' });
  });

  it('sin microchip avisa la obligación del 1/3/2027, sin bloquear nada', () => {
    const base = entrada();
    const e = equinoExport({ ...base, horse: { ...base.horse, microchip: null } }, '2026-12-07');
    expect(e.identificacion.microchip).toBeNull();
    expect(e.identificacion.aviso).toMatch(/1\/3\/2027/);
    expect(e.registros).toHaveLength(2);
  });

  it('cada registro: enfermedad, laboratorio, protocolo, firmante con matrícula y estado', () => {
    const e = equinoExport(entrada(), '2026-12-07');
    const aie = e.registros.find((r) => r.id === 'r1')!;
    expect(aie).toMatchObject({
      enfermedades: ['aie'],
      laboratorio_o_marca: 'Laboratorio Sur',
      lote_o_protocolo: 'Protocolo 4521',
      resultado: null,
      laboratorio: null,
      marca: 'Laboratorio Sur',
      estado: 'vigente',
      cargado_por: { rol: 'veterinario', matricula: 'MP 9999', provincia_matricula: 'Córdoba', matricula_verificada: true },
    });
    const anulado = e.registros.find((r) => r.id === 'r2')!;
    expect(anulado.estado).toBe('anulado');
    expect(anulado.anulacion).toMatchObject({ por: 'Ana Pérez', motivo: 'Caballo equivocado' });
    expect(anulado.cargado_por.matricula).toBeNull();
  });

  it('la matrícula es la del momento de firmar (foto de la auditoría), no la actual', () => {
    const base = entrada();
    const e = equinoExport(
      {
        ...base,
        // Después de firmar, la veterinaria borró su cuenta: la matrícula quedó vacía.
        registros: base.registros.map((r) => ({ ...r, recorder: { ...vet, name: 'Cuenta eliminada', vet_license_number: null } })),
        altas: new Map([['r1', {
          actor_name: 'Dra. Gómez', actor_role: 'veterinario', actor_vet_license: 'MP 9999',
          actor_vet_province: 'Córdoba', actor_vet_status: 'approved',
        }]]),
      },
      '2026-12-07',
    );
    expect(e.registros.find((r) => r.id === 'r1')!.cargado_por).toMatchObject({ nombre: 'Dra. Gómez', matricula: 'MP 9999' });
  });

  it('el estado sanitario ignora los anulados', () => {
    const e = equinoExport(entrada(), '2026-12-07');
    expect(e.estado_sanitario.find((f) => f.enfermedad === 'influenza')).toMatchObject({ estado: 'sin_datos', registro_id: null });
  });

  it('CSV: encabezado fijo, una fila por registro, comillas escapadas, BOM y CRLF', () => {
    const csv = libretaCsv(libretaExport([entrada()], { id: 'd1', name: 'Ana', role: 'propietario' }));
    expect(csv.startsWith('﻿')).toBe(true);
    const lineas = csv.slice(1).trimEnd().split('\r\n');
    expect(lineas[0]).toBe(COLUMNAS_CSV.map((c) => `"${c}"`).join(','));
    expect(lineas).toHaveLength(3);
    expect(lineas[1]).toContain('"Muestra, con ""comillas"""');
    for (const l of lineas.slice(1)) expect(l.split('","')).toHaveLength(COLUMNAS_CSV.length);
  });

  it('CSV: un caballo sin registros igual aparece, con las columnas completas', () => {
    const csv = libretaCsv(libretaExport([entrada({ registros: [] })], { id: 'd1', name: 'Ana', role: 'propietario' }));
    const lineas = csv.slice(1).trimEnd().split('\r\n');
    expect(lineas).toHaveLength(2);
    expect(lineas[1].split('","')).toHaveLength(COLUMNAS_CSV.length);
  });

  it('1.1.0: resultado, laboratorio y protocolo propios, CUIT del firmante y del titular', () => {
    const base = entrada();
    const e = equinoExport(
      {
        ...base,
        horse: { ...base.horse, owner: { id: 'd1', name: 'Ana Pérez', cuit: '27123456780' } },
        caballeriza: { ...base.caballeriza!, titular_cuit: '30719638941' },
        registros: [{
          ...base.registros[0], brand: null, batch: null,
          result: 'negativo', laboratory: 'Lab. Central', protocol_number: 'P-77',
        }],
        altas: new Map([['r1', {
          actor_name: 'Dra. Gómez', actor_role: 'veterinario', actor_vet_license: 'MP 9999',
          actor_vet_province: 'Córdoba', actor_vet_status: 'approved', actor_cuit: '20123456786',
        }]]),
      },
      '2026-12-07',
    );
    expect(e.registros[0]).toMatchObject({
      resultado: 'negativo',
      laboratorio: 'Lab. Central',
      protocolo: 'P-77',
      marca: null,
      lote: null,
      // Lectores de 1.0.0: el campo combinado trae el laboratorio y el protocolo.
      laboratorio_o_marca: 'Lab. Central',
      lote_o_protocolo: 'P-77',
      cargado_por: { cuit: '20123456786' },
    });
    expect(e.propietario).toEqual({ id: 'd1', nombre: 'Ana Pérez', cuit: '27123456780' });
    // El RENSPA es de la caballeriza: el titular es su dueño.
    expect(e.radicacion.titular_cuit).toBe('30719638941');
    const conRenspaPropio = equinoExport(
      { ...base, horse: { ...base.horse, renspa: '01.001.0.00001/00', owner: { id: 'd1', name: 'Ana', cuit: '27123456780' } } },
      '2026-12-07',
    );
    expect(conRenspaPropio.radicacion.titular_cuit).toBe('27123456780');
    expect(VERSION_ESQUEMA).toBe('1.1.0');
  });

  it('CSV 1.1.0: las columnas nuevas van al final, las de 1.0.0 no se corren', () => {
    expect(COLUMNAS_CSV.slice(0, 28)).toEqual([
      'version_esquema', 'equino_id', 'equino_nombre', 'microchip', 'renspa', 'renspa_origen',
      'propietario', 'tenedor', 'caballeriza',
      'registro_id', 'tipo', 'enfermedades', 'nombre', 'fecha', 'vencimiento', 'resultado',
      'laboratorio_o_marca', 'lote_o_protocolo', 'observaciones',
      'cargado_por', 'rol', 'matricula', 'provincia_matricula', 'matricula_verificada', 'cargado_en',
      'estado', 'anulado_en', 'motivo_anulacion',
    ]);
    expect(COLUMNAS_CSV.slice(28)).toEqual([
      'laboratorio', 'marca', 'protocolo', 'lote', 'cuit_firmante', 'propietario_cuit', 'titular_renspa_cuit',
    ]);
  });
});
