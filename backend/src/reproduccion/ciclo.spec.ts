import {
  controlesSugeridos,
  estadoServicio,
  estadoYegua,
  fechaProbableParto,
  proximoControl,
  resumenTemporada,
  temporadaPorDefecto,
  temporadaVigente,
  ventanaParto,
} from './ciclo';

describe('ciclo reproductivo', () => {
  it('fecha probable de parto: servicio + 340 días, ventana 320-360', () => {
    expect(fechaProbableParto('2026-10-01')).toBe('2027-09-06');
    expect(ventanaParto('2026-10-01')).toEqual({ desde: '2027-08-17', hasta: '2027-09-26' });
  });

  it('estado del servicio: manda el parto; si no, el último control por fecha', () => {
    expect(estadoServicio([])).toBe('servida');
    expect(
      estadoServicio([
        { check_date: '2026-10-30', result: 'vacia' },
        { check_date: '2026-10-15', result: 'preñada' },
      ]),
    ).toBe('vacia');
    expect(estadoServicio([{ check_date: '2026-10-15', result: 'dudosa' }])).toBe('en_control');
    expect(estadoServicio([{ check_date: '2026-10-15', result: 'reabsorcion' }])).toBe('perdida');
    expect(estadoServicio([{ check_date: '2026-10-15', result: 'preñada' }], { foaling_date: '2027-09-01', result: 'vivo' })).toBe('parida');
    expect(estadoServicio([], { foaling_date: '2027-03-01', result: 'aborto' })).toBe('aborto');
  });

  it('controles sugeridos: 15, 28 y 45 días; un control cercano cuenta como hecho', () => {
    const s = controlesSugeridos('2026-10-01', [{ check_date: '2026-10-15', result: 'preñada' }], 'preñada', '2026-10-20');
    expect(s.map((x) => [x.clave, x.fecha, x.hecho])).toEqual([
      ['c15', '2026-10-16', true],
      ['c28', '2026-10-29', false],
      ['c45', '2026-11-15', false],
    ]);
    expect(proximoControl(s)?.clave).toBe('c28');
  });

  it('un control sugerido pasado de su ventana queda vencido', () => {
    const s = controlesSugeridos('2026-10-01', [], 'servida', '2026-10-20');
    expect(s[0].vencido).toBe(true);
    expect(s[1].vencido).toBe(false);
  });

  it('ciclo cerrado: solo quedan los controles hechos', () => {
    const s = controlesSugeridos('2026-10-01', [{ check_date: '2026-10-16', result: 'vacia' }], 'vacia', '2026-11-20');
    expect(s.map((x) => x.clave)).toEqual(['c15']);
    expect(proximoControl(s)).toBeNull();
  });

  it('estado de la yegua', () => {
    expect(estadoYegua(null, '2026-12-01')).toBe('sin_servicio');
    expect(estadoYegua({ service_date: '2026-11-20', status: 'servida' }, '2026-12-01')).toBe('servida');
    expect(estadoYegua({ service_date: '2026-10-01', status: 'preñada' }, '2026-12-01')).toBe('preñada');
    // Faltan 30 días o menos para la fecha probable: próxima a parir.
    expect(estadoYegua({ service_date: '2026-01-05', status: 'preñada' }, '2026-12-01')).toBe('proxima_a_parir');
    expect(estadoYegua({ service_date: '2025-10-01', status: 'parida', foaling_date: '2026-09-10' }, '2026-10-01')).toBe('con_cria');
    expect(estadoYegua({ service_date: '2025-10-01', status: 'parida', foaling_date: '2026-01-10' }, '2026-10-01')).toBe('vacia');
    expect(estadoYegua({ service_date: '2026-10-01', status: 'vacia' }, '2026-12-01')).toBe('vacia');
  });

  it('temporada por defecto: 1-sep a 31-ene; fuera de temporada, la última', () => {
    expect(temporadaPorDefecto('2026-12-07')).toMatchObject({ desde: '2026-09-01', hasta: '2027-01-31', nombre: 'Temporada 2026/27' });
    expect(temporadaPorDefecto('2027-01-15')).toMatchObject({ desde: '2026-09-01', hasta: '2027-01-31' });
    expect(temporadaPorDefecto('2027-05-01')).toMatchObject({ desde: '2026-09-01' });
  });

  it('una temporada cargada por el haras gana sobre la por defecto', () => {
    const cargadas = [{ name: 'Temporada larga', start_date: '2026-08-15', end_date: '2027-02-28' }];
    expect(temporadaVigente(cargadas, '2027-02-10')).toMatchObject({ nombre: 'Temporada larga', por_defecto: false });
    expect(temporadaVigente([], '2027-02-10')).toMatchObject({ por_defecto: true });
  });

  it('resumen de temporada: tasa de preñez sobre yeguas diagnosticadas', () => {
    const r = resumenTemporada([
      { mare_id: 'a', status: 'preñada', tuvo_preñez: true },
      { mare_id: 'b', status: 'vacia', tuvo_preñez: false },
      { mare_id: 'b', status: 'preñada', tuvo_preñez: true },
      { mare_id: 'c', status: 'servida', tuvo_preñez: false },
      { mare_id: 'd', status: 'parida', tuvo_preñez: true },
    ]);
    expect(r).toEqual({
      servicios: 5,
      yeguas_servidas: 4,
      preñeces: 3,
      diagnosticadas: 3,
      tasa_preñez: 100,
      nacimientos: 1,
    });
    expect(resumenTemporada([]).tasa_preñez).toBeNull();
  });
});
