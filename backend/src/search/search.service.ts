import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { Event } from '../events/event.entity';
import { MedicalRecord } from '../medical/medical-record.entity';
import { User } from '../auth/user.entity';
import { condicionAccesoCaballo, puedeVerFinanzas } from '../common/acceso-caballo';

@Injectable()
export class SearchService {
  constructor(
    @InjectRepository(Horse)
    private readonly horseRepo: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepo: Repository<HorseUser>,
    @InjectRepository(Event)
    private readonly eventRepo: Repository<Event>,
    @InjectRepository(MedicalRecord)
    private readonly medicalRepo: Repository<MedicalRecord>,
  ) {}

  async search(q: string, user: User) {
    const texto = typeof q === 'string' ? q.trim().slice(0, 100) : '';
    if (!texto) return { horses: [], events: [], medical: [] };
    const accessibleHorseIds = await this.getAccessibleHorseIds(user);
    if (!accessibleHorseIds.length) return { horses: [], events: [], medical: [] };
    const pattern = `%${texto}%`;

    const [horses, events, medical] = await Promise.all([
      this.horseRepo.createQueryBuilder('h')
        .leftJoinAndSelect('h.breed', 'breed')
        .leftJoinAndSelect('h.activity', 'activity')
        .where('h.id IN (:...ids)', { ids: accessibleHorseIds })
        .andWhere('(h.name ILIKE :p OR h.microchip ILIKE :p)', { p: pattern })
        .andWhere('h.deleted_at IS NULL')
        .take(10)
        .getMany(),

      accessibleHorseIds.length
        ? this.eventRepo.createQueryBuilder('e')
          .where('e.horse_id IN (:...ids)', { ids: accessibleHorseIds })
          .andWhere('e.description ILIKE :p', { p: pattern })
          .andWhere('e.deleted_at IS NULL')
          // Jinete y peón no ven gastos, tampoco buscándolos.
          .andWhere(puedeVerFinanzas(user) ? '1 = 1' : "e.type <> 'gasto'")
          .orderBy('e.date', 'DESC')
          .take(10)
          .getMany()
        : Promise.resolve([]),

      accessibleHorseIds.length
        ? this.medicalRepo.createQueryBuilder('m')
          .where('m.horse_id IN (:...ids)', { ids: accessibleHorseIds })
          .andWhere('m.voided_at IS NULL')
          .andWhere('(m.name ILIKE :p OR m.notes ILIKE :p OR m.brand ILIKE :p)', { p: pattern })
          .orderBy('m.date', 'DESC')
          .take(10)
          .getMany()
        : Promise.resolve([]),
    ]);

    return {
      horses: horses.map((h) => ({
        id: h.id, name: h.name, breed: h.breed?.name ?? null, activity: h.activity?.name ?? null, image_url: h.image_url,
      })),
      events: events.map((e) => ({
        id: e.id, horse_id: e.horse_id, type: e.type, description: e.description, date: e.date,
      })),
      medical: medical.map((m) => ({
        id: m.id, horse_id: m.horse_id, type: m.type, name: m.name, date: m.date, next_due: m.next_due,
      })),
    };
  }

  /** Caballos que el usuario puede abrir: la regla única de common/acceso-caballo.ts. */
  private async getAccessibleHorseIds(user: User): Promise<string[]> {
    const acceso = condicionAccesoCaballo('h', user);
    const horses = await this.horseRepo
      .createQueryBuilder('h')
      .select('h.id', 'id')
      .where(acceso.sql, acceso.params)
      .getRawMany<{ id: string }>();
    return horses.map((h) => h.id);
  }
}
