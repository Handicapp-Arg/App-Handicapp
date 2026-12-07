import type { ReactNode } from 'react';
import { Redirect } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { pestanaInicial } from '../../lib/pestanas';
import { rolVe } from '../../lib/menu-rol';
import { useAccesoReproduccion } from '../../hooks/use-reproduccion';

/**
 * Puerta de las pantallas de Reproducción. Además del rol (`menu-rol`), manda
 * `GET /reproduccion/acceso`: quien no ve la sección y llega por un enlace va
 * a su pestaña inicial. Mientras la sesión o el acceso cargan no se monta la
 * pantalla, así no dispara consultas que el backend rechazaría.
 */
export function PuertaReproduccion({ children, carga }: { children: ReactNode; carga?: boolean }) {
  const { user } = useAuth();
  const { acceso, isLoading } = useAccesoReproduccion();
  if (!user) return null;
  const sinRol = !rolVe(user.role, 'reproduccion');
  const sinAcceso = !isLoading && !!acceso && (!acceso.ve || (carga && !acceso.carga));
  if (sinRol || sinAcceso) return <Redirect href={pestanaInicial(user.role) as never} />;
  if (isLoading) return null;
  return <>{children}</>;
}
