import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '../lib/auth';
import { rolVe, type Seccion } from '../lib/menu-rol';
import { pestanaInicial } from '../lib/pestanas';

/**
 * Puerta de las pantallas que son de algunos roles (Reportes, Supervisión,
 * Caballeriza, Certificar, Matrícula, Nuevo entrenamiento, Facturación,
 * Contratos). Desde la UI no se llega si el rol no la tiene (`puedeVer`), pero
 * sí por un enlace o una notificación: en vez de mostrar un 403, un mensaje de
 * planes o una hoja que no le corresponde, se va a la pestaña inicial del rol.
 *
 * `seccion` pregunta a `lib/menu-rol`; `roles` es para las hojas que no son
 * una sección del menú (la del veterinario, la del jinete, la del admin).
 *
 * El desvío es con `router.replace` y no con `<Redirect>`: dentro de un stack
 * anidado (Perfil → Matrícula) `<Redirect>` no navegaba y dejaba la pantalla
 * en blanco.
 */
export function SoloParaRol({ seccion, roles, children }: {
  seccion?: Seccion;
  roles?: readonly string[];
  children: ReactNode;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const permitido = !user
    || (seccion ? rolVe(user.role, seccion) : true) && (roles ? roles.includes(user.role) : true);
  const destino = user ? (user.role === 'admin' ? '/(admin)/panel' : pestanaInicial(user.role)) : null;

  useEffect(() => {
    if (!permitido && destino) router.replace(destino as never);
  }, [permitido, destino, router]);

  if (!permitido) return null;
  return <>{children}</>;
}
