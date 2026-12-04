import { Redirect } from 'expo-router';
import { Routes } from '../lib/routes';

/**
 * Ruta que no existe (un deep link o un aviso viejo a una sección que ya no
 * está, como muro, remates, directorio o solicitudes): vuelve al inicio, que
 * `lib/auth` resuelve según el rol.
 */
export default function NoEncontrado() {
  return <Redirect href={Routes.tabsHome as never} />;
}
