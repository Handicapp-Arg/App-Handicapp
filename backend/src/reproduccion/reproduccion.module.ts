import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReproduccionController } from './reproduccion.controller';
import { ReproduccionService } from './reproduccion.service';
import { ReproduccionAvisosService } from './reproduccion-avisos.service';
import {
  BreedingSeason,
  Foaling,
  PregnancyCheck,
  ReproductiveProfile,
  ReproductiveService,
} from './entidades';

/** Haras: plantel, temporadas, servicios, controles y partos (docs/HARAS.md). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ReproductiveProfile,
      ReproductiveService,
      PregnancyCheck,
      Foaling,
      BreedingSeason,
      Horse,
      User,
    ]),
    NotificationsModule,
  ],
  controllers: [ReproduccionController],
  providers: [ReproduccionService, ReproduccionAvisosService],
  exports: [ReproduccionService],
})
export class ReproduccionModule {}
