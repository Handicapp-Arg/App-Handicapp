/**
 * Radicación del caballo: establecimiento donde está alojado y caballeriza
 * (organización) que lo gestiona. La caballeriza sale del establecimiento: es
 * la organización de la que el establecimiento es dueño. De ella sale el
 * RENSPA efectivo cuando el caballo no tiene uno propio, así que cambiar de
 * establecimiento SIEMPRE tiene que recalcular la organización.
 */
export interface ConsultaSql {
  query(sql: string, params?: unknown[]): Promise<unknown>;
}

/** Organización del establecimiento, o null si no tiene (o si no hay establecimiento). */
export async function organizacionDeEstablecimiento(
  db: ConsultaSql,
  establishmentId: string | null | undefined,
): Promise<string | null> {
  if (!establishmentId) return null;
  const filas = (await db.query(
    `SELECT id FROM organizations WHERE owner_id = $1 ORDER BY created_at ASC LIMIT 1`,
    [establishmentId],
  )) as { id: string }[];
  return filas[0]?.id ?? null;
}
