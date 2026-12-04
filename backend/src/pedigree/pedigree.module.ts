import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PedigreeController } from './pedigree.controller';
import { PedigreeService } from './pedigree.service';
import { Pedigree, PedigreeValidation, PedigreeDocument } from './entities/pedigree.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Pedigree, PedigreeValidation, PedigreeDocument, Horse, HorseUser]),
  ],
  controllers: [PedigreeController],
  providers: [PedigreeService],
  exports: [PedigreeService],
})
export class PedigreeModule {}
