'use client';

import { useRouter } from 'next/navigation';
import { Hourglass } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/lib/auth-context';
import { rutaDeInicio } from '@/lib/navegacion';

/**
 * Página sobria para secciones apagadas por flag (src/lib/features.ts).
 * Se muestra si alguien entra a la URL directo.
 */
export function Proximamente({ seccion }: { seccion: string }) {
  const router = useRouter();
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-md py-16">
      <EmptyState
        icon={Hourglass}
        title={`${seccion}: próximamente`}
        message="Estamos terminando esta sección. Te avisamos cuando esté lista."
        secondary={{ label: 'Volver al inicio', onClick: () => router.push(rutaDeInicio(user?.role)) }}
      />
    </div>
  );
}
