import { Controller, Get } from '@nestjs/common';
import { RolesService } from './roles.service';

/**
 * Los roles son fijos (`ROLES_PLATAFORMA`, common/permisos.ts): cada uno tiene
 * reglas en el código, así que no se crean ni se borran desde la app. Este
 * listado lo usa el registro para ofrecer los roles públicos.
 */
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  findAll() {
    return this.rolesService.findAll();
  }
}
