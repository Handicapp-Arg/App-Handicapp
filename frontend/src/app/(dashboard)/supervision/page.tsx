'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClipboardList } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useDashboard, useHoy, type HoyBloque, type HoyFeedItem } from '@/hooks/use-dashboard';
import { FeedRow } from '@/components/feed-row';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { AvanceRutina } from '@/components/avance-rutina';

/** Lo mismo que trae el bloque Supervisión de Hoy (encargado y establecimiento). */
type SupervisionData = Pick<Extract<NonNullable<HoyBloque>, { tipo: 'supervision' }>, 'horses_total' | 'activity_today' | 'alerts_count' | 'feed'>;

/* ─── piezas ─── */

function Numero({ label, value, alerta }: { label: string; value: number; alerta?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-3.5 text-center sm:text-left">
      <p className={`big-number ${alerta && value > 0 ? 'text-sys-red-text' : 'text-label'}`}>{value}</p>
      <p className="mt-0.5 truncate text-[13px] text-label-2">{label}</p>
    </div>
  );
}

function SeccionFeed({ titulo, items, alert, action }: { titulo: string; items: HoyFeedItem[]; alert?: boolean; action?: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="title-2">{titulo}</h2>
        {action}
      </div>
      <div className="overflow-hidden rounded-[26px] bg-surface">
        <ul>
          {items.map((item, i) => (
            <li key={`${item.horse_id}-${item.at}-${i}`} className="border-b border-separator last:border-b-0">
              <FeedRow item={item} alert={alert} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Numeros({ data }: { data: SupervisionData }) {
  return (
    <div className="grid grid-cols-3 divide-x divide-separator">
      <Numero label="Caballos" value={data.horses_total} />
      <Numero label="Actividad hoy" value={data.activity_today} />
      <Numero label="Alertas" value={data.alerts_count} alerta />
    </div>
  );
}

/* ─── Vista principal ─── */

function SupervisionView({ data }: { data: SupervisionData }) {
  const alerts = data.feed.filter((f) => f.is_alert);

  return (
    <div className="space-y-7">
      {/* Anillos por categoría con los números abajo, y bloques por caballo y por persona */}
      <AvanceRutina pie={<Numeros data={data} />} sinDatos={<div className="overflow-hidden rounded-[26px] bg-surface"><Numeros data={data} /></div>} />

      {alerts.length > 0 && <SeccionFeed titulo={`Alertas · ${alerts.length}`} items={alerts} alert />}

      {data.feed.length === 0 ? (
        <section>
          <h2 className="title-2 mb-2 px-1">Actividad</h2>
          <div className="rounded-[26px] bg-surface">
            <EmptyState
              icon={ClipboardList}
              title="Sin actividad todavía"
              message="Acá vas a ver rutinas, entrenamientos y fotos del equipo."
              className="py-10"
            />
          </div>
        </section>
      ) : (
        <SeccionFeed
          titulo="Actividad"
          items={data.feed}
          action={<Link href="/caballos" className="text-[17px] text-tint">Caballos</Link>}
        />
      )}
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

  // El superadmin no tiene caballeriza propia: acá no hay nada suyo para mostrar
  // (antes entraba por URL y veía "Panel no disponible").
  const allowed = user?.role === 'encargado' || user?.role === 'establecimiento';

  useEffect(() => {
    if (user && !allowed) router.replace(user.role === 'admin' ? '/superadmin/panel' : '/caballos');
  }, [user, allowed, router]);

  if (!user || !allowed) return null;

  const bloque = hoy.data?.bloque;
  const encargado: SupervisionData | undefined = esEst
    ? (bloque?.tipo === 'supervision' ? bloque : undefined)
    : (dash.data?.role === 'encargado' ? dash.data : undefined);

  return (
    <div>
      <PageHeader title="Supervisión" />

      {isLoading && (
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => <SkeletonStat key={i} />)}
        </div>
      )}

      {!isLoading && isError && <ErrorState onRetry={() => refetch()} />}

      {!isLoading && !isError && encargado && <SupervisionView data={encargado} />}

      {!isLoading && !isError && !encargado && (
        <EmptyState
          icon={ClipboardList}
          title="Panel no disponible"
          message="No se pudo cargar la supervisión de tu caballeriza."
        />
      )}
    </div>
  );
}
