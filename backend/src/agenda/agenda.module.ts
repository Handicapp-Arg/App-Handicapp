import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AgendaController } from './agenda.controller';
import { AgendaService } from './agenda.service';
import { ServiceAppointment } from './service-appointment.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { EmailModule } from '../email/email.module';
import { HorsesModule } from '../horses/horses.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ServiceAppointment, Horse, HorseUser]),
    NotificationsModule,
    EmailModule,
    // Para reusar la guarda de acceso a caballos en vez de copiarla.
    HorsesModule,
  ],
  controllers: [AgendaController],
  providers: [AgendaService],
})
export class AgendaModule {}
