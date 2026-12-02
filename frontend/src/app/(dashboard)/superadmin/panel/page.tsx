'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { AdminPanel } from '@/components/admin-panel';

/** Panel de superadmin (solo admin, solo web). Separado de Hoy. */
export default function SuperadminPanelPage() {
  const { user } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (user && !isAdmin) router.replace('/panel');
  }, [user, isAdmin, router]);

  if (!isAdmin) return null;
  return <AdminPanel />;
}
