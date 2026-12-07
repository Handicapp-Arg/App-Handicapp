import type { Logger } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../auth/user.entity';
import { Organization } from '../organizations/organization.entity';
import { OrganizationMember } from '../organizations/organization-member.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { Pedigree } from '../pedigree/entities/pedigree.entity';
import { generateUniqueJoinCode } from '../organizations/join-code.util';
import { diaEnZona, sumarDiasISO } from '../common/fechas';
import { estadoServicio } from './ciclo';
import { Foaling, PregnancyCheck, ReproductiveProfile, ReproductiveService } from './entidades';

/**
 * Haras de demostración para probar el módulo reproductivo en local. Lo llama
 * el seed de desarrollo (nunca en producción, ver DevSeedService). Idempotente:
 * si el haras demo ya tiene plantel, no hace nada.
 *
 *  - haras@handicapp.com: "Haras La Esperanza" (org_type haras).
 *  - Lord Pampa: padrillo propio, ofrece servicios.
 *  - Bruma (propia): parió a Cometa hace 50 días y volvió a servirse hace 12
 *    (le toca el primer control en unos días).
 *  - Aurora (propia): preñada, fecha probable de parto en 15 días.
 *  - Brisa (de María, cliente en pensión): inseminada con un padrillo de
 *    afuera hace 40 días, preñada con latido; falta la confirmación.
 *  - El veterinario de prueba atiende las tres yeguas.
 */
export async function sembrarHarasDemo(m: EntityManager, logger: Logger, password: string): Promise<void> {
  const users = m.getRepository(User);
  let duenio = await users.findOne({ where: { email: 'haras@handicapp.com' } });
  if (!duenio) {
    duenio = await users.save(
      users.create({
        email: 'haras@handicapp.com',
        name: 'Haras La Esperanza',
        role: 'establecimiento',
        password: await bcrypt.hash(password, 10),
        plan: 'pro',
      }),
    );
    logger.log('✓ Usuario creado: haras@handicapp.com (establecimiento, haras)');
  }

  const orgs = m.getRepository(Organization);
  let org = await orgs.findOne({ where: { owner_id: duenio.id } });
  if (!org) {
    org = await orgs.save(
      orgs.create({
        name: 'Haras La Esperanza',
        owner_id: duenio.id,
        plan: 'pro',
        status: 'active',
        org_type: 'haras',
        join_code: await generateUniqueJoinCode(async (code) => !!(await orgs.findOne({ where: { join_code: code } }))),
      }),
    );
  } else if (org.org_type !== 'haras') {
    org.org_type = 'haras';
    await orgs.save(org);
  }

  const perfiles = m.getRepository(ReproductiveProfile);
  const yaSembrado = await perfiles
    .createQueryBuilder('p')
    .where('p.organization_id = :o', { o: org.id })
    .getCount();
  if (yaSembrado) return;

  const maria = await users.findOne({ where: { email: 'propietario2@handicapp.com' } });
  const vet = await users.findOne({ where: { email: 'veterinario@handicapp.com' } });
  if (!maria) {
    logger.warn('Haras demo: falta propietario2@handicapp.com, se omite');
    return;
  }

  const miembros = m.getRepository(OrganizationMember);
  const sumar = async (user_id: string, role_in_org: OrganizationMember['role_in_org']) => {
    if (!(await miembros.findOne({ where: { organization_id: org!.id, user_id } }))) {
      await miembros.save(miembros.create({ organization_id: org!.id, user_id, role_in_org }));
    }
  };
  await sumar(duenio.id, 'admin');
  await sumar(maria.id, 'owner_role');
  if (vet) await sumar(vet.id, 'vet');

  const horses = m.getRepository(Horse);
  const hu = m.getRepository(HorseUser);
  const caballo = async (name: string, owner: User, sex: Horse['sex'], birth: string, color: string) => {
    const h = await horses.save(
      horses.create({
        name, owner_id: owner.id, establishment_id: duenio!.id, organization_id: org!.id,
        sex, birth_date: birth, color,
      }),
    );
    const filas = [hu.create({ horse_id: h.id, user_id: owner.id, role: 'owner', percentage: 100 })];
    if (owner.id !== duenio!.id) filas.push(hu.create({ horse_id: h.id, user_id: duenio!.id, role: 'access', percentage: null }));
    if (vet && sex === 'hembra') filas.push(hu.create({ horse_id: h.id, user_id: vet.id, role: 'vet', percentage: null }));
    await hu.save(filas);
    return h;
  };

  const lord = await caballo('Lord Pampa', duenio, 'macho', '2015-10-02', 'Alazán');
  const bruma = await caballo('Bruma', duenio, 'hembra', '2016-09-14', 'Zaina');
  const aurora = await caballo('Aurora', duenio, 'hembra', '2014-11-20', 'Tordilla');
  const brisa = await caballo('Brisa', maria, 'hembra', '2017-08-30', 'Colorada');

  await perfiles.save([
    perfiles.create({ horse_id: lord.id, organization_id: org.id, kind: 'padrillo', available_for_service: true, service_price: '1500', service_currency: 'USD', created_by: duenio.id }),
    perfiles.create({ horse_id: bruma.id, organization_id: org.id, kind: 'yegua', available_for_service: false, created_by: duenio.id }),
    perfiles.create({ horse_id: aurora.id, organization_id: org.id, kind: 'yegua', available_for_service: false, created_by: duenio.id }),
    perfiles.create({ horse_id: brisa.id, organization_id: org.id, kind: 'yegua', available_for_service: false, created_by: duenio.id }),
  ]);

  const hoy = diaEnZona(new Date());
  const servicios = m.getRepository(ReproductiveService);
  const controles = m.getRepository(PregnancyCheck);
  const partos = m.getRepository(Foaling);
  const vetNombre = vet?.name ?? 'Dr. Pablo Veterinario';

  const ciclo = async (
    mare: Horse,
    dias: number,
    extra: Partial<ReproductiveService>,
    ctrls: { dia: number; result: PregnancyCheck['result']; heartbeat?: boolean }[],
  ) => {
    const service_date = sumarDiasISO(hoy, -dias);
    const s = await servicios.save(
      servicios.create({
        organization_id: org!.id, mare_id: mare.id, stallion_id: lord.id, stallion_name: null,
        service_date, type: 'monta_natural', recipient_mare_id: null,
        vet_id: vet?.id ?? null, vet_name: vetNombre, notes: null, status: 'servida', agenda: [],
        created_by: duenio!.id, ...extra,
      }),
    );
    const filas = ctrls.map((c) =>
      controles.create({
        service_id: s.id, check_date: sumarDiasISO(service_date, c.dia), result: c.result,
        embryos: c.result === 'preñada' ? 1 : null, heartbeat: c.heartbeat ?? null,
        vet_id: vet?.id ?? null, vet_name: vetNombre, created_by: vet?.id ?? duenio!.id,
      }),
    );
    if (filas.length) await controles.save(filas);
    await servicios.update(s.id, { status: estadoServicio(filas) });
    return s;
  };

  // Bruma: ciclo anterior con parto (Cometa) y servicio nuevo.
  const anterior = await ciclo(bruma, 390, {}, [
    { dia: 15, result: 'preñada' }, { dia: 28, result: 'preñada', heartbeat: true }, { dia: 45, result: 'preñada', heartbeat: true },
  ]);
  const nacio = sumarDiasISO(hoy, -50);
  const cometa = await horses.save(
    horses.create({
      name: 'Cometa', owner_id: duenio.id, establishment_id: duenio.id, organization_id: org.id,
      sex: 'macho', birth_date: nacio, color: 'Zaino',
    }),
  );
  await hu.save(hu.create({ horse_id: cometa.id, user_id: duenio.id, role: 'owner', percentage: 100 }));
  await m.getRepository(Pedigree).save(
    m.getRepository(Pedigree).create({ horse_id: cometa.id, dam_id: bruma.id, dam_name: 'Bruma', sire_id: lord.id, sire_name: 'Lord Pampa' }),
  );
  await partos.save(
    partos.create({ service_id: anterior.id, foaling_date: nacio, result: 'vivo', sex: 'macho', color: 'Zaino', foal_id: cometa.id, created_by: duenio.id }),
  );
  await servicios.update(anterior.id, { status: 'parida' });

  await ciclo(bruma, 12, {}, []);
  await ciclo(aurora, 325, {}, [
    { dia: 15, result: 'preñada' }, { dia: 29, result: 'preñada', heartbeat: true }, { dia: 46, result: 'preñada', heartbeat: true },
  ]);
  await ciclo(brisa, 40, { stallion_id: null, stallion_name: 'Catcher (semen de afuera)', type: 'ia_refrigerado' }, [
    { dia: 15, result: 'preñada' }, { dia: 28, result: 'preñada', heartbeat: true },
  ]);

  logger.log('✓ Haras demo: Haras La Esperanza con 1 padrillo, 3 yeguas y 1 potrillo (haras@handicapp.com)');
}
