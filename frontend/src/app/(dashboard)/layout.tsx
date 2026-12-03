'use client';

import { Topbar } from '@/components/layout/topbar';
import { Sidebar } from '@/components/layout/sidebar';
import { TabBar } from '@/components/nativo/tab-bar';
import { ProtectedRoute } from '@/lib/protected-route';
import { OnboardingWizard } from '@/components/onboarding-wizard';
import { ShortcutsCheatsheet } from '@/components/ui/shortcuts-cheatsheet';
import { ToastProvider } from '@/lib/toast-context';
import { ConfirmProvider } from '@/lib/confirm-context';
import { usePathname } from 'next/navigation';
import { featureApagadaEnRuta, FEATURE_LABEL } from '@/lib/features';
import { Proximamente } from '@/components/proximamente';
import { esRutaConFoto } from '@/components/layout/topbar';
import { cn } from '@/lib/cn';

/**
 * Esqueleto de la app.
 * - Celular: barra de navegación con botones de vidrio, títulos grandes en cada
 *   pantalla y barra de pestañas flotante de vidrio abajo (con el "+").
 * - Computadora: menú lateral limpio + el mismo sistema de tarjetas y listas.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Secciones apagadas en v1: si se entra por URL directa, "Próximamente" en vez de la página.
  const apagada = featureApagadaEnRuta(pathname);
  const conFoto = esRutaConFoto(pathname);

  return (
    <ProtectedRoute>
      <ToastProvider>
        <ConfirmProvider>
          <OnboardingWizard />
          <ShortcutsCheatsheet />
          <div className="flex min-h-screen bg-grouped">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <Topbar />
              <main
                className={cn(
                  'mx-auto w-full max-w-[1200px] flex-1 px-4 pb-[120px] sm:px-6 md:pb-12 lg:px-8',
                  conFoto ? 'pt-0 md:pt-1' : 'pt-1',
                )}
              >
                {apagada ? <Proximamente seccion={FEATURE_LABEL[apagada]} /> : children}
              </main>
            </div>
            <TabBar />
          </div>
        </ConfirmProvider>
      </ToastProvider>
    </ProtectedRoute>
  );
}
