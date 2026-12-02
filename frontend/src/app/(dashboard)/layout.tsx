'use client';

import { Navbar } from '@/components/layout/navbar';
import { Topbar } from '@/components/layout/topbar';
import { BottomNav } from '@/components/layout/bottom-nav';
import { Sidebar } from '@/components/layout/sidebar';
import { ProtectedRoute } from '@/lib/protected-route';
import { OnboardingWizard } from '@/components/onboarding-wizard';
import { ShortcutsCheatsheet } from '@/components/ui/shortcuts-cheatsheet';
import { ToastProvider } from '@/lib/toast-context';
import { ConfirmProvider } from '@/lib/confirm-context';
import { usePathname } from 'next/navigation';
import { featureApagadaEnRuta, FEATURE_LABEL } from '@/lib/features';
import { Proximamente } from '@/components/proximamente';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Secciones apagadas en v1: si se entra por URL directa, "Próximamente" en vez de la página.
  const apagada = featureApagadaEnRuta(pathname);

  return (
    <ProtectedRoute>
      <ToastProvider>
        <ConfirmProvider>
          <OnboardingWizard />
          <ShortcutsCheatsheet />
      <div className="flex min-h-screen md:flex-row flex-col" style={{ backgroundColor: 'var(--surface-page)' }}>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Navbar />
          <Topbar />
          <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
            {apagada ? <Proximamente seccion={FEATURE_LABEL[apagada]} /> : children}
          </main>
        </div>
        <BottomNav />
      </div>
        </ConfirmProvider>
      </ToastProvider>
    </ProtectedRoute>
  );
}
