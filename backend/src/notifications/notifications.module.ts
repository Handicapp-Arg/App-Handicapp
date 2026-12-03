import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './notification.entity';
import { NotificationSetting } from './notification-setting.entity';
import { User } from '../auth/user.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { NotificationsService } from './notifications.service';
import { NotificationSettingsService } from './notification-settings.service';
import { NotificationsController } from './notifications.controller';
import { NotificationSettingsController } from './notification-settings.controller';
import { NotificationsGateway } from './notifications.gateway';
import { EventCreatedListener } from './listeners/event-created.listener';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { PushModule } from '../push/push.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, NotificationSetting, User, HorseUser]),
    // El JwtService sale de AuthModule (exporta JwtModule con JWT_SECRET): antes
    // había un segundo registro con un secreto de repuesto conocido.
    AuthModule,
    EmailModule,
    PushModule,
  ],
  controllers: [NotificationsController, NotificationSettingsController],
  providers: [
    NotificationsService,
    NotificationSettingsService,
    NotificationsGateway,
    EventCreatedListener,
  ],
  exports: [NotificationsService, NotificationSettingsService, NotificationsGateway],
})
export class NotificationsModule {}
