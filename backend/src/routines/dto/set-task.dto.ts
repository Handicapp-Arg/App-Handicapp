import { IsBoolean, IsISO8601, IsOptional } from 'class-validator';

/** Cuerpo de `PUT /horses/:horseId/routines/:date/tasks/:task`. */
export class SetTaskDto {
  /** true = tildar, false = destildar. */
  @IsBoolean()
  done: boolean;

  /**
   * Hora en que se tildó en el celular (ISO). La manda la cola offline cuando
   * reintenta más tarde; si falta o no es creíble, vale la hora del servidor.
   */
  @IsOptional()
  @IsISO8601()
  at?: string;
}
