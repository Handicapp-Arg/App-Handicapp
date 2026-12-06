import type { ReactNode } from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../lib/auth';
import { rolVe, type Seccion } from '../lib/menu-rol';
import { pestanaInicial } from '../lib/pestanas';

/**
 * Puerta de las pantallas que son de algunos roles (Reportes, Supervisión,
 * Caballeriza). Desde la UI no se llega si el rol no la tiene (`puedeVer`),
 * pero sí por un enlace o una notificación: en vez de mostrar un 403 o un
 * mensaje de planes, se va a la pestaña inicial del rol.
 */
export function SoloParaRol({ seccion, children }: { seccion: Seccion; children: ReactNode }) {
  const { user } = useAuth();
  if (user && !rolVe(user.role, seccion)) return <Redirect href={pestanaInicial(user.role) as never} />;
  return <>{children}</>;
}
