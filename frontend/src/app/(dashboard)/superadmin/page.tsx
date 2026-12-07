'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import {
  useSuperAdminMetrics, useSuperAdminOrgs, useCreateOrgManually,
  useSetOrgPlan, useSetOrgStatus, useDeleteOrg, useVetLicenses, useSetLicenseStatus,
  useSenasaCheck,
  useSenasaConstancia,
  type SuperAdminOrg, type VetLicense,
} from '@/hooks/use-superadmin';
import { PLAN_LABELS, type OrgPlan } from '@/hooks/use-organizations';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, FormGroup, FormRow, IconTile } from '@/components/nativo/list';
import { Segmented, EstadoChip } from '@/components/nativo/controls';
import { IconOrganizaciones, IconPermisos } from '@/components/nativo/icons';
import { fechaCorta } from '@/components/nativo/caballo';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/currency';

const PAGE_SIZE = 15;

const PLANES: OrgPlan[] = ['free', 'basic', 'pro', 'enterprise'];
const DURACIONES = [1, 3, 6, 12, 24];

const STATUS_LABEL: Record<SuperAdminOrg['status'], string> = {
  active: 'Activa',
  suspended: 'Suspendida',
  trial: 'Prueba',
};
const STATUS_COLOR: Record<SuperAdminOrg['status'], { dot: string; text: string }> = {
  active: { dot: 'var(--sys-green)', text: 'text-sys-green-text' },
  trial: { dot: 'var(--sys-orange)', text: 'text-sys-orange-text' },
  suspended: { dot: 'var(--sys-red)', text: 'text-sys-red-text' },
};

type FiltroEstado = 'todas' | SuperAdminOrg['status'];

/** Fila de carga dentro de una lista agrupada. */
function FilaCargando() {
  return (
    <li className="flex items-center gap-3 px-4 py-3.5" aria-hidden="true">
      <span className="skeleton-shimmer h-10 w-10 shrink-0 rounded-[11px]" />
      <span className="flex-1 space-y-2">
        <span className="skeleton-shimmer block h-3.5 w-3/5 rounded-md" />
        <span className="skeleton-shimmer block h-3 w-2/5 rounded-md" />
      </span>
    </li>
  );
}

function mensajeError(err: unknown, fallback: string) {
  if (typeof err === 'object' && err && 'response' in err) {
    const r = (err as { response?: { data?: { message?: string } } }).response;
    if (r?.data?.message) return r.data.message;
  }
  return err instanceof Error ? err.message : fallback;
}

/* ─────────────── Crear organización ─────────────── */
function CreateOrgSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateOrgManually();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState<OrgPlan>('basic');
  const [months, setMonths] = useState('1');
  const [notes, setNotes] = useState('');
  const [orgType, setOrgType] = useState<'caballeriza' | 'haras'>('caballeriza');
  const [error, setError] = useState<string | null>(null);

  const handleClose = () => {
    onClose();
    setName(''); setEmail(''); setPlan('basic'); setMonths('1'); setNotes(''); setOrgType('caballeriza'); setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await create.mutateAsync({
        name,
        owner_email: email,
        plan,
        months: plan !== 'free' ? Number(months) : undefined,
        notes: notes || undefined,
        org_type: orgType,
      });
      handleClose();
    } catch (err) {
      setError(mensajeError(err, 'No pudimos crear la organización'));
    }
  };

  const limites: Record<OrgPlan, string> = { free: '3 caballos', basic: '15 caballos', pro: '50 caballos', enterprise: 'sin límite' };

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title="Nueva organización"
      formId="create-org-form"
      confirmLabel="Crear"
      confirmDisabled={!name || !email}
      confirmLoading={create.isPending}
    >
      <form id="create-org-form" onSubmit={handleSubmit} className="space-y-5">
        <FormGroup footer="El dueño tiene que tener cuenta en HandicApp.">
          <FormRow label="Nombre" htmlFor="org-name">
            <input id="org-name" className="field-input text-right" placeholder="Haras Los Pinos" value={name}
              onChange={(e) => setName(e.target.value)} required />
          </FormRow>
          <FormRow label="Correo" htmlFor="org-email">
            <input id="org-email" type="email" className="field-input text-right" placeholder="dueno@correo.com" value={email}
              onChange={(e) => setEmail(e.target.value)} required />
          </FormRow>
        </FormGroup>
        <FormGroup>
          <FormRow label="Tipo">
            <div className="ml-auto w-56 py-2">
              <Segmented<'caballeriza' | 'haras'> ariaLabel="Tipo de organización" value={orgType} onChange={setOrgType}
                options={[{ value: 'caballeriza', label: 'Caballeriza' }, { value: 'haras', label: 'Haras' }]} />
            </div>
          </FormRow>
          <FormRow label="Plan" htmlFor="org-plan">
            <select id="org-plan" className="field-input text-right" value={plan} onChange={(e) => setPlan(e.target.value as OrgPlan)}>
              {PLANES.map((p) => <option key={p} value={p}>{PLAN_LABELS[p]} ({limites[p]})</option>)}
            </select>
          </FormRow>
          {plan !== 'free' && (
            <FormRow label="Duración" htmlFor="org-months">
              <select id="org-months" className="field-input text-right" value={months} onChange={(e) => setMonths(e.target.value)}>
                {DURACIONES.map((m) => <option key={m} value={String(m)}>{m} {m === 1 ? 'mes' : 'meses'}</option>)}
              </select>
            </FormRow>
          )}
        </FormGroup>
        <FormGroup header="Notas internas">
          <div className="px-4">
            <textarea id="org-notes" aria-label="Notas internas" className="field-input" rows={2} value={notes}
              onChange={(e) => setNotes(e.target.value)} placeholder="Pagó por transferencia" />
          </div>
        </FormGroup>
        {error && <p role="alert" className="px-4 text-[15px] text-sys-red-text">{error}</p>}
      </form>
    </Sheet>
  );
}

/* ─────────────── Cambiar plan ─────────────── */
function ChangePlanSheet({ org, onClose }: { org: SuperAdminOrg; onClose: () => void }) {
  const set = useSetOrgPlan();
  const [plan, setPlan] = useState<OrgPlan>(org.plan);
  const [months, setMonths] = useState('1');

  const confirmar = async () => {
    await set.mutateAsync({ id: org.id, plan, months: plan !== 'free' ? Number(months) : undefined });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title="Cambiar plan" description={org.name} size="sm"
      onConfirm={confirmar} confirmLabel="Confirmar" confirmLoading={set.isPending}>
      <div className="space-y-5">
        <GroupedList>
          {PLANES.map((p) => (
            <ListRow key={p} title={PLAN_LABELS[p]} onClick={() => setPlan(p)} chevron={false}
              trailing={plan === p ? <Check /> : undefined} />
          ))}
        </GroupedList>
        {plan !== 'free' && (
          <FormGroup>
            <FormRow label="Duración" htmlFor="plan-months">
              <select id="plan-months" className="field-input text-right" value={months} onChange={(e) => setMonths(e.target.value)}>
                {DURACIONES.map((m) => <option key={m} value={String(m)}>{m} {m === 1 ? 'mes' : 'meses'}</option>)}
              </select>
            </FormRow>
          </FormGroup>
        )}
      </div>
    </Sheet>
  );
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 text-tint">
      <path d="M5 12.5 10 17.5 19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ─────────────── Acciones de una organización ─────────────── */
function OrgActionsSheet({
  org, onClose, onPlan, onToggleStatus, onDelete,
}: {
  org: SuperAdminOrg | null;
  onClose: () => void;
  onPlan: (o: SuperAdminOrg) => void;
  onToggleStatus: (o: SuperAdminOrg) => void;
  onDelete: (o: SuperAdminOrg) => void;
}) {
  if (!org) return null;
  const expired = org.plan_expires_at && new Date(org.plan_expires_at) < new Date();
  return (
    <Sheet open onClose={onClose} title={org.name} size="sm">
      <div className="space-y-5">
        <GroupedList>
          <ListRow title="Dueño" value={org.owner?.name ?? '—'} />
          {org.owner && <ListRow title="Correo" value={org.owner.email} />}
          <ListRow title="Plan" value={PLAN_LABELS[org.plan]} />
          <ListRow title="Estado" value={STATUS_LABEL[org.status]} />
          <ListRow title="Uso" value={`${org.horse_count} caballos · ${org.member_count} miembros`} />
          <ListRow title="Ingreso" value={org.monthly_revenue_ars > 0 ? `${formatMoney(org.monthly_revenue_ars)}/mes` : 'Sin cargo'} />
          {org.plan_expires_at && (
            <ListRow title={expired ? 'Venció' : 'Vence'} value={<span className={expired ? 'text-sys-red-text' : undefined}>{fechaCorta(org.plan_expires_at)}</span>} />
          )}
        </GroupedList>
        <GroupedList>
          <ListRow title="Cambiar plan" tint onClick={() => onPlan(org)} chevron={false} />
          <ListRow title={org.status === 'active' ? 'Suspender' : 'Reactivar'} tint onClick={() => onToggleStatus(org)} chevron={false} />
        </GroupedList>
        <GroupedList footer="Los caballos quedan sin organización. No se borran usuarios ni eventos.">
          <ListRow title="Eliminar organización" destructive onClick={() => onDelete(org)} chevron={false} />
        </GroupedList>
      </div>
    </Sheet>
  );
}

/* ─────────────── Matrículas pendientes ─────────────── */
const SENASA_URL =
  'https://aps2.senasa.gov.ar/registros/faces/publico/personas/tc_veterinariospublico.jsp';

const SENASA_CONSTANCIA_URL =
  'https://aps2.senasa.gov.ar/registros/faces/publico/personas/tc_constanciaacreditacion.jsp';

/** Constancia de acreditación por DNI: el admin tipea el DNI y se consulta a pedido. */
function ConstanciaPorDni({ vetId }: { vetId: string }) {
  const [dni, setDni] = useState('');
  const consulta = useSenasaConstancia(vetId);
  const r = consulta.data;
  return (
    <div className="space-y-3">
      <FormGroup header="Constancia de acreditación" footer="Consulta puntual por DNI en el registro público de SENASA. Orientativa.">
        <FormRow label="DNI" htmlFor="senasa-dni">
          <input id="senasa-dni" inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 9))}
            placeholder="Sin puntos" className="field-input" />
          <button type="button" disabled={dni.length < 6 || consulta.isPending} onClick={() => consulta.mutate(dni)}
            className="shrink-0 text-[15px] font-semibold text-tint disabled:opacity-40">
            {consulta.isPending ? 'Consultando…' : 'Consultar'}
          </button>
        </FormRow>
      </FormGroup>
      {consulta.isError || (r && r.available === false) ? (
        <GroupedList>
          <ListRow title="No se pudo consultar" subtitle={`${r && r.available === false ? r.hint : 'SENASA no respondió.'} Verificá a mano.`}
            trailing={<ExternalLink className="h-4 w-4 shrink-0 text-tint" aria-hidden />}
            onClick={() => window.open(SENASA_CONSTANCIA_URL, '_blank', 'noopener,noreferrer')} chevron={false} />
        </GroupedList>
      ) : r && r.available === true ? (
        <GroupedList header={r.found ? `Acreditado · ${r.matches.length}` : undefined}>
          {r.found ? r.matches.map((m, i) => (
            <ListRow key={`${m.cuit ?? m.name}-${i}`} title={m.name}
              subtitle={[m.cuit && `CUIT ${m.cuit}`, m.province, m.locality].filter(Boolean).join(' · ') || '—'} chevron={false} />
          )) : (
            <ListRow title="Sin constancia para ese DNI" subtitle="Puede no estar acreditado o el DNI estar mal tipeado." chevron={false} />
          )}
        </GroupedList>
      ) : null}
    </div>
  );
}

function SenasaCheckSheet({ vet, onClose }: { vet: VetLicense | null; onClose: () => void }) {
  const { data, isFetching, isError, refetch } = useSenasaCheck(vet?.id ?? null);

  // Dispara la consulta cada vez que se abre para un vet.
  useEffect(() => {
    if (vet) refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vet?.id]);

  if (!vet) return null;

  const resultado = (() => {
    if (isFetching || (!data && !isError)) {
      return (
        <div className="flex items-center gap-3 rounded-[26px] bg-surface px-4 py-4 text-[15px] text-label-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-fill-2 border-t-label-2" aria-hidden />
          Consultando SENASA…
        </div>
      );
    }
    if (isError || (data && data.available === false)) {
      return (
        <GroupedList>
          <ListRow leading={<IconTile color="var(--sys-orange)"><span className="text-[15px] font-extrabold">!</span></IconTile>}
            title="No se pudo consultar"
            subtitle={`${data && data.available === false ? data.hint : 'SENASA no respondió.'} Verificá a mano.`} />
        </GroupedList>
      );
    }
    if (data && data.available === true && data.found) {
      return (
        <GroupedList
          header={`${data.matches.length} coincidencia${data.matches.length === 1 ? '' : 's'}${data.truncated ? ' (primeras 10)' : ''}`}
          footer={`Para “${data.query}”. Confirmá que corresponda al veterinario.`}
        >
          {data.matches.map((m, i) => (
            <ListRow key={`${m.cuit ?? m.name}-${i}`}
              leading={<IconTile color="var(--sys-green)"><span className="text-[13px] font-bold">{i + 1}</span></IconTile>}
              title={m.name}
              subtitle={[m.cuit, m.province].filter(Boolean).join(' · ') || '—'} />
          ))}
        </GroupedList>
      );
    }
    if (data && data.available === true && !data.found) {
      return (
        <GroupedList footer="Puede ser por diferencias de nombre o provincia. Verificá antes de rechazar.">
          <ListRow leading={<IconTile color="var(--sys-red)"><span className="text-[15px] font-extrabold">!</span></IconTile>}
            title="No figura acreditado" subtitle={`Sin coincidencias para “${data.query}”`} />
        </GroupedList>
      );
    }
    return null;
  })();

  return (
    <Sheet open onClose={onClose} title="Cruce con SENASA"
      description={`${vet.name}${vet.vet_province ? ` · ${vet.vet_province}` : ''}`}>
      <div className="space-y-5">
        {resultado}
        <p className="px-4 text-[13px] leading-[18px] text-label-2">
          Resultado orientativo. La decisión de aprobar o rechazar es tuya.
        </p>
        <ConstanciaPorDni vetId={vet.id} />
        <GroupedList>
          <ListRow title="Abrir buscador de SENASA" tint chevron={false}
            trailing={<ExternalLink className="h-4 w-4 shrink-0 text-tint" aria-hidden />}
            onClick={() => window.open(SENASA_URL, '_blank', 'noopener,noreferrer')} />
        </GroupedList>
      </div>
    </Sheet>
  );
}

function VetLicensesSection() {
  const { data: licenses, isLoading } = useVetLicenses();
  const setStatus = useSetLicenseStatus();
  const [senasaVet, setSenasaVet] = useState<VetLicense | null>(null);

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3 pl-5 pr-1">
        <h2 className="text-[15px] font-semibold leading-5 text-label">Matrículas pendientes</h2>
        <a href={SENASA_URL} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[15px] text-tint">
          SENASA <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <ul className="overflow-hidden rounded-[26px] bg-surface">
        {isLoading ? (
          <FilaCargando />
        ) : !licenses?.length ? (
          <li className="px-4 py-5 text-center text-[15px] text-label-2">No hay matrículas para validar</li>
        ) : (
          licenses.map((l) => (
            <li key={l.id} className="group/row flex gap-3 pl-4">
              <span className="flex shrink-0 items-start pt-3">
                <IconTile color="var(--sys-indigo)">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" stroke="currentColor" strokeWidth="2.2" /><path d="M7.5 10h4M7.5 14h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
                </IconTile>
              </span>
              <div className="min-w-0 flex-1 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
                <p className="truncate text-[17px] leading-[22px] text-label">{l.name}</p>
                <p className="truncate text-[15px] leading-5 text-label-2">
                  {[l.vet_license_number ? `MP ${l.vet_license_number}` : 'Sin matrícula', l.vet_province].filter(Boolean).join(' · ')}
                </p>
                <p className="truncate text-[13px] leading-[18px] text-label-3">{l.email}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button size="sm" loading={setStatus.isPending}
                    onClick={() => setStatus.mutate({ userId: l.id, status: 'approved' })}>Aprobar</Button>
                  <Button size="sm" variant="outline" className="text-sys-red-text" loading={setStatus.isPending}
                    onClick={() => setStatus.mutate({ userId: l.id, status: 'rejected' })}>Rechazar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setSenasaVet(l)}>SENASA</Button>
                  {l.vet_license_url ? (
                    <a href={l.vet_license_url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex h-[34px] items-center gap-1 px-1 text-[15px] font-semibold text-tint">
                      Foto <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  ) : (
                    <span className="px-1 text-[13px] text-label-3">Sin foto</span>
                  )}
                </div>
              </div>
            </li>
          ))
        )}
      </ul>
      <SenasaCheckSheet vet={senasaVet} onClose={() => setSenasaVet(null)} />
    </section>
  );
}

/* ─────────────── Página: Organizaciones ─────────────── */
export default function SuperAdminPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [estado, setEstado] = useState<FiltroEstado>('todas');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<SuperAdminOrg | null>(null);
  const [editingPlan, setEditingPlan] = useState<SuperAdminOrg | null>(null);

  const { data: rawMetrics } = useSuperAdminMetrics();
  const metrics = rawMetrics && typeof rawMetrics.total_organizations === 'number' ? rawMetrics : undefined;
  const { data: orgs, isLoading } = useSuperAdminOrgs({ search, plan: planFilter });
  const setStatus = useSetOrgStatus();
  const deleteOrg = useDeleteOrg();

  const visibles = useMemo(
    () => (orgs ?? []).filter((o) => estado === 'todas' || o.status === estado),
    [orgs, estado],
  );
  const lastPage = Math.max(1, Math.ceil(visibles.length / PAGE_SIZE));
  const pagedOrgs = useMemo(() => visibles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [visibles, page]);

  if (user?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center px-8 py-20 text-center">
        <IconTile color="var(--sys-gray)" size={36}><IconPermisos size={20} /></IconTile>
        <h1 className="mt-4 text-[20px] font-semibold text-label">Acceso restringido</h1>
        <p className="mt-1 text-[15px] text-label-2">Solo el equipo de HandicApp puede entrar acá.</p>
      </div>
    );
  }

  const toggleStatus = (o: SuperAdminOrg) => {
    setStatus.mutate({ id: o.id, status: o.status === 'active' ? 'suspended' : 'active' });
    setSelected(null);
  };

  const eliminar = async (o: SuperAdminOrg) => {
    setSelected(null);
    const ok = await confirm({
      title: `¿Eliminar ${o.name}?`,
      message: 'Los caballos quedan sin organización. No se borran usuarios ni eventos.',
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok) await deleteOrg.mutateAsync(o.id);
  };

  const filtrado = !!(search || planFilter || estado !== 'todas');
  const subtitulo = metrics
    ? `${metrics.total_organizations} en total · ${formatMoney(metrics.mrr_ars)} por mes`
    : 'Todas las cuentas de la plataforma';

  return (
    <div className="space-y-6 pb-6">
      <PageHeader
        title="Organizaciones"
        subtitle={subtitulo}
        action={<Button onClick={() => setShowCreate(true)}>Nueva organización</Button>}
      />

      <div className="space-y-3">
        <label className="flex h-10 items-center gap-2 rounded-full bg-fill px-3.5">
          <Search className="h-[18px] w-[18px] shrink-0 text-label-3" aria-hidden />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Buscar por nombre o correo"
            aria-label="Buscar organizaciones"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-label outline-none placeholder:text-label-3"
          />
        </label>
        <Segmented<FiltroEstado>
          ariaLabel="Estado"
          value={estado}
          onChange={(v) => { setEstado(v); setPage(1); }}
          options={[
            { value: 'todas', label: 'Todas' },
            { value: 'active', label: 'Activas' },
            { value: 'trial', label: 'Prueba' },
            { value: 'suspended', label: 'Suspendidas' },
          ]}
        />
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between gap-3 pl-5">
          <h2 className="text-[15px] font-semibold leading-5 text-label">
            {isLoading ? 'Organizaciones' : `${visibles.length} organizacion${visibles.length === 1 ? '' : 'es'}`}
          </h2>
          <select
            value={planFilter}
            onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }}
            aria-label="Filtrar por plan"
            className="h-[34px] cursor-pointer appearance-none rounded-full bg-fill px-3.5 text-[15px] font-semibold text-label outline-none"
          >
            <option value="">Todos los planes</option>
            {PLANES.map((p) => <option key={p} value={p}>{PLAN_LABELS[p]}</option>)}
          </select>
        </div>

        <ul className="overflow-hidden rounded-[26px] bg-surface">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <FilaCargando key={i} />)
          ) : pagedOrgs.length === 0 ? (
            <li className="flex flex-col items-center px-6 py-10 text-center">
              <IconOrganizaciones size={44} className="text-label-3" />
              <p className="mt-3 text-[17px] font-semibold text-label">
                {filtrado ? 'Nada con esos filtros' : 'Todavía no hay organizaciones'}
              </p>
              {filtrado && (
                <button type="button" className="mt-2 text-[15px] text-tint"
                  onClick={() => { setSearch(''); setPlanFilter(''); setEstado('todas'); setPage(1); }}>
                  Limpiar filtros
                </button>
              )}
            </li>
          ) : (
            pagedOrgs.map((o) => {
              const expired = o.plan_expires_at && new Date(o.plan_expires_at) < new Date();
              const st = STATUS_COLOR[o.status];
              return (
                <li key={o.id} className="group/row">
                  <button type="button" onClick={() => setSelected(o)}
                    className="flex w-full items-start gap-3 pl-4 text-left transition-colors hover:bg-[rgba(118,118,128,0.06)] active:bg-fill">
                    <Avatar name={o.name} size="md" shape="rounded"
                      className={cn('mt-3 !rounded-[11px]', o.status === 'suspended' && 'opacity-50')} />
                    <span className="min-w-0 flex-1 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[17px] font-semibold leading-[22px] text-label">{o.name}</span>
                        <span className={cn('inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold', st.text)}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: st.dot }} aria-hidden />
                          {STATUS_LABEL[o.status]}
                        </span>
                      </span>
                      {o.owner && <span className="block truncate text-[15px] leading-5 text-label-2">{o.owner.email}</span>}
                      <span className="mt-0.5 flex items-baseline justify-between gap-2 text-[15px] leading-5">
                        <span className="truncate text-label-2">
                          <span className="font-semibold text-label">{PLAN_LABELS[o.plan]}</span> · {o.horse_count} caballos · {o.member_count} miembros
                        </span>
                        <span className="shrink-0 text-right">
                          {expired ? (
                            <span className="font-semibold text-sys-red-text">Vencido</span>
                          ) : o.monthly_revenue_ars > 0 ? (
                            <span className="font-semibold tabular-nums text-label">{formatMoney(o.monthly_revenue_ars)}</span>
                          ) : (
                            <span className="text-label-3">Sin cargo</span>
                          )}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        {visibles.length > PAGE_SIZE && (
          <div className="mt-3 flex items-center justify-between px-5 text-[13px] text-label-2">
            <span className="tabular-nums">
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(visibles.length, page * PAGE_SIZE)} de {visibles.length}
            </span>
            <span className="flex items-center gap-1">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}
                className="h-[34px] rounded-full bg-fill px-3.5 text-[15px] font-semibold text-label disabled:opacity-40">Anterior</button>
              <button type="button" disabled={page >= lastPage} onClick={() => setPage(page + 1)}
                className="h-[34px] rounded-full bg-fill px-3.5 text-[15px] font-semibold text-label disabled:opacity-40">Siguiente</button>
            </span>
          </div>
        )}
        {!isLoading && pagedOrgs.length > 0 && (
          <p className="mt-2 px-5 text-[13px] leading-[18px] text-label-2">Montos por mes. Tocá una organización para cambiar el plan, suspenderla o eliminarla.</p>
        )}
      </section>

      {metrics?.by_plan && (
        <div className="flex flex-wrap gap-2 px-1">
          {PLANES.map((p) => (
            <EstadoChip key={p} tono="neutro">{PLAN_LABELS[p]} · {metrics.by_plan[p] ?? 0}</EstadoChip>
          ))}
        </div>
      )}

      <VetLicensesSection />

      <CreateOrgSheet open={showCreate} onClose={() => setShowCreate(false)} />
      <OrgActionsSheet
        org={selected}
        onClose={() => setSelected(null)}
        onPlan={(o) => { setSelected(null); setEditingPlan(o); }}
        onToggleStatus={toggleStatus}
        onDelete={eliminar}
      />
      {editingPlan && <ChangePlanSheet key={editingPlan.id} org={editingPlan} onClose={() => setEditingPlan(null)} />}
    </div>
  );
}
