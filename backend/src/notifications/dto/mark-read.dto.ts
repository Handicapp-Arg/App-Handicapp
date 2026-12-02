import { IsUUID, IsOptional } from 'class-validator';

/**
 * Sin `id`: marca todo como leído. Con uno o varios ids: solo esos.
 *
 * Acepta un id suelto (la web) o una lista (el móvil manda `{ id: [uuid] }`
 * al tocar una fila y la lista entera al "Marcar leídos"). Antes solo se
 * admitía el suelto: el móvil recibía 400, la fila volvía a "sin leer" al
 * refrescar y el número del ícono no bajaba nunca.
 */
export class MarkReadDto {
  @IsOptional()
  @IsUUID('all', { each: true })
  id?: string | string[];
}
