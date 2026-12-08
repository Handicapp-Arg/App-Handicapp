'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { AppIcon } from '@/components/nativo/app-icon';
import { rutaDeInicio, rutaVedada } from '@/lib/navegacion';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const vedada = !!user && rutaVedada(pathname, user.role);

  useEffect(() => {
    if (!loading && !user) {
      // Vuelve a la página pedida después de ingresar (el login solo acepta rutas internas).
      const destino = window.location.pathname + window.location.search;
      router.push(destino && destino !== '/' ? `/login?returnTo=${encodeURIComponent(destino)}` : '/login');
    } else if (vedada) {
      router.replace(rutaDeInicio(user?.role));
    }
  }, [user, loading, router, vedada]);

  if (loading) {
    // Arranque como en iOS: fondo agrupado y el ícono de la app centrado.
    return (
      <div className="flex min-h-dvh items-center justify-center bg-grouped" role="status" aria-label="Cargando">
        <AppIcon size={88} className="animate-pulse" />
      </div>
    );
  }

  if (!user || vedada) return null;

  return <>{children}</>;
}
