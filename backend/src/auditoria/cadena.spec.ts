import { createHash } from 'crypto';
import { VerificadorCadena, hashDe, textoCanonico, type FilaCadena } from './cadena';

function fila(p: Partial<FilaCadena>): FilaCadena {
  return {
    secuencia: '1',
    id: '00000000-0000-0000-0000-000000000001',
    created_at: '2026-12-07T13:19:29.325123Z',
    entity_type: 'registro_sanitario',
    entity_id: null,
    horse_id: null,
    organization_id: null,
    action: 'alta',
    actor_id: null,
    actor_name: 'Ñandú Pérez',
    actor_role: 'veterinario',
    actor_vet_license: 'MP 123',
    actor_vet_province: null,
    actor_vet_status: 'approved',
    actor_cuit: '20123456786',
    ip: null,
    platform: 'ios',
    user_agent: null,
    changes: '{"name": {"antes": null, "despues": "AIE"}}',
    detail: null,
    hash_anterior: null,
    hash: null,
    ...p,
  };
}

/** Arma una cadena válida de n filas. */
function cadena(n: number): FilaCadena[] {
  const out: FilaCadena[] = [];
  let previo: string | null = null;
  for (let i = 1; i <= n; i++) {
    const f = fila({ secuencia: String(i), id: `00000000-0000-0000-0000-00000000000${i}`, hash_anterior: previo });
    f.hash = hashDe(f);
    previo = f.hash;
    out.push(f);
  }
  return out;
}

describe('cadena de la auditoría', () => {
  it('el texto canónico es largo:valor por campo, ~ para null, y el largo cuenta caracteres', () => {
    const t = textoCanonico(fila({}));
    expect(t.startsWith('v1|1:1|36:00000000-0000-0000-0000-000000000001|27:2026-12-07T13:19:29.325123Z|18:registro_sanitario|~|~|~|4:alta|~|11:Ñandú Pérez|')).toBe(true);
    expect(t.endsWith('|~|~')).toBe(true); // detail null, hash_anterior null
    expect(hashDe(fila({}))).toBe(createHash('sha256').update(t, 'utf8').digest('hex'));
  });

  it('null y texto vacío no dan el mismo hash', () => {
    expect(hashDe(fila({ detail: null }))).not.toBe(hashDe(fila({ detail: '' })));
  });

  it('una cadena intacta verifica entera', () => {
    const v = new VerificadorCadena();
    cadena(5).forEach((f) => v.agregar(f));
    expect(v.ruptura).toBeNull();
    expect(v.verificadas).toBe(5);
  });

  it('detecta una fila modificada', () => {
    const filas = cadena(5);
    filas[2] = { ...filas[2], detail: 'cambiado a mano' };
    const v = new VerificadorCadena();
    filas.forEach((f) => v.agregar(f));
    expect(v.verificadas).toBe(2);
    expect(v.ruptura).toMatchObject({ secuencia: '3', motivo: expect.stringContaining('modificada') });
  });

  it('detecta una fila borrada', () => {
    const filas = cadena(5);
    filas.splice(1, 1);
    const v = new VerificadorCadena();
    filas.forEach((f) => v.agregar(f));
    expect(v.ruptura).toMatchObject({ secuencia: '3', motivo: expect.stringContaining('secuencia 2') });
  });

  it('detecta una fila recalculada que no sigue al hash anterior (cadena bifurcada)', () => {
    const filas = cadena(3);
    const falsa = { ...filas[2], hash_anterior: 'f'.repeat(64) };
    falsa.hash = hashDe(falsa);
    const v = new VerificadorCadena();
    [filas[0], filas[1], falsa].forEach((f) => v.agregar(f));
    expect(v.ruptura).toMatchObject({ secuencia: '3', motivo: expect.stringContaining('hash anterior') });
  });

  it('una fila sin encadenar es una ruptura', () => {
    const v = new VerificadorCadena();
    v.agregar(fila({ secuencia: null }));
    expect(v.ruptura?.motivo).toContain('sin encadenar');
  });
});
