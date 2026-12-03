'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity, AlertTriangle, Bell, ChevronRight, ClipboardList,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useDashboard, useHoy, type HoyBloque } from '@/hooks/use-dashboard';
import { FeedRow } from '@/components/feed-row';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { PageLoader, SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { HorseHead } from '@/components/icons/equine';
import { AvanceRutina } from '@/components/avance-rutina';

/* ─── Stat card ─── */

function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  icon: typeof ClipboardList;
  tone?: 'neutral' | 'alert';
}) {
  const alert = tone === 'alert' && value > 0;
  return (
    <div
      className={`rounded-2xl border p-4 shadow-sm ${
        alert
          ? 'border-red-100 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10'
          : 'border-[var(--surface-card-border)] bg-[var(--surface-card)]'
      }`}
    >
      <div className="flex items-center justify-between">
        <p className={`text-[10px] font-bold uppercase tracking-wide ${alert ? 'text-red-500' : 'text-gray-400'}`}>
          {label}
        </p>
        <Icon size={16} className={alert ? 'text-red-500' : 'text-gray-300'} strokeWidth={1.8} />
      </div>
      <p className={`mt-1 text-3xl font-bold leading-none ${alert ? 'text-red-700 dark:text-red-400' : 'text-gray-900'}`}>
        {value}
      </p>
    </div>
  );
}

/* ─── Vista principal ─── */

/** Lo mismo que trae el bloque Supervisión de Hoy (encargado y establecimiento). */
type SupervisionData = Pick<Extract<NonNullable<HoyBloque>, { tipo: 'supervision' }>, 'horses_total' | 'activity_today' | 'alerts_count' | 'feed'>;

function SupervisionView({ data }: { data: SupervisionData }) {
  const alerts = data.feed.filter((f) => f.is_alert);

  return (
    <div className="space-y-5">
      {/* Stat cards */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Caballos" value={data.horses_total} icon={HorseHead as unknown as typeof ClipboardList} />
        <StatCard label="Actividad hoy" value={data.activity_today} icon={Activity} />
        <StatCard label="Alertas" value={data.alerts_count} icon={Bell} tone="alert" />
      </div>

      {/* Alertas destacadas */}
      {alerts.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-red-200 bg-red-50 shadow-sm dark:border-red-500/25 dark:bg-red-500/10">
          <div className="flex items-center gap-2 border-b border-red-100 px-4 py-3 dark:border-red-500/15">
            <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
            <h2 className="text-sm font-semibold text-red-800 dark:text-red-300">
              Alertas
              <span className="ml-2 rounded-full bg-red-200 px-2 py-0.5 text-[11px] font-bold text-red-800 dark:bg-red-500/25 dark:text-red-200">
                {alerts.length}
              </span>
            </h2>
          </div>
          <div className="divide-y divide-red-100 dark:divide-red-500/15">
            {alerts.map((item, i) => (
              <FeedRow key={`alert-${item.horse_id}-${item.at}-${i}`} item={item} alert />
            ))}
          </div>
        </div>
      )}

      {/* Feed de actividad */}
      <div className="overflow-hidden rounded-2xl border border-[var(--surface-card-border)] bg-[var(--surface-card)] shadow-sm">
        <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-4 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
            <ClipboardList size={16} className="text-gray-400" />
            Actividad de la caballeriza
          </h2>
          <Link href="/caballos" className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--color-primary)] hover:underline">
            Caballos <ChevronRight size={13} />
          </Link>
        </div>

        {data.feed.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Sin actividad todavía"
            message="Cuando los peones y jinetes registren rutinas, entrenamientos o fotos, vas a verlos acá."
            className="border-0"
          />
        ) : (
          <div className="divide-y divide-[var(--surface-card-border)]">
            {data.feed.map((item, i) => (
              <FeedRow key={`${item.horse_id}-${item.at}-${i}`} item={item} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Page ─── */

export default function SupervisionPage() {
  const { user } = useAuth();
  const router = useRouter();
  // Encargado: su dashboard propio. Establecimiento: el bloque Supervisión de Hoy (mismo contenido).
  const esEst = user?.role === 'establecimiento';
  const dash = useDashboard();
  const hoy = useHoy();
  const { isLoading, isError, refetch } = esEst ? hoy : dash;

  const allowed = user?.role === 'encargado' || user?.role === 'establecimiento' || user?.role === 'admin';

  useEffect(() => {
    if (user && !allowed) router.replace('/caballos');
  }, [user, allowed, router]);

  const now = new Date();
  const dateStr = now.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });

  if (!user || !allowed) return null;

  const bloque = hoy.data?.bloque;
  const encargado: SupervisionData | undefined = esEst
    ? (bloque?.tipo === 'supervision' ? bloque : undefined)
    : (dash.data?.role === 'encargado' ? dash.data : undefined);

  return (
    <div className="space-y-4">
      <PageHeader title="Supervisión" subtitle={dateStr.charAt(0).toUpperCase() + dateStr.slice(1)} />

      {isLoading && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            {[1, 2, 3].map((i) => <SkeletonStat key={i} />)}
          </div>
          <PageLoader />
        </div>
      )}

      {!isLoading && isError && <ErrorState onRetry={() => refetch()} />}

      {!isLoading && !isError && <AvanceRutina />}

      {!isLoading && !isError && encargado && <SupervisionView data={encargado} />}

      {!isLoading && !isError && !encargado && (
        <EmptyState
          icon={ClipboardList}
          title="Panel no disponible"
          message="No se pudo cargar el feed de supervisión de tu caballeriza."
        />
      )}
    </div>
  );
}
