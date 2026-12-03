'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { AppIcon } from '@/components/nativo/app-icon';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login');
    }
  }, [user, loading, router]);

  if (loading) {
    // Arranque como en iOS: fondo agrupado y el ícono de la app centrado.
    return (
      <div className="flex min-h-dvh items-center justify-center bg-grouped" role="status" aria-label="Cargando">
        <AppIcon size={88} className="animate-pulse" />
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}
