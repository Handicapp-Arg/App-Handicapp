import {
  Controller, Get, Post, Patch, Delete, Res,
  Param, Body, UseGuards, ValidationPipe, HttpCode, HttpStatus, ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { BillingService } from './billing.service';
import { CreateBillDto } from './dto/create-bill.dto';
import { BulkBillDto } from './dto/bulk-bill.dto';
import { PayBillDto } from './dto/pay-bill.dto';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';

@ApiTags('billing')
@ApiBearerAuth()
@Controller('billing')
@UseGuards(AuthGuard('jwt'))
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get()
  findAll(@GetUser() user: User) {
    return this.billingService.findByUser(user);
  }

  @Post()
  create(@Body(ValidationPipe) dto: CreateBillDto, @GetUser() user: User) {
    return this.billingService.create(dto, user);
  }

  /**
   * Emisión masiva: una factura por caballo (lista o todos los del
   * establecimiento), a nombre de su dueño y ya enviada.
   */
  @Post('bulk')
  createBulk(@Body(ValidationPipe) dto: BulkBillDto, @GetUser() user: User) {
    return this.billingService.createBulk(dto, user);
  }

  /** Establecimiento/admin: todos los propietarios facturados, con su saldo. */
  @Get('cuentas-corrientes')
  cuentasCorrientes(@GetUser() user: User) {
    return this.billingService.cuentasCorrientes(user);
  }

  /** La cuenta corriente del propio propietario. */
  @Get('cuenta-corriente')
  miCuentaCorriente(@GetUser() user: User) {
    return this.billingService.cuentaCorriente(user.id, user);
  }

  /** Establecimiento/admin: movimientos y saldo de un propietario. */
  @Get('cuenta-corriente/:ownerId')
  cuentaCorriente(@Param('ownerId', ParseUUIDPipe) ownerId: string, @GetUser() user: User) {
    return this.billingService.cuentaCorriente(ownerId, user);
  }

  /** Marca la factura pagada (o desmarca el pago con `paid: false`). */
  @Patch(':id/pay')
  pay(@Param('id') id: string, @Body(ValidationPipe) dto: PayBillDto, @GetUser() user: User) {
    return this.billingService.pay(id, dto, user);
  }

  /** El establecimiento da por resuelta una observación del propietario. */
  @Patch(':id/resolve')
  resolve(@Param('id') id: string, @GetUser() user: User) {
    return this.billingService.resolve(id, user);
  }

  @Patch(':id/send')
  send(@Param('id') id: string, @GetUser() user: User) {
    return this.billingService.send(id, user);
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string, @GetUser() user: User) {
    return this.billingService.approve(id, user);
  }

  @Patch(':id/dispute')
  dispute(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @GetUser() user: User,
  ) {
    return this.billingService.dispute(id, reason, user);
  }

  @Get(':id/pdf')
  async downloadPdf(
    @Param('id') id: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { pdf, filename } = await this.billingService.generatePdf(id, user);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.from(pdf));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @GetUser() user: User) {
    return this.billingService.remove(id, user);
  }
}
