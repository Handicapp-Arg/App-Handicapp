import { types as pgTypes } from 'pg';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { User } from '../auth/user.entity';
import { RefreshToken } from '../auth/refresh-token.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { HorseDocument } from '../horses/horse-document.entity';
import { WeightRecord } from '../horses/weight-record.entity';
import { ServiceAppointment } from '../agenda/service-appointment.entity';
import { DailyRoutine } from '../routines/daily-routine.entity';
import { ActivityPhoto } from '../activity-photos/activity-photo.entity';
import { Bill } from '../billing/bill.entity';
import { TrainingMetrics } from '../events/training-metrics.entity';
import { EventComment } from '../events/event-comment.entity';
import { HorseMovement } from '../horses/horse-movement.entity';
import { Contract } from '../contracts/contract.entity';
import { ShareToken } from '../horses/share-token.entity';
import { MedicalRecord } from '../medical/medical-record.entity';
import { MedicalRecordAudit } from '../medical/medical-record-audit.entity';
import { AuditEvent } from '../auditoria/audit-event.entity';
import { Event } from '../events/event.entity';
import { EventPhoto } from '../events/event-photo.entity';
import { Role } from '../roles/role.entity';
import { Notification } from '../notifications/notification.entity';
import { NotificationSetting } from '../notifications/notification-setting.entity';
import { CatalogItem } from '../catalog-items/catalog-item.entity';
import { BoardingRequest } from '../boarding-requests/boarding-request.entity';
import { Organization } from '../organizations/organization.entity';
import { OrganizationMember } from '../organizations/organization-member.entity';
import { OrganizationInvitation } from '../organizations/organization-invitation.entity';
import { OrganizationJoinRequest } from '../organizations/organization-join-request.entity';
import { Pedigree, PedigreeValidation, PedigreeDocument } from '../pedigree/entities/pedigree.entity';
import { HorseRecord } from '../horse-records/horse-record.entity';
import { HorseOwnershipClaim } from '../horse-records/horse-ownership-claim.entity';
import { Auction } from '../auctions/auction.entity';
import { AuctionBid } from '../auctions/auction-bid.entity';
import { AuctionWatch } from '../auctions/auction-watch.entity';
import { FeedPost } from '../feed/feed-post.entity';
import { FeedLike } from '../feed/feed-like.entity';
import { FeedComment } from '../feed/feed-comment.entity';
import { Plan } from '../plans/plan.entity';
import { Subscription } from '../payments/subscription.entity';
import { ReproductiveProfile, ReproductiveService, PregnancyCheck, Foaling, BreedingSeason } from '../reproduccion/entidades';
import { CierreRutinaYAvisos1764770000000 } from '../migrations/1764770000000-CierreRutinaYAvisos';
import { TokensValidAfter1764780000000 } from '../migrations/1764780000000-TokensValidAfter';
import { LibretaAnulacionYAuditoria1764790000000 } from '../migrations/1764790000000-LibretaAnulacionYAuditoria';
import { RegistroAuditoria1764800000000 } from '../migrations/1764800000000-RegistroAuditoria';
import { HarasReproduccion1764850000000 } from '../migrations/1764850000000-HarasReproduccion';
import { LibretaFoto1764900000000 } from '../migrations/1764900000000-LibretaFoto';
import { IaUso } from '../ia/ia-uso.entity';
import { LibretaCamposSenasa1764860000000 } from '../migrations/1764860000000-LibretaCamposSenasa';
import { AuditoriaEncadenada1764870000000 } from '../migrations/1764870000000-AuditoriaEncadenada';
import { NumeroCaballoCampoLote1765000000000 } from '../migrations/1765000000000-NumeroCaballoCampoLote';

// Fechas sin hora (columnas `date`, OID 1082) como texto YYYY-MM-DD, tal cual
// están en la base. Por defecto `pg` las convierte en un Date a la medianoche
// del servidor (UTC) y el JSON viajaba como "2026-09-01T00:00:00.000Z": en
// Argentina eso es el 31 de agosto a las 21, y las consultas crudas (gastos,
// listados de establecimiento) mostraban un día menos. Las entidades ya las
// devolvían como texto; con esto, las consultas crudas también.
pgTypes.setTypeParser(1082, (v: string) => v);

export const typeOrmConfig = (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'handicapp',
  entities: [User, RefreshToken, Horse, HorseUser, HorseDocument, HorseMovement, WeightRecord, ServiceAppointment, DailyRoutine, ActivityPhoto, Bill, TrainingMetrics, EventComment, Contract, ShareToken, MedicalRecord, MedicalRecordAudit, AuditEvent, Event, EventPhoto, Role, Notification, NotificationSetting, CatalogItem, BoardingRequest, Organization, OrganizationMember, OrganizationInvitation, OrganizationJoinRequest, Pedigree, PedigreeValidation, PedigreeDocument, HorseRecord, HorseOwnershipClaim, Auction, AuctionBid, AuctionWatch, FeedPost, FeedLike, FeedComment, Plan, Subscription, ReproductiveProfile, ReproductiveService, PregnancyCheck, Foaling, BreedingSeason, IaUso],
  synchronize: true,
  // Migraciones de datos (limpiezas, índices parciales). TypeORM las corre
  // ANTES de synchronize: cada una tiene que agregar sus propias columnas.
  // Se listan a mano (no por glob) para no levantar .d.ts ni .map de dist.
  migrations: [CierreRutinaYAvisos1764770000000, TokensValidAfter1764780000000, LibretaAnulacionYAuditoria1764790000000, RegistroAuditoria1764800000000, HarasReproduccion1764850000000, LibretaCamposSenasa1764860000000, AuditoriaEncadenada1764870000000, LibretaFoto1764900000000, NumeroCaballoCampoLote1765000000000],
  migrationsRun: process.env.TYPEORM_MIGRATIONS_RUN !== 'false',
  logging: process.env.NODE_ENV !== 'production',
  dropSchema: false,

  // SSL: lo requieren las bases gestionadas (Render, etc.). Se desactiva con
  // DB_SSL=false para un Postgres local (mismo host), que no expone SSL.
  ssl:
    process.env.DB_SSL === 'false'
      ? false
      : process.env.NODE_ENV === 'production'
        ? { rejectUnauthorized: false }
        : false,
});