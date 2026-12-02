import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { Event } from '../events/event.entity';
import { MedicalRecord } from '../medical/medical-record.entity';
import { DailyRoutine } from '../routines/daily-routine.entity';
import { ActivityPhoto } from '../activity-photos/activity-photo.entity';
import { TrainingMetrics } from '../events/training-metrics.entity';
import { ServiceAppointment } from '../agenda/service-appointment.entity';
import { Bill } from '../billing/bill.entity';
import { HorsesModule } from '../horses/horses.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Horse,
      Event,
      MedicalRecord,
      DailyRoutine,
      ActivityPhoto,
      TrainingMetrics,
      ServiceAppointment,
      Bill,
    ]),
    // Para que Hoy use el mismo listado y semáforo que la pantalla de caballos.
    HorsesModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
