import { SkipThrottle } from '@nestjs/throttler';
import {
  Controller, Post, Get, Body, UseGuards, HttpCode, Headers, Query, UnauthorizedException, ForbiddenException,
} from '@nestjs/common';
import { firmaMercadoPagoValida } from './firma-mercadopago';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';
import { cobrosActivos } from '../plans/plans.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // Inicia la suscripción a un plan pago → devuelve el link de MercadoPago.
  @Post('subscribe')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  subscribe(@GetUser() user: User, @Body('plan_id') planId: string) {
    if (!cobrosActivos()) throw new ForbiddenException('Los planes pagos todavía no están disponibles');
    return this.paymentsService.createSubscription(user, planId);
  }

  // Webhook de MercadoPago (PÚBLICO, sin auth). MP lo llama con las notificaciones.
  @Post('webhook')
  @SkipThrottle()
  @HttpCode(200)
  async webhook(
    @Body() body: any,
    @Headers('x-signature') xSignature: string | undefined,
    @Headers('x-request-id') xRequestId: string | undefined,
    @Query('data.id') queryDataId: string | undefined,
  ) {
    // Con MP_WEBHOOK_SECRET configurado, solo se procesan notificaciones
    // firmadas por MercadoPago. El service además re-consulta el estado en la
    // API de MP, así que un aviso falso nunca activa un plan; la firma evita
    // que cualquiera haga golpear la API de MP desde nuestro servidor.
    const secret = process.env.MP_WEBHOOK_SECRET;
    if (secret) {
      const aviso = body as { data?: { id?: string | number }; id?: string | number } | undefined;
      const dataId = queryDataId ?? aviso?.data?.id ?? aviso?.id;
      const ok = firmaMercadoPagoValida({
        xSignature, xRequestId, dataId: dataId != null ? String(dataId) : undefined, secret,
      });
      if (!ok) throw new UnauthorizedException('Firma inválida');
    }
    await this.paymentsService.handleWebhook(body);
    return { received: true };
  }

  @Get('subscriptions')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'))
  mySubs(@GetUser() user: User) {
    return this.paymentsService.mySubscriptions(user.id);
  }
}
