import type { ReactNode } from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { rolVe, type Seccion } from '../lib/menu-rol';
import { pestanaInicial } from '../lib/pestanas';

/**
 * Puerta de las pantallas que son de algunos roles (Reportes, Supervisión,
 * Caballeriza, Certificar, Matrícula, Nuevo entrenamiento). Desde la UI no se
 * llega si el rol no la tiene (`puedeVer`), pero sí por un enlace o una
 * notificación: en vez de mostrar un 403, un mensaje de planes o una hoja que
 * no le corresponde, se va a la pestaña inicial del rol.
 *
 * `seccion` pregunta a `lib/menu-rol`; `roles` es para las hojas que no son
 * una sección del menú (la del veterinario, la del jinete).
 */
export function SoloParaRol({ seccion, roles, children }: {
  seccion?: Seccion;
  roles?: readonly string[];
  children: ReactNode;
}) {
  const { user } = useAuth();
  const permitido = !user
    || (seccion ? rolVe(user.role, seccion) : true) && (roles ? roles.includes(user.role) : true);
  if (!permitido) return <Redirect href={pestanaInicial(user!.role) as never} />;
  return <>{children}</>;
}
