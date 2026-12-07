import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IaUso } from './ia-uso.entity';
import { IaService, proveedorDesdeEntorno } from './ia.service';
import { IaController } from './ia.controller';
import { PROVEEDOR_IA } from './proveedor-ia';

/**
 * IA con visión (docs/IA-LIBRETA-FOTO.md). El proveedor se elige por variables
 * de entorno; en los tests se reemplaza `PROVEEDOR_IA` por uno falso.
 */
@Module({
  imports: [TypeOrmModule.forFeature([IaUso])],
  controllers: [IaController],
  providers: [IaService, { provide: PROVEEDOR_IA, useFactory: () => proveedorDesdeEntorno() }],
  exports: [IaService],
})
export class IaModule {}
