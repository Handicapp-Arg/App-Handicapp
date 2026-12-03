'use client';

import { useState } from 'react';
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
import { useConfirm } from '@/lib/confirm-context';
import { PageHeader } from '@/components/ui/page-header';
import { Avatar } from '@/components/ui/avatar';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, IconTile, FormGroup } from '@/components/nativo/list';
import { Segmented, EstadoChip } from '@/components/nativo/controls';
import { IconOrganizaciones, IconPermisos, IconPlanes } from '@/components/nativo/icons';
import { fechaCorta, hoyLargo } from '@/components/nativo/caballo';
import { AlertTriangle, ArrowUpRight, CalendarPlus, Check, ChevronDown, List, Users } from 'lucide-react';
import { HorseHead } from '@/components/icons/equine';
import { cn } from '@/lib/cn';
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

/* ─── Piezas ─── */

/** Fila de carga dentro de una lista agrupada. */
function Cargando() {
  return (
    <ul className="overflow-hidden rounded-[26px] bg-surface" aria-label="Cargando">
      {Array.from({ length: 3 }).map((_, i) => (
        <li key={i} className="flex items-center gap-3 px-4 py-3.5" aria-hidden="true">
          <span className="skeleton-shimmer h-[30px] w-[30px] shrink-0 rounded-[8px]" />
          <span className="flex-1 space-y-2">
            <span className="skeleton-shimmer block h-3.5 w-3/5 rounded-md" />
            <span className="skeleton-shimmer block h-3 w-2/5 rounded-md" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vacío dentro de una tarjeta: ícono gris + título + texto. */
function Vacio({ icon, title, message }: { icon: React.ReactNode; title: string; message?: string }) {
  return (
    <div className="flex flex-col items-center rounded-[26px] bg-surface px-6 py-10 text-center">
      <span className="text-label-3">{icon}</span>
      <p className="mt-3 text-[17px] font-semibold text-label">{title}</p>
      {message && <p className="mt-1 text-[15px] leading-5 text-label-2">{message}</p>}
    </div>
  );
}

/** Botón chico de acción (pastilla 34). */
function Accion({
  children, onClick, disabled, tono = 'neutro',
}: { children: React.ReactNode; onClick: () => void; disabled?: boolean; tono?: 'neutro' | 'peligro' | 'tinte' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex h-[34px] shrink-0 items-center rounded-full px-3.5 text-[15px] font-semibold transition active:scale-[0.97] disabled:opacity-45',
        tono === 'tinte' ? 'bg-tint text-white' : 'bg-fill',
        tono === 'peligro' && 'text-sys-red-text',
        tono === 'neutro' && 'text-label',
      )}
    >
      {children}
    </button>
  );
}

/* ─── Números de la plataforma ─── */

function Anillo({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="-rotate-90">
      <circle cx="20" cy="20" r={r} fill="none" stroke="var(--fill)" strokeWidth="6" />
      <circle cx="20" cy="20" r={r} fill="none" stroke="var(--tint)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
    </svg>
  );
}

function Numero({ label, value, sub, extra }: { label: string; value: string; sub?: string; extra?: React.ReactNode }) {
  return (
    <div className="rounded-[26px] bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[15px] font-semibold text-label-2">{label}</p>
        {extra}
      </div>
      <p className="big-number mt-2 truncate text-label">{value}</p>
      {sub && <p className="mt-1.5 text-[13px] leading-[18px] text-label-2">{sub}</p>}
    </div>
  );
}

function TileRedondo({ children }: { children: React.ReactNode }) {
  return <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fill text-label">{children}</span>;
}

function AdminMetrics() {
  const { data: basic } = useAdminStats();
  const { data: rawSa } = useSuperAdminMetrics();
  // Solo se muestran las métricas si llegaron completas (evita "undefined" en pantalla).
  const sa = rawSa && typeof rawSa.total_organizations === 'number' ? rawSa : undefined;

  const planes = ['free', 'basic', 'pro', 'enterprise'] as const;
  const maxPlan = sa ? Math.max(1, ...planes.map((p) => sa.by_plan?.[p] ?? 0)) : 1;

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {/* Ingreso mensual */}
      <div className="rounded-[26px] bg-surface p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[15px] font-semibold text-label-2">Ingreso mensual</p>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-sys-green-text">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--sys-green)]" aria-hidden /> MRR activo
          </span>
        </div>
        <p className="big-number mt-2 text-label">{sa ? formatARS(sa.mrr_ars) : '—'}</p>
        {sa && <p className="mt-1 text-[13px] text-label-2">Anual (ARR) {formatARS(sa.arr_ars)}</p>}
        {sa && (
          <div className="mt-4 space-y-2.5">
            <p className="text-[13px] font-semibold text-label-2">Organizaciones por plan</p>
            {planes.map((p) => {
              const n = sa.by_plan?.[p] ?? 0;
              return (
                <div key={p} className="grid grid-cols-[110px_1fr_24px] items-center gap-3 text-[15px]">
                  <span className="truncate text-label">{PLAN_LABELS[p]}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-fill">
                    <span className="block h-full rounded-full bg-tint" style={{ width: `${(n / maxPlan) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums text-label">{n}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Numero
          label="Organizaciones"
          value={sa ? String(sa.total_organizations) : '—'}
          sub={sa ? `${sa.active_organizations} activas${sa.suspended_count ? ` · ${sa.suspended_count} suspendidas` : ''}` : undefined}
          extra={sa ? <Anillo value={sa.active_organizations} max={sa.total_organizations} /> : undefined}
        />
        <Numero
          label="Caballos"
          value={typeof basic?.caballos === 'number' ? String(basic.caballos) : '—'}
          sub={sa ? `~${sa.avg_horses_per_org} por organización` : undefined}
          extra={<TileRedondo><HorseHead size={20} /></TileRedondo>}
        />
        <Numero
          label="Usuarios"
          value={typeof basic?.propietarios === 'number' ? String(basic.propietarios + (basic.establecimientos ?? 0)) : '—'}
          sub={typeof basic?.propietarios === 'number' ? `${basic.propietarios} propietarios · ${basic.establecimientos ?? 0} establecimientos` : undefined}
          extra={<TileRedondo><Users className="h-[18px] w-[18px]" aria-hidden /></TileRedondo>}
        />
        <Numero
          label="Nuevas · 30 días"
          value={sa ? String(sa.new_orgs_30d) : '—'}
          sub={sa ? `${sa.by_plan?.pro ?? 0} ${PLAN_LABELS.pro} · ${sa.by_plan?.basic ?? 0} ${PLAN_LABELS.basic}` : undefined}
          extra={<TileRedondo><CalendarPlus className="h-[18px] w-[18px]" aria-hidden /></TileRedondo>}
        />
      </div>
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
    <div className="space-y-6 pb-6">
      <PageHeader title="Panel" subtitle={hoyLargo()} />

      <AdminMetrics />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0 space-y-3">
          <Segmented<Tab>
            ariaLabel="Sección del panel"
            value={tab}
            onChange={handleTabChange}
            options={tabs.map((t) => ({ value: t.key, label: t.label }))}
            scroll
          />

          {(isUserTab || isPlanesTab) && (
            <SearchInput
              value={search}
              onChange={handleSearch}
              placeholder={isPlanesTab ? 'Buscar usuario' : 'Buscar por nombre o correo'}
            />
          )}

          {loading && <Cargando />}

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

        {/* Accesos */}
        <GroupedList header="Administrar">
          <ListRow href="/superadmin" title="Organizaciones"
            leading={<IconTile color="var(--sys-indigo)"><IconOrganizaciones size={18} /></IconTile>} />
          <ListRow href="/superadmin/planes" title="Planes"
            leading={<IconTile color="var(--sys-orange)"><IconPlanes size={18} /></IconTile>} />
          <ListRow href="/permisos" title="Permisos"
            leading={<IconTile color="var(--sys-blue)"><IconPermisos size={18} /></IconTile>} />
          <ListRow href="/permisos?tab=catalogos" title="Catálogos"
            leading={<IconTile color="var(--sys-gray)"><List className="h-[18px] w-[18px]" aria-hidden /></IconTile>} />
        </GroupedList>
      </div>
    </div>
  );
}

/* ─── Remates Admin Tab ─── */

const AUCTION_STATUS_LABELS: Record<string, string> = {
  draft: 'Borrador', active: 'Activo', paused: 'Pausado',
  closed: 'Cerrado', sold: 'Vendido', cancelled: 'Cancelado',
};

const AUCTION_STATUS_COLORS: Record<string, string> = {
  active: 'text-sys-green-text',
  draft: 'text-label-2',
  paused: 'text-sys-orange-text',
  closed: 'text-label-2',
  sold: 'text-label-2',
  cancelled: 'text-sys-red-text',
};

function RematesAdminTab() {
  const { data: auctions, isLoading } = useAdminAuctions();
  const cancel = useAdminCancelAuction();
  const pause = useAdminPauseAuction();
  const confirm = useConfirm();

  const cancelar = async (a: Auction) => {
    const ok = await confirm({
      title: 'Cancelar remate',
      message: `Vas a cancelar “${a.title}” de ${a.seller?.name ?? '—'}. No se puede deshacer.`,
      confirmLabel: 'Cancelar remate',
      cancelLabel: 'Volver',
      danger: true,
    });
    if (ok) await cancel.mutateAsync(a.id);
  };

  if (isLoading) return <Cargando />;

  const active = auctions?.filter((a) => a.status === 'active') ?? [];
  const others = auctions?.filter((a) => a.status !== 'active') ?? [];
  const all = [...active, ...others];

  if (!all.length) {
    return <Vacio icon={<HorseHead size={44} />} title="Sin remates" />;
  }

  return (
    <GroupedList
      header={`${all.length} remate${all.length !== 1 ? 's' : ''} · ${active.length} activo${active.length !== 1 ? 's' : ''}`}
    >
      {all.map((a) => (
        <li key={a.id} className="group/row flex items-center gap-3 pl-4">
          <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] leading-[22px] text-label">{a.title}</p>
              <p className="truncate text-[15px] leading-5 text-label-2">
                {a.horse?.name ?? '—'} · {a.seller?.name ?? a.seller?.email ?? '—'}
                {a.auction_end ? ` · cierra ${fechaCorta(a.auction_end)}` : ''}
              </p>
              <p className="text-[13px] leading-[18px]">
                <span className={cn('font-semibold', AUCTION_STATUS_COLORS[a.status] ?? 'text-label-2')}>
                  {AUCTION_STATUS_LABELS[a.status] ?? a.status}
                </span>
                <span className="text-label-2"> · {a.type === 'remate' ? 'Remate' : 'Venta directa'}</span>
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              {a.status === 'active' && (
                <Accion onClick={() => pause.mutate(a.id)} disabled={pause.isPending}>Pausar</Accion>
              )}
              {!['sold', 'cancelled', 'closed'].includes(a.status) && (
                <Accion tono="peligro" onClick={() => cancelar(a)}>Cancelar</Accion>
              )}
            </div>
          </div>
        </li>
      ))}
    </GroupedList>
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
  none:   { label: 'Sin riesgo',   text: 'text-label-2',          tile: 'var(--sys-gray)' },
  low:    { label: 'Riesgo bajo',  text: 'text-label-2',          tile: 'var(--sys-blue)' },
  medium: { label: 'Riesgo medio', text: 'text-sys-orange-text',  tile: 'var(--sys-orange)' },
  high:   { label: 'Riesgo alto',  text: 'text-sys-red-text',     tile: 'var(--sys-red)' },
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

  if (isLoading) return <Cargando />;

  if (claims.length === 0) {
    return (
      <Vacio
        icon={<Check size={44} strokeWidth={1.8} />}
        title="Nada para auditar"
        message="Los claims tienen evidencia fuerte o ya se revisaron."
      />
    );
  }

  const total = data?.total ?? 0;

  return (
    <>
      <GroupedList
        header={`${total} claim${total !== 1 ? 's' : ''} para revisar`}
        footer="Claims auto-aprobados con evidencia débil o señales de fraude."
      >
        {claims.map((claim) => {
          const risk = RISK_CONFIG[claim.fraud_risk ?? 'none'];
          const isOpen = expanded === claim.id;
          const signals = claim.fraud_signals ?? [];
          const approvalLabel = APPROVAL_REASON_LABELS[claim.matched_fields?.[0] ?? ''] ?? '—';
          const principal = signals.slice().sort((x, y) => y.weight - x.weight)[0];

          return (
            <li key={claim.id} className="group/row flex gap-3 pl-4">
              <span className="flex shrink-0 pt-3.5">
                <IconTile color={risk.tile}><AlertTriangle className="h-4 w-4" strokeWidth={2.4} aria-hidden /></IconTile>
              </span>
              <div className="min-w-0 flex-1 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
                <button type="button" onClick={() => setExpanded(isOpen ? null : claim.id)}
                  aria-expanded={isOpen} className="flex w-full items-start gap-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-semibold leading-[22px] text-label">
                      {claim.horse_record?.name ?? '—'}
                    </span>
                    <span className={cn('block truncate text-[15px] leading-5', risk.text)}>
                      {risk.label}{principal ? ` · ${FRAUD_SIGNAL_LABELS[principal.key] ?? principal.key}` : ''}
                    </span>
                    <span className="block truncate text-[13px] leading-[18px] text-label-2">
                      {claim.claimant?.name ?? 'Usuario'} · coincidencia {claim.match_score ?? 0}/100
                    </span>
                  </span>
                  <ChevronDown className={cn('mt-1 h-4 w-4 shrink-0 text-chevron transition-transform', isOpen && 'rotate-180')} aria-hidden />
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-1.5 text-[15px] leading-5">
                    <p className="text-label-2">
                      {claim.claimant?.email ?? ''}
                    </p>
                    <p className="text-label-2">
                      {fechaCorta(claim.created_at)} · {claim.status === 'auto_approved' ? 'Auto-aprobado' : claim.status === 'approved' ? 'Aprobado' : claim.status}
                      {claim.needs_audit ? ' · auditoría pendiente' : ''}
                    </p>
                    <p className="text-label-2">Evidencia: <span className="text-label">{approvalLabel}</span></p>
                    {signals.map((sg) => (
                      <p key={sg.key}>
                        <span className={cn('font-semibold', sg.weight >= 3 ? 'text-sys-red-text' : sg.weight === 2 ? 'text-sys-orange-text' : 'text-label')}>
                          {FRAUD_SIGNAL_LABELS[sg.key] ?? sg.key}:
                        </span>{' '}
                        <span className="text-label-2">{sg.detail}</span>
                      </p>
                    ))}
                    {claim.registration_number && (
                      <p className="text-label-2">Registro declarado: <span className="text-label">{claim.registration_number}</span></p>
                    )}
                    {claim.claimed_birth_date && (
                      <p className="text-label-2">Nacimiento declarado: <span className="text-label">{fechaCorta(claim.claimed_birth_date + 'T12:00:00')}</span></p>
                    )}
                    {claim.document_url && (
                      <a href={claim.document_url} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-tint">
                        Ver documento <ArrowUpRight className="h-4 w-4" aria-hidden />
                      </a>
                    )}
                  </div>
                )}

                {(claim.status === 'auto_approved' || claim.status === 'approved' || claim.status === 'pending') && (
                  <div className="mt-2.5 flex gap-2">
                    {(claim.status === 'auto_approved' || claim.status === 'approved') && (
                      <Accion tono="peligro" onClick={() => { setRevokeTarget({ id: claim.id, name: claim.horse_record?.name ?? '' }); setRevokeReason(''); }}>
                        Revocar
                      </Accion>
                    )}
                    {claim.status === 'pending' && (
                      <Accion tono="tinte" onClick={() => approve.mutate(claim.id)} disabled={approve.isPending}>Aprobar</Accion>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </GroupedList>

      <Sheet
        open={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        title="Revocar claim"
        description={revokeTarget ? `${revokeTarget.name} sale de la cuenta del usuario y el registro queda libre.` : undefined}
        size="sm"
        onConfirm={async () => {
          if (!revokeTarget || !revokeReason.trim()) return;
          await revoke.mutateAsync({ claimId: revokeTarget.id, reason: revokeReason });
          setRevokeTarget(null);
        }}
        confirmLabel="Revocar"
        confirmDisabled={!revokeReason.trim()}
        confirmLoading={revoke.isPending}
      >
        <FormGroup header="Motivo">
          <div className="px-4">
            <textarea
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Obligatorio"
              aria-label="Motivo de la revocación"
              className="field-input"
              rows={3}
            />
          </div>
        </FormGroup>
      </Sheet>
    </>
  );
}

/* ─── Planes de usuarios (Pro manual) ─── */

const ROLE_LABELS: Record<string, string> = {
  propietario: 'Propietario', establecimiento: 'Establecimiento',
};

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
    return <Vacio icon={<Users className="h-11 w-11" strokeWidth={1.6} aria-hidden />} title="No hay usuarios" />;
  }

  return (
    <GroupedList>
      {users.map((u) => {
        const isPro = u.plan === 'pro';
        const m = months[u.id] ?? 1;
        const busy = isPending && pendingId === u.id;

        return (
          <li key={u.id} className="group/row flex items-center gap-3 pl-4">
            <Avatar name={u.name} size="md" />
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
              <div className="min-w-0 flex-1 basis-48">
                <p className="flex items-center gap-2 truncate text-[17px] leading-[22px] text-label">
                  <span className="truncate">{u.name}</span>
                  {isPro && <EstadoChip tono="ok">Pro</EstadoChip>}
                </p>
                <p className="truncate text-[15px] leading-5 text-label-2">{u.email}</p>
                <p className="truncate text-[13px] leading-[18px] text-label-2">
                  {ROLE_LABELS[u.role] ?? u.role} · {u.horse_count} caballos
                  {isPro && u.plan_expires_at ? ` · vence ${fechaCorta(u.plan_expires_at)}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!isPro ? (
                  <>
                    <select
                      value={m}
                      onChange={(e) => setMonths((prev) => ({ ...prev, [u.id]: Number(e.target.value) }))}
                      aria-label={`Duración para ${u.name}`}
                      className="h-[34px] cursor-pointer appearance-none rounded-full bg-fill px-3 text-[15px] text-label outline-none"
                    >
                      {[1, 3, 6, 12].map((mo) => (
                        <option key={mo} value={mo}>{mo} {mo === 1 ? 'mes' : 'meses'}</option>
                      ))}
                    </select>
                    <Accion tono="tinte" disabled={busy} onClick={() => { setPendingId(u.id); onSetPlan(u.id, 'pro', m); }}>
                      {busy ? '…' : 'Activar Pro'}
                    </Accion>
                  </>
                ) : (
                  <Accion tono="peligro" disabled={busy} onClick={() => { setPendingId(u.id); onSetPlan(u.id, 'free'); }}>
                    {busy ? '…' : 'Revocar Pro'}
                  </Accion>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </GroupedList>
  );
}
