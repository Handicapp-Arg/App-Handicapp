import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { map, Observable } from 'rxjs';
import { User, perfilPublico } from '../../auth/user.entity';

/**
 * Para endpoints que ve cualquier usuario logueado (muro, remates): recorre la
 * respuesta y reemplaza cada entidad User por su perfil público, así no viajan
 * email ni teléfono de terceros aunque la query haya traído la relación entera.
 */
@Injectable()
export class PerfilPublicoInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((data) => sanear(data, new WeakSet())));
  }
}

function sanear(valor: unknown, vistos: WeakSet<object>): unknown {
  if (valor === null || typeof valor !== 'object') return valor;
  if (valor instanceof Date || Buffer.isBuffer(valor)) return valor;
  if (valor instanceof User) return perfilPublico(valor);
  if (vistos.has(valor)) return valor;
  vistos.add(valor);
  if (Array.isArray(valor)) return valor.map((v) => sanear(v, vistos));
  for (const k of Object.keys(valor)) {
    (valor as Record<string, unknown>)[k] = sanear((valor as Record<string, unknown>)[k], vistos);
  }
  return valor;
}
