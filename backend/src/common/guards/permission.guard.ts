import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  PERMISSION_KEY,
  PermissionMeta,
} from '../decorators/require-permission.decorator';
import { tienePermisoBase } from '../permisos';

/**
 * Primer filtro de los endpoints de caballos y eventos: el permiso base del
 * rol (`PERMISOS_BASE` en `common/permisos.ts`, espejo de packages/shared).
 * Es grueso a propósito: después cada servicio aplica la regla del caballo.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const meta = this.reflector.getAllAndOverride<PermissionMeta>(
      PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!meta) return true;

    const { user } = context.switchToHttp().getRequest();
    if (!user) throw new ForbiddenException();

    if (!tienePermisoBase(user.role, meta.resource, meta.action)) {
      throw new ForbiddenException(
        `No tenés permiso para ${meta.action} en ${meta.resource}`,
      );
    }

    return true;
  }
}
