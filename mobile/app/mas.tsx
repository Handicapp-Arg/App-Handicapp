import { Redirect } from 'expo-router';

/**
 * El menú "Más" ya no existe: todo lo que tenía (con las mismas reglas
 * `puedeVer` de `lib/menu-rol`) vive en la pestaña Perfil. La ruta queda para
 * no romper los `backTo={Routes.mas}` ni los enlaces viejos.
 */
export default function MasScreen() {
  return <Redirect href={'/(tabs)/perfil' as never} />;
}
