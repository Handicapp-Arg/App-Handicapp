import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IaService } from './ia.service';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';

@ApiTags('ia')
@ApiBearerAuth()
@Controller('ia')
@UseGuards(AuthGuard('jwt'))
export class IaController {
  constructor(private readonly ia: IaService) {}

  /**
   * ¿Está la lectura por foto? Sin clave configurada devuelve
   * `{ disponible: false }` y la UI esconde la función (nunca un error).
   */
  @Get('estado')
  estado(@GetUser() user: User) {
    return this.ia.estado(user.id);
  }
}
