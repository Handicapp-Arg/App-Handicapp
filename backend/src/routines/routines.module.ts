import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  RoutinesController,
  RoutinesSupervisionController,
} from './routines.controller';
import { RoutinesService } from './routines.service';
import { DailyRoutine } from './daily-routine.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { HorsesModule } from '../horses/horses.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([DailyRoutine, Horse, HorseUser]),
    NotificationsModule,
    // assertAccess y el listado de caballos: el mismo criterio que la ficha.
    HorsesModule,
  ],
  controllers: [RoutinesController, RoutinesSupervisionController],
  providers: [RoutinesService],
})
export class RoutinesModule {}
