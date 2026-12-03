'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { rutaDeInicio } from '@/lib/navegacion';
import { AppIcon } from '@/components/nativo/app-icon';

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    // Sin pantalla intermedia: directo al login o al dashboard según sesión.
    if (!user) {
      router.replace('/login');
    } else {
      // Familia de gestión → Hoy; modo de campo (jinete/peón) → Caballos (docs/adr/0001).
      router.replace(rutaDeInicio(user.role));
    }
  }, [user, loading, router]);

  // Splash mínimo mientras resuelve la sesión y redirige: fondo agrupado y el ícono de la app.
  return (
    <div className="flex min-h-dvh items-center justify-center bg-grouped" role="status" aria-label="Cargando">
      <AppIcon size={88} className="animate-pulse" />
    </div>
  );
}
