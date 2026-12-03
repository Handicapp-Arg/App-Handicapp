import { Redirect, useLocalSearchParams } from 'expo-router';

/**
 * Ruta vieja de "cargar algo" del caballo. Ahora la carga es la hoja nativa
 * `/nuevo-evento` (la misma del "+"), con el caballo y el tipo ya elegidos.
 * Se mantiene la ruta para no romper links (Hoy, avisos, notificaciones).
 */
export default function EventoNuevoRedirect() {
  const { id, tipo } = useLocalSearchParams<{ id: string; tipo?: string }>();
  const horseId = Array.isArray(id) ? id[0] : id;
  const qs = [`horse_id=${encodeURIComponent(horseId ?? '')}`, tipo ? `tipo=${encodeURIComponent(String(tipo))}` : null]
    .filter(Boolean)
    .join('&');
  return <Redirect href={`/nuevo-evento?${qs}` as never} />;
}
