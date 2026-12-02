'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  useAdminUsers, useAdminStats, useAdminPlanUsers, useAdminSetPlan,
  type AdminPlanUser,
} from '@/hooks/use-admin';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { SearchInput, Pagination, UserTable } from '@/components/panel';
import { useAuditQueue, useRevokeClaim, useApproveClaim } from '@/hooks/use-horse-records';
import { useAdminAuctions, useAdminCancelAuction, useAdminPauseAuction } from '@/hooks/use-auctions';
import { useSuperAdminMetrics } from '@/hooks/use-superadmin';
import { PLAN_LABELS } from '@/hooks/use-organizations';
import { PageLoader } from '@/components/ui/skeleton';
import { Check, AlertTriangle, Zap, Info, ArrowUpRight, Star } from 'lucide-react';
import { HorseHead } from '@/components/icons/equine';
import { formatMoney } from '@/lib/currency';
import { isFeatureEnabled } from '@/lib/features';
import type { Auction } from '@/types';

/* ─── tipos ─── */

type Tab = 'propietarios' | 'establecimientos' | 'planes' | 'remates' | 'fraudes';

const allTabs: { key: Tab; label: string }[] = [
  { key: 'propietarios',    label: 'Propietarios' },
  { key: 'establecimientos', label: 'Establecimientos' },
  { key: 'planes',          label: 'Planes' },
  { key: 'remates',         label: 'Remates' },
  { key: 'fraudes',         label: 'Fraudes' },
];

// La pestaña Remates sigue el flag de la sección (src/lib/features.ts).
const tabs = allTabs.filter((t) => t.key !== 'remates' || isFeatureEnabled('remates'));

const roleForTab: Record<Tab, string | undefined> = {
  propietarios:    'propietario',
  establecimientos: 'establecimiento',
  planes:          undefined,
  remates:         undefined,
  fraudes:         undefined,
};

const formatARS = (n: number) => formatMoney(n);

/* ─── Admin KPI bar ─── */

function AdminMetrics() {
  const { data: basic } = useAdminStats();
  const { data: sa } = useSuperAdminMetrics();

  const cards = [
    {
      label: 'MRR',
      value: sa ? formatARS(sa.mrr_ars) : '—',
      sub: sa ? `ARR ${formatARS(sa.arr_ars)}` : undefined,
      accent: 'text-emerald-700 dark:text-emerald-400',
      bg: 'bg-emerald-50 border-emerald-100 dark:bg-emerald-500/10 dark:border-emerald-500/20',
    },
    {
      label: 'Propietarios',
      value: basic?.propietarios ?? '—',
      sub: undefined,
      accent: 'text-blue-700 dark:text-blue-400',
      bg: 'bg-blue-50 border-blue-100 dark:bg-blue-500/10 dark:border-blue-500/20',
    },
    {
      label: 'Establecimientos',
      value: basic?.establecimientos ?? '—',
      sub: sa ? `${sa.total_organizations} orgs` : undefined,
      accent: 'text-indigo-700 dark:text-indigo-400',
      bg: 'bg-indigo-50 border-indigo-100 dark:bg-indigo-500/10 dark:border-indigo-500/20',
    },
    {
      label: 'Caballos',
      value: basic?.caballos ?? '—',
      sub: sa ? `~${sa.avg_horses_per_org} por org` : undefined,
      accent: 'text-amber-700 dark:text-amber-400',
      bg: 'bg-amber-50 border-amber-100 dark:bg-amber-500/10 dark:border-amber-500/20',
    },
    {
      label: PLAN_LABELS.pro,
      value: sa ? `${sa.by_plan?.pro ?? 0}` : '—',
      sub: sa ? `${sa.by_plan?.basic ?? 0} ${PLAN_LABELS.basic} · ${sa.by_plan?.free ?? 0} ${PLAN_LABELS.free}` : undefined,
      accent: 'text-purple-700 dark:text-purple-400',
      bg: 'bg-purple-50 border-purple-100 dark:bg-purple-500/10 dark:border-purple-500/20',
    },
    {
      label: 'Nuevas orgs (30d)',
      value: sa ? `${sa.new_orgs_30d}` : '—',
      sub: sa && sa.suspended_count > 0 ? `${sa.suspended_count} suspendidas` : undefined,
      accent: 'text-gray-700',
      bg: 'bg-[var(--surface-card)] border-gray-100',
    },
  ];

  return (
    <div className="grid gap-2.5 sm:gap-3 grid-cols-[repeat(auto-fit,minmax(120px,1fr))]">
      {cards.map((c) => (
        <div key={c.label} className={`rounded-2xl border p-3.5 shadow-sm ${c.bg}`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{c.label}</p>
          <p className={`mt-1 text-xl font-extrabold leading-none ${c.accent}`}>{String(c.value)}</p>
          {c.sub && <p className="mt-1 text-[10px] text-gray-400 leading-tight">{c.sub}</p>}
        </div>
      ))}
    </div>
  );
}

/* ─── Panel Admin ─── */

export function AdminPanel() {
  const isMobile = useIsMobile();
  const limit = isMobile ? 5 : 10;

  const [tab, setTab] = useState<Tab>('propietarios');
  const [search, setSearch] = useState('');
  const [userPage, setUserPage] = useState(1);

  const isUserTab = tab === 'propietarios' || tab === 'establecimientos';
  const isPlanesTab = tab === 'planes';
  const isFraudesTab = tab === 'fraudes';
  const isRematesTab = tab === 'remates';

  const { data: usersResult, isLoading: loadingUsers } = useAdminUsers({
    search: isUserTab ? search : undefined,
    role: roleForTab[tab],
    page: userPage,
    limit,
  });
  const { data: planUsers, isLoading: loadingPlans } = useAdminPlanUsers();
  const setPlan = useAdminSetPlan();

  const handleTabChange = (t: Tab) => {
    setTab(t);
    setSearch('');
    setUserPage(1);
  };

  const handleSearch = (v: string) => {
    setSearch(v);
    setUserPage(1);
  };

  const loading = isFraudesTab || isRematesTab
    ? false
    : isPlanesTab
    ? loadingPlans
    : loadingUsers;

  const filteredPlanUsers = planUsers?.filter((u) =>
    search
      ? u.name.toLowerCase().includes(search.toLowerCase()) ||
        u.email.toLowerCase().includes(search.toLowerCase())
      : true,
  );

  return (
    <div className="space-y-4">
      <AdminMetrics />

      {/* Quick links */}
      <div className="flex flex-wrap gap-2">
        <Link href="/superadmin"
          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm hover:bg-gray-50 transition">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Zm0 3h.008v.008h-.008v-.008Z" /></svg>
          Organizaciones
        </Link>
        <Link href="/permisos"
          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm hover:bg-gray-50 transition">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" /></svg>
          Permisos
        </Link>
        <Link href="/permisos?tab=catalogos"
          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-[var(--surface-card)] px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm hover:bg-gray-50 transition">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 0 1 0 3.75H5.625a1.875 1.875 0 0 1 0-3.75Z" /></svg>
          Catálogo
        </Link>
      </div>

      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-gray-200 bg-gray-50 p-0.5">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => handleTabChange(t.key)}
            className={`flex-1 rounded-md px-2 py-2 text-sm font-medium transition cursor-pointer whitespace-nowrap ${
              tab === t.key ? 'bg-[var(--surface-card)] text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search (when relevant) */}
      {(isUserTab || isPlanesTab) && (
        <SearchInput
          value={search}
          onChange={handleSearch}
          placeholder={isPlanesTab ? 'Buscar usuario...' : 'Buscar por nombre o correo...'}
        />
      )}

      {loading && <PageLoader />}

      {/* User tables */}
      {!loading && isUserTab && usersResult?.data && (
        <div className="space-y-3">
          <UserTable
            users={usersResult.data}
            roleLabel={tab === 'propietarios' ? 'Propietarios' : 'Establecimientos'}
            allHorses={[]}
            roleKey={roleForTab[tab] as 'propietario' | 'establecimiento'}
          />
          <Pagination
            page={usersResult.page}
            total={usersResult.total}
            limit={usersResult.limit}
            onPageChange={setUserPage}
          />
        </div>
      )}

      {!loading && isPlanesTab && (
        <PlansAdminTable
          users={filteredPlanUsers ?? []}
          onSetPlan={(userId, plan, months) => setPlan.mutate({ userId, plan, months })}
          isPending={setPlan.isPending}
        />
      )}

      {isRematesTab && <RematesAdminTab />}

      {isFraudesTab && <FraudesTab />}
    </div>
  );
}

/* ─── Remates Admin Tab ─── */

const AUCTION_STATUS_LABELS: Record<string, string> = {
  draft: 'Borrador', active: 'Activo', paused: 'Pausado',
  closed: 'Cerrado', sold: 'Vendido', cancelled: 'Cancelado',
};

const AUCTION_STATUS_COLORS: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400',
  draft: 'bg-gray-100 text-gray-500',
  paused: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',
  closed: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',
  sold: 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400',
  cancelled: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400',
};

function RematesAdminTab() {
  const { data: auctions, isLoading } = useAdminAuctions();
  const cancel = useAdminCancelAuction();
  const pause = useAdminPauseAuction();
  const [confirmCancel, setConfirmCancel] = useState<Auction | null>(null);

  if (isLoading) return <PageLoader />;

  const active = auctions?.filter((a) => a.status === 'active') ?? [];
  const others = auctions?.filter((a) => a.status !== 'active') ?? [];
  const all = [...active, ...others];

  if (!all.length) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 p-10 text-center">
        <HorseHead size={32} className="mx-auto mb-2 text-gray-300" />
        <p className="font-medium text-gray-700">Sin remates registrados</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-400">
        {all.length} remate{all.length !== 1 ? 's' : ''} · {active.length} activo{active.length !== 1 ? 's' : ''}
      </p>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-[var(--surface-card)] shadow-sm">
        <div className="divide-y divide-gray-50">
          {all.map((a) => (
            <div key={a.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${AUCTION_STATUS_COLORS[a.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {AUCTION_STATUS_LABELS[a.status] ?? a.status}
                  </span>
                  <span className="text-xs font-semibold text-gray-400">{a.type === 'remate' ? 'Remate' : 'Venta directa'}</span>
                </div>
                <p className="mt-0.5 truncate text-sm font-medium text-gray-900">{a.title}</p>
                <p className="text-xs text-gray-400">
                  {a.horse?.name ?? '—'} · {a.seller?.name ?? a.seller?.email ?? '—'}
                  {a.auction_end ? ` · cierra ${new Date(a.auction_end).toLocaleDateString('es-AR')}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {a.status === 'active' && (
                  <button
                    onClick={() => pause.mutate(a.id)}
                    disabled={pause.isPending}
                    className="rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50 transition cursor-pointer disabled:opacity-50 dark:border-amber-500/30 dark:text-amber-400 dark:hover:bg-amber-500/10"
                  >
                    Pausar
                  </button>
                )}
                {!['sold', 'cancelled', 'closed'].includes(a.status) && (
                  <button
                    onClick={() => setConfirmCancel(a)}
                    className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Confirm modal */}
      {confirmCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--surface-card)] p-6 shadow-2xl">
            <h3 className="font-bold text-gray-900 mb-2">Cancelar remate</h3>
            <p className="text-sm text-gray-500 mb-4">
              Vas a cancelar <strong>{confirmCancel.title}</strong> de {confirmCancel.seller?.name ?? '—'}. Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmCancel(null)}
                className="flex-1 rounded-lg border border-gray-200 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer">
                Cancelar
              </button>
              <button
                onClick={async () => {
                  await cancel.mutateAsync(confirmCancel.id);
                  setConfirmCancel(null);
                }}
                disabled={cancel.isPending}
                className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50"
              >
                {cancel.isPending ? '...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Fraudes Tab ─── */

const FRAUD_SIGNAL_LABELS: Record<string, string> = {
  velocity:              'Alta velocidad de claims',
  competing_claim:       'Claim en competencia',
  doc_reuse:             'Documento reutilizado',
  repeated_attempt:      'Intento previo rechazado',
  registration_mismatch: 'Registro no coincide',
  high_volume_claimer:   'Reclamador de alto volumen',
};

const RISK_CONFIG = {
  none:   { label: 'Sin riesgo',   cls: 'bg-gray-100 text-gray-600',   dot: 'bg-gray-400'  },
  low:    { label: 'Riesgo bajo',  cls: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400',    dot: 'bg-blue-400'  },
  medium: { label: 'Riesgo medio', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400',  dot: 'bg-amber-500' },
  high:   { label: 'Riesgo alto',  cls: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400',      dot: 'bg-red-500'   },
};

const APPROVAL_REASON_LABELS: Record<string, string> = {
  registration_number_match: 'Nº registro coincide',
  doc_plus_birthdate:        'Doc + fecha de nac.',
  doc_only:                  'Solo documento',
  birthdate_only:            'Solo fecha de nac.',
  microchip_only_pending:    'Solo microchip (pendiente)',
  no_evidence_pending:       'Sin evidencia (pendiente)',
};

function FraudesTab() {
  const { data, isLoading } = useAuditQueue(50, 0);
  const revoke = useRevokeClaim();
  const approve = useApproveClaim();
  const [revokeTarget, setRevokeTarget] = useState<{ id: string; name: string } | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const claims = data?.items ?? [];

  if (isLoading) return <PageLoader />;

  if (claims.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 p-10 text-center">
        <Check size={32} className="mx-auto mb-2 text-emerald-500" />
        <p className="font-medium text-gray-700">Sin claims para auditar</p>
        <p className="text-sm text-gray-400 mt-1">
          Todos los claims auto-aprobados tienen evidencia fuerte o ya fueron revisados.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          {data?.total ?? 0} claim{(data?.total ?? 0) !== 1 ? 's' : ''} requieren revisión
        </p>
        <p className="text-xs text-gray-400">
          Claims auto-aprobados con evidencia débil o con señales de fraude.
        </p>
      </div>

      {claims.map((claim) => {
        const risk = RISK_CONFIG[claim.fraud_risk ?? 'none'];
        const isOpen = expanded === claim.id;
        const signals = claim.fraud_signals ?? [];
        const approvalLabel = APPROVAL_REASON_LABELS[claim.matched_fields?.[0] ?? ''] ?? '—';

        return (
          <div key={claim.id} className={`rounded-xl border bg-[var(--surface-card)] overflow-hidden ${claim.fraud_risk === 'high' ? 'border-red-200' : claim.fraud_risk === 'medium' ? 'border-amber-200' : 'border-gray-200'}`}>
            {claim.fraud_risk !== 'none' && (
              <div className={`h-1 w-full ${claim.fraud_risk === 'high' ? 'bg-red-400' : claim.fraud_risk === 'medium' ? 'bg-amber-400' : 'bg-blue-300'}`} />
            )}

            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${risk.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${risk.dot}`} />
                      {risk.label}
                    </span>
                    {claim.needs_audit && (
                      <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs text-purple-700 font-medium dark:bg-purple-500/15 dark:text-purple-400">
                        Auditoría pendiente
                      </span>
                    )}
                    <span className="text-xs text-gray-400">
                      {claim.status === 'auto_approved' ? 'Auto-aprobado' : claim.status === 'approved' ? 'Aprobado' : claim.status}
                    </span>
                  </div>

                  <p className="mt-1.5 font-semibold text-gray-900 text-sm truncate">
                    {claim.horse_record?.name ?? '—'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {claim.claimant?.name ?? 'Usuario'} · {claim.claimant?.email ?? ''}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(claim.created_at).toLocaleString('es-AR')} · Evidencia: {approvalLabel} · Score: {claim.match_score ?? 0}/100
                  </p>
                </div>

                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => setExpanded(isOpen ? null : claim.id)}
                    className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1 rounded border border-gray-200 hover:bg-gray-50 transition cursor-pointer"
                  >
                    {isOpen ? 'Ocultar' : 'Detalle'}
                  </button>
                  {(claim.status === 'auto_approved' || claim.status === 'approved') && (
                    <button
                      onClick={() => { setRevokeTarget({ id: claim.id, name: claim.horse_record?.name ?? '' }); setRevokeReason(''); }}
                      className="text-xs font-medium text-red-600 hover:text-red-700 px-2 py-1 rounded border border-red-200 hover:bg-red-50 transition cursor-pointer dark:text-red-400 dark:border-red-500/30 dark:hover:bg-red-500/10"
                    >
                      Revocar
                    </button>
                  )}
                  {claim.status === 'pending' && (
                    <button
                      onClick={() => approve.mutate(claim.id)}
                      disabled={approve.isPending}
                      className="text-xs font-medium text-green-700 hover:text-green-800 px-2 py-1 rounded border border-green-200 hover:bg-green-50 transition cursor-pointer disabled:opacity-50 dark:text-green-400 dark:border-green-500/30 dark:hover:bg-green-500/10"
                    >
                      Aprobar
                    </button>
                  )}
                </div>
              </div>

              {signals.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {signals.map((s) => (
                    <span key={s.key} title={s.detail}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium cursor-help ${
                        s.weight >= 3 ? 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400' : s.weight === 2 ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' : 'bg-gray-100 text-gray-600'
                      }`}>
                      {s.weight >= 3 ? <AlertTriangle size={12} /> : s.weight === 2 ? <Zap size={12} /> : <Info size={12} />}
                      {FRAUD_SIGNAL_LABELS[s.key] ?? s.key}
                    </span>
                  ))}
                </div>
              )}

              {isOpen && (
                <div className="mt-3 pt-3 border-t border-gray-100 space-y-2 text-xs text-gray-600">
                  {signals.map((s) => (
                    <div key={s.key} className="flex items-start gap-2">
                      <span className={`shrink-0 font-medium ${s.weight >= 3 ? 'text-red-600' : s.weight === 2 ? 'text-amber-600' : 'text-gray-500'}`}>
                        {FRAUD_SIGNAL_LABELS[s.key] ?? s.key}:
                      </span>
                      <span className="text-gray-500">{s.detail}</span>
                    </div>
                  ))}
                  {claim.document_url && (
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-gray-400">Documento:</span>
                      <a href={claim.document_url} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-blue-600 hover:underline truncate max-w-xs">
                        Ver archivo adjunto <ArrowUpRight size={12} className="shrink-0" />
                      </a>
                    </div>
                  )}
                  {claim.registration_number && (
                    <p><span className="text-gray-400">Registro declarado:</span> {claim.registration_number}</p>
                  )}
                  {claim.claimed_birth_date && (
                    <p><span className="text-gray-400">Fecha declarada:</span> {new Date(claim.claimed_birth_date + 'T12:00:00').toLocaleDateString('es-AR')}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface-card)] p-6 shadow-2xl">
            <h3 className="font-bold text-gray-900 mb-1">Revocar claim</h3>
            <p className="text-sm text-gray-500 mb-4">
              Vas a revocar la propiedad de <strong>{revokeTarget.name}</strong>.
              El caballo será eliminado de la cuenta del usuario y el registro quedará disponible para nuevas solicitudes.
            </p>
            <textarea
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Motivo de la revocación (requerido)..."
              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-gray-400 outline-none resize-none"
              rows={3}
            />
            <div className="flex gap-2 mt-4">
              <button onClick={() => setRevokeTarget(null)}
                className="flex-1 rounded-lg border border-gray-200 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer">
                Cancelar
              </button>
              <button
                onClick={async () => {
                  if (!revokeReason.trim()) return;
                  await revoke.mutateAsync({ claimId: revokeTarget.id, reason: revokeReason });
                  setRevokeTarget(null);
                }}
                disabled={!revokeReason.trim() || revoke.isPending}
                className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700 transition cursor-pointer disabled:opacity-50"
              >
                {revoke.isPending ? 'Revocando...' : 'Confirmar revocación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Plans Admin Table ─── */

function PlansAdminTable({
  users,
  onSetPlan,
  isPending,
}: {
  users: AdminPlanUser[];
  onSetPlan: (userId: string, plan: 'free' | 'pro', months?: number) => void;
  isPending: boolean;
}) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [months, setMonths] = useState<Record<string, number>>({});

  if (!users.length) {
    return (
      <div className="rounded-xl border border-dashed border-gray-200 py-12 text-center">
        <p className="text-sm text-gray-400">No hay usuarios para gestionar</p>
      </div>
    );
  }

  const ROLE_LABELS: Record<string, string> = {
    propietario: 'Propietario', establecimiento: 'Establecimiento',
  };

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-[var(--surface-card)] shadow-sm">
      <div className="hidden sm:grid grid-cols-[1fr_1fr_90px_100px_180px] gap-0 border-b border-gray-100 bg-gray-50 px-4 py-2.5">
        <span className="text-xs font-medium uppercase tracking-wide text-gray-400">Usuario</span>
        <span className="text-xs font-medium uppercase tracking-wide text-gray-400">Email</span>
        <span className="text-xs font-medium uppercase tracking-wide text-gray-400">Rol</span>
        <span className="text-xs font-medium uppercase tracking-wide text-gray-400">Plan actual</span>
        <span className="text-xs font-medium uppercase tracking-wide text-gray-400">Acción</span>
      </div>

      <div className="divide-y divide-gray-50">
        {users.map((u) => {
          const isPro = u.plan === 'pro';
          const expiresStr = u.plan_expires_at
            ? new Date(u.plan_expires_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
            : null;
          const m = months[u.id] ?? 1;

          return (
            <div key={u.id}>
              <div className="hidden sm:grid grid-cols-[1fr_1fr_90px_100px_180px] items-center px-4 py-3">
                <div className="min-w-0 pr-2">
                  <p className="font-medium text-gray-900 truncate">{u.name}</p>
                  <p className="text-xs text-gray-400">{u.horse_count} caballos</p>
                </div>
                <span className="text-sm text-gray-600 truncate pr-2">{u.email}</span>
                <span className="text-xs text-gray-500">{ROLE_LABELS[u.role] ?? u.role}</span>
                <div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${isPro ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' : 'bg-gray-100 text-gray-500'}`}>
                    {isPro ? <><Star size={12} className="fill-current" /> Pro</> : 'Gratis'}
                  </span>
                  {isPro && expiresStr && <p className="text-[10px] text-gray-400 mt-0.5">vence {expiresStr}</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  {!isPro ? (
                    <>
                      <select
                        value={m}
                        onChange={(e) => setMonths((prev) => ({ ...prev, [u.id]: Number(e.target.value) }))}
                        className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-xs focus:outline-none"
                      >
                        {[1, 3, 6, 12].map((mo) => (
                          <option key={mo} value={mo}>{mo} {mo === 1 ? 'mes' : 'meses'}</option>
                        ))}
                      </select>
                      <button
                        disabled={isPending && pendingId === u.id}
                        onClick={() => { setPendingId(u.id); onSetPlan(u.id, 'pro', m); }}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 transition cursor-pointer disabled:opacity-50"
                      >
                        {isPending && pendingId === u.id ? '...' : 'Activar Pro'}
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={isPending && pendingId === u.id}
                      onClick={() => { setPendingId(u.id); onSetPlan(u.id, 'free'); }}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-50 transition cursor-pointer disabled:opacity-50"
                    >
                      {isPending && pendingId === u.id ? '...' : 'Revocar Pro'}
                    </button>
                  )}
                </div>
              </div>

              <div className="sm:hidden p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">{u.name}</p>
                    <p className="text-xs text-gray-500">{u.email}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{ROLE_LABELS[u.role]} · {u.horse_count} caballos</p>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${isPro ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400' : 'bg-gray-100 text-gray-500'}`}>
                    {isPro ? <><Star size={12} className="fill-current" /> Pro</> : 'Gratis'}
                  </span>
                </div>
                {isPro && expiresStr && <p className="text-xs text-gray-400">Vence: {expiresStr}</p>}
                <div className="flex items-center gap-2">
                  {!isPro ? (
                    <>
                      <select
                        value={m}
                        onChange={(e) => setMonths((prev) => ({ ...prev, [u.id]: Number(e.target.value) }))}
                        className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none"
                      >
                        {[1, 3, 6, 12].map((mo) => (
                          <option key={mo} value={mo}>{mo} {mo === 1 ? 'mes' : 'meses'}</option>
                        ))}
                      </select>
                      <button
                        disabled={isPending && pendingId === u.id}
                        onClick={() => { setPendingId(u.id); onSetPlan(u.id, 'pro', m); }}
                        className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 transition cursor-pointer disabled:opacity-50"
                      >
                        {isPending && pendingId === u.id ? '...' : 'Activar Pro'}
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={isPending && pendingId === u.id}
                      onClick={() => { setPendingId(u.id); onSetPlan(u.id, 'free'); }}
                      className="w-full rounded-xl border border-gray-200 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 transition cursor-pointer disabled:opacity-50"
                    >
                      {isPending && pendingId === u.id ? '...' : 'Revocar Pro'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
