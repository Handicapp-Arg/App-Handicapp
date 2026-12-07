import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MedicalController } from './medical.controller';
import { MedicalService } from './medical.service';
import { MedicalRecord } from './medical-record.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { HorseDocument } from '../horses/horse-document.entity';
import { IaModule } from '../ia/ia.module';
import { LibretaFotoController } from './libreta-foto.controller';
import { PlansModule } from '../plans/plans.module';
import { CommonModule } from '../common/common.module';
import { LibretaExportController } from './libreta-export.controller';
import { LibretaExportService } from './libreta-export.service';

@Module({
  imports: [TypeOrmModule.forFeature([MedicalRecord, Horse, HorseUser, HorseDocument]), PlansModule, CommonModule, IaModule],
  controllers: [LibretaFotoController, MedicalController, LibretaExportController],
  providers: [MedicalService, LibretaExportService],

})
export class MedicalModule {}
