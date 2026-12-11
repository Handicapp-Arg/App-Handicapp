import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  accedePorOrganizacion,
  assertAccesoCaballo,
  assertPuedeCargarMedico,
  condicionAccesoCaballo,
  enEstablecimientoAjeno,
  puedeCargarMedico,
  puedeModificarRegistroMedico,
  puedeTildarRutina,
  puedeVerFinanzas,
} from './acceso-caballo';

/** Manager falso: la primera consulta devuelve los roles, la de organizaciones el estado. */
function managerCon(
  fila: { rol_caballo?: string | null; rol_org?: string | null },
  estadoOrg = 'active',
) {
  const query = jest.fn((sql: string) =>
    Promise.resolve(
      sql.includes('SELECT status FROM organizations')
        ? [{ status: estadoOrg }]
        : [
            {
              rol_caballo: fila.rol_caballo ?? null,
              rol_org: fila.rol_org ?? null,
            },
          ],
    ),
  );
  return { query } as unknown as EntityManager & { query: jest.Mock };
}

const caballo = {
  id: 'h1',
  owner_id: 'dueno',
  establishment_id: 'haras',
  organization_id: 'org1',
};

describe('assertAccesoCaballo', () => {
  it('el dueño y el admin entran sin consultar nada', async () => {
    const m = managerCon({});
    await expect(
      assertAccesoCaballo(m, caballo, { id: 'dueno', role: 'propietario' }),
    ).resolves.toBeUndefined();
    await expect(
      assertAccesoCaballo(m, caballo, { id: 'x', role: 'admin' }),
    ).resolves.toBeUndefined();
    expect(m.query).not.toHaveBeenCalled();
  });

  it('el establecimiento donde está el caballo entra', async () => {
    await expect(
      assertAccesoCaballo(managerCon({}), caballo, {
        id: 'haras',
        role: 'establecimiento',
      }),
    ).resolves.toBeUndefined();
  });

  it('un jinete asignado entra; uno de la caballeriza sin asignar, no', async () => {
    await expect(
      assertAccesoCaballo(
        managerCon({ rol_caballo: 'assignee', rol_org: 'jinete' }),
        caballo,
        { id: 'j', role: 'jinete' },
      ),
    ).resolves.toBeUndefined();
    await expect(
      assertAccesoCaballo(managerCon({ rol_org: 'jinete' }), caballo, {
        id: 'j',
        role: 'jinete',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un peón de la caballeriza sin asignar no entra', async () => {
    await expect(
      assertAccesoCaballo(managerCon({ rol_org: 'peon' }), caballo, {
        id: 'p',
        role: 'peon',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el veterinario solo ve los caballos que le asignaron, no la caballeriza entera', async () => {
    await expect(
      assertAccesoCaballo(managerCon({ rol_caballo: 'vet' }), caballo, {
        id: 'v',
        role: 'veterinario',
      }),
    ).resolves.toBeUndefined();
    await expect(
      assertAccesoCaballo(managerCon({ rol_org: 'vet' }), caballo, {
        id: 'v',
        role: 'veterinario',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un propietario invitado a la caballeriza no ve los caballos de otros dueños', async () => {
    await expect(
      assertAccesoCaballo(managerCon({ rol_org: 'owner_role' }), caballo, {
        id: 'otro',
        role: 'propietario',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el encargado de la caballeriza ve todos sus caballos', async () => {
    await expect(
      assertAccesoCaballo(managerCon({ rol_org: 'encargado' }), caballo, {
        id: 'e',
        role: 'encargado',
      }),
    ).resolves.toBeUndefined();
  });

  it('el dueño anterior (prev_owner) ya no entra después de vender', async () => {
    await expect(
      assertAccesoCaballo(managerCon({ rol_caballo: 'prev_owner' }), caballo, {
        id: 'viejo',
        role: 'propietario',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el staff de una caballeriza suspendida no entra', async () => {
    await expect(
      assertAccesoCaballo(
        managerCon({ rol_org: 'staff' }, 'suspended'),
        caballo,
        { id: 's', role: 'establecimiento' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un extraño no entra', async () => {
    await expect(
      assertAccesoCaballo(managerCon({}), caballo, {
        id: 'z',
        role: 'propietario',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('dueño de la organización', () => {
  it('cuenta como admin de su caballeriza aunque no figure en organization_members', async () => {
    // La consulta resuelve rol_org = 'admin' por organizations.owner_id.
    const m = managerCon({ rol_org: 'admin' });
    await expect(
      assertAccesoCaballo(
        m,
        { ...caballo, establishment_id: null },
        { id: 'duenoOrg', role: 'establecimiento' },
      ),
    ).resolves.toBeUndefined();
    const sql = (m.query.mock.calls[0] as [string])[0];
    expect(sql).toContain('o.owner_id = $2');
  });

  it('en los listados también: la condición SQL incluye las organizaciones que posee', () => {
    const { sql } = condicionAccesoCaballo('horse', {
      id: 'u',
      role: 'establecimiento',
    });
    expect(sql).toContain('acc_o.owner_id = :accUid');
  });

  it('jinete y peón no heredan nada por ser dueños (no aplica a su rol)', () => {
    const { sql } = condicionAccesoCaballo('horse', {
      id: 'u',
      role: 'jinete',
    });
    expect(sql).not.toContain('organizations');
  });
});

describe('condicionAccesoCaballo', () => {
  it('jinete, peón y veterinario no heredan los caballos de la organización', () => {
    for (const role of ['jinete', 'peon', 'veterinario']) {
      const { sql } = condicionAccesoCaballo('horse', { id: 'u', role });
      expect(sql).not.toContain('organization_members');
      expect(sql).toContain("acc_hu.role <> 'prev_owner'");
    }
  });

  it('el encargado sí, pero solo por roles de gestión', () => {
    const { sql, params } = condicionAccesoCaballo('horse', {
      id: 'u',
      role: 'encargado',
    });
    expect(sql).toContain('organization_members');
    expect(params.accRolesOrg).toEqual(['admin', 'staff', 'encargado']);
  });

  it('va entre paréntesis para no mezclarse con otros filtros', () => {
    const { sql } = condicionAccesoCaballo('horse', {
      id: 'u',
      role: 'propietario',
    });
    expect(sql.startsWith('(')).toBe(true);
    expect(sql.endsWith(')')).toBe(true);
  });
});

describe('reglas sueltas', () => {
  it('accedePorOrganizacion', () => {
    expect(accedePorOrganizacion('encargado', 'encargado')).toBe(true);
    expect(accedePorOrganizacion('establecimiento', 'admin')).toBe(true);
    expect(accedePorOrganizacion('jinete', 'admin')).toBe(false);
    expect(accedePorOrganizacion('propietario', 'owner_role')).toBe(false);
    expect(accedePorOrganizacion('propietario', null)).toBe(false);
  });

  it('puedeVerFinanzas: solo propietario, establecimiento y admin', () => {
    for (const role of ['propietario', 'establecimiento', 'admin']) {
      expect(puedeVerFinanzas({ role })).toBe(true);
    }
    for (const role of ['veterinario', 'encargado', 'jinete', 'peon', 'inventado']) {
      expect(puedeVerFinanzas({ role })).toBe(false);
    }
  });
});

describe('historial médico y rutina por caballo', () => {
  // Manager que responde si el caballo tiene veterinario y quién es dueño de su organización.
  const m = (o: { conVet?: boolean; orgOwner?: string } = {}) =>
    ({
      query: jest.fn((sql: string) =>
        Promise.resolve(
          sql.includes("role = 'vet'")
            ? (o.conVet ? [{ x: 1 }] : [])
            : [{ owner_id: o.orgOwner ?? 'otro' }],
        ),
      ),
    }) as unknown as EntityManager;
  const h = { id: 'h1', owner_id: 'dueno', establishment_id: null, organization_id: null };

  it('cargan veterinario, establecimiento y admin; encargado, jinete y peón no', async () => {
    for (const role of ['veterinario', 'establecimiento', 'admin']) {
      await expect(puedeCargarMedico(m({ conVet: true }), h, { role })).resolves.toBe(true);
    }
    for (const role of ['encargado', 'jinete', 'peon']) {
      await expect(puedeCargarMedico(m(), h, { role })).resolves.toBe(false);
      await expect(assertPuedeCargarMedico(m(), h, { role })).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('el propietario carga solo si el caballo no tiene veterinario asignado', async () => {
    await expect(puedeCargarMedico(m({ conVet: false }), h, { role: 'propietario' })).resolves.toBe(true);
    await expect(puedeCargarMedico(m({ conVet: true }), h, { role: 'propietario' })).resolves.toBe(false);
    await expect(
      assertPuedeCargarMedico(m({ conVet: true }), h, { role: 'propietario' }),
    ).rejects.toThrow('veterinario asignado');
  });

  it('modificar un registro o un evento de salud', async () => {
    const dueno = { id: 'dueno', role: 'propietario' };
    await expect(puedeModificarRegistroMedico(m({ conVet: false }), h, dueno, 'vet')).resolves.toBe(true);
    await expect(puedeModificarRegistroMedico(m({ conVet: true }), h, dueno, 'dueno')).resolves.toBe(false);
    const vet = { id: 'vet', role: 'veterinario' };
    await expect(puedeModificarRegistroMedico(m({ conVet: true }), h, vet, 'vet')).resolves.toBe(true);
    await expect(puedeModificarRegistroMedico(m({ conVet: true }), h, vet, 'otro')).resolves.toBe(false);
    const enc = { id: 'enc', role: 'encargado' };
    await expect(puedeModificarRegistroMedico(m(), h, enc, 'enc')).resolves.toBe(false);
    await expect(puedeModificarRegistroMedico(m(), h, { id: 'a', role: 'admin' }, 'otro')).resolves.toBe(true);
  });

  it('enEstablecimientoAjeno: establecimiento u organización de otro', async () => {
    await expect(enEstablecimientoAjeno(m(), h, 'dueno')).resolves.toBe(false);
    await expect(enEstablecimientoAjeno(m(), { ...h, establishment_id: 'haras' }, 'dueno')).resolves.toBe(true);
    await expect(enEstablecimientoAjeno(m(), { ...h, establishment_id: 'dueno' }, 'dueno')).resolves.toBe(false);
    await expect(
      enEstablecimientoAjeno(m({ orgOwner: 'haras' }), { ...h, organization_id: 'o1' }, 'dueno'),
    ).resolves.toBe(true);
    await expect(
      enEstablecimientoAjeno(m({ orgOwner: 'dueno' }), { ...h, organization_id: 'o1' }, 'dueno'),
    ).resolves.toBe(false);
  });

  it('rutina: el propietario tilda solo si tiene el caballo por su cuenta', async () => {
    const dueno = { id: 'dueno', role: 'propietario' };
    await expect(puedeTildarRutina(m(), h, dueno)).resolves.toBe(true);
    await expect(puedeTildarRutina(m(), { ...h, establishment_id: 'haras' }, dueno)).resolves.toBe(false);
    await expect(puedeTildarRutina(m(), { ...h, establishment_id: 'haras' }, { id: 'p', role: 'peon' })).resolves.toBe(true);
    await expect(puedeTildarRutina(m(), h, { id: 'v', role: 'veterinario' })).resolves.toBe(false);
  });
});
