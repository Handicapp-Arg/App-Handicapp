import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MedicalController } from './medical.controller';
import { MedicalService } from './medical.service';
import { MedicalRecord } from './medical-record.entity';
import { MedicalRecordAudit } from './medical-record-audit.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { PlansModule } from '../plans/plans.module';

@Module({
  imports: [TypeOrmModule.forFeature([MedicalRecord, MedicalRecordAudit, Horse, HorseUser]), PlansModule],
  controllers: [MedicalController],
  providers: [MedicalService],
})
export class MedicalModule {}
