import { SetMetadata } from '@nestjs/common';
import type { AccionBase, RecursoBase } from '../permisos';

export const PERMISSION_KEY = 'permission';

export interface PermissionMeta {
  resource: RecursoBase;
  action: AccionBase;
}

export const RequirePermission = (resource: RecursoBase, action: AccionBase) =>
  SetMetadata(PERMISSION_KEY, { resource, action } as PermissionMeta);
