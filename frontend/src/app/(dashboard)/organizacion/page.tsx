'use client';

import { getErrorMessage } from '@/lib/errors';
import { useState } from 'react';
import { Check, Copy, KeyRound, Mail, MessageCircle, Plus, UserPlus, X } from 'lucide-react';
import { OrganizationIllustration } from '@/components/illustrations';
import {
  useMyOrganizations, useOrganization, useOrgInvitations,
  useCreateInvitation, useCancelInvitation, useRemoveMember, useChangeMemberRole,
  useJoinRequests, useApproveJoinRequest, useRejectJoinRequest, useRequestJoin, useUpdateOrganization,
  ROLE_LABELS, PLAN_LABELS, type OrgRole, type OrgJoinRequest, type OrgMember,
} from '@/hooks/use-organizations';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { useConfirm } from '@/lib/confirm-context';
import { PageHeader, EmptyState, Button, OrganizacionSkeleton, Avatar } from '@/components/ui';
import { ErrorState } from '@/components/ui/error-state';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, IconTile, FormGroup, FormRow } from '@/components/nativo/list';
import { Progress } from '@/components/nativo/controls';
import { IconCaballo, IconTilde } from '@/components/nativo/icons';
import { fechaCorta, fechaLarga } from '@/components/nativo/caballo';
import { cn } from '@/lib/cn';
import { useCobrosActivos } from '@/hooks/use-plan';
import {
  BotonConsultarSenasa, errorRenspa, limpiarRenspa, renspaParaGuardar,
} from '@/components/identificacion';

const TIPO_ORG = {
  caballeriza: { titulo: 'Caballeriza', desc: 'Pensión, club o escuela' },
  haras: { titulo: 'Haras', desc: 'Cría: servicios, preñeces y partos' },
} as const;
type TipoOrg = keyof typeof TIPO_ORG;

/** Tipo del establecimiento: el haras suma Reproducción. Cambiarlo no borra nada (docs/HARAS.md). */
function TipoOrgRow({ orgId, tipo, editable }: { orgId: string; tipo: TipoOrg; editable: boolean }) {
  const update = useUpdateOrganization(orgId);
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const elegir = async (t: TipoOrg) => {
    if (t === tipo) { setAbierto(false); return; }
    try {
      await update.mutateAsync({ org_type: t });
      toast.success(t === 'haras' ? 'Ahora es un haras: tenés Reproducción en el menú' : 'Ahora es una caballeriza');
      setAbierto(false);
    } catch (err) {
      toast.error(getErrorMessage(err, 'No se pudo cambiar el tipo'));
    }
  };
  return (
    <>
      <ListRow title="Tipo" value={TIPO_ORG[tipo].titulo} onClick={editable ? () => setAbierto(true) : undefined} chevron={editable} />
      <Sheet open={abierto} onClose={() => setAbierto(false)} title="Tipo de establecimiento" size="sm" bodyClassName="px-4 pb-6 pt-2">
        <GroupedList footer="Cambiar el tipo no borra nada.">
          {(Object.keys(TIPO_ORG) as TipoOrg[]).map((t) => (
            <ListRow key={t} title={TIPO_ORG[t].titulo} subtitle={TIPO_ORG[t].desc} onClick={() => elegir(t)} disabled={update.isPending} chevron={false}
              trailing={t === tipo ? <Check className="h-5 w-5 shrink-0 text-tint" aria-hidden /> : undefined} />
          ))}
        </GroupedList>
      </Sheet>
    </>
  );
}

/** RENSPA de la caballeriza: lo ven todos los miembros, lo edita el admin. */
function RenspaGroup({ orgId, renspa, editable, tipo }: { orgId: string; renspa: string | null; editable: boolean; tipo: TipoOrg }) {
  const update = useUpdateOrganization(orgId);
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [valor, setValor] = useState('');
  const error = errorRenspa(valor);

  return (
    <>
      <GroupedList
        header="Establecimiento"
        headerAction={editable ? (
          <button type="button" onClick={() => { setValor(renspa ?? ''); setAbierto(true); }} className="text-[15px] text-tint">
            {renspa ? 'Editar RENSPA' : 'Agregar RENSPA'}
          </button>
        ) : undefined}
        footer="Vale para los caballos sin RENSPA propio."
      >
        <TipoOrgRow orgId={orgId} tipo={tipo} editable={editable} />
        <ListRow
          title="RENSPA"
          subtitle={renspa ? <span className="font-mono">{renspa}</span> : 'Sin cargar'}
          trailing={<BotonConsultarSenasa renspa={renspa} />}
          chevron={false}
        />
      </GroupedList>
      <Sheet
        open={abierto}
        onClose={() => setAbierto(false)}
        title="RENSPA del establecimiento"
        size="md"
        formId="form-renspa"
        confirmLoading={update.isPending}
        bodyClassName="px-4 pb-6 pt-2"
      >
        <form
          id="form-renspa"
          onSubmit={async (e) => {
            e.preventDefault();
            if (error) return;
            try {
              await update.mutateAsync({ renspa: renspaParaGuardar(valor) });
              toast.success('RENSPA guardado');
              setAbierto(false);
            } catch (err) {
              toast.error(getErrorMessage(err, 'No se pudo guardar el RENSPA'));
            }
          }}
          className="space-y-4"
        >
          <FormGroup footer={error ? <span role="alert" className="text-sys-red-text">{error}</span> : 'Formato de SENASA: NN.NNN.N.NNNNN/NN. Podés pegarlo con o sin puntos.'}>
            <FormRow label="RENSPA" htmlFor="org-renspa">
              <input
                id="org-renspa"
                type="text"
                inputMode="numeric"
                value={valor}
                onChange={(e) => setValor(limpiarRenspa(e.target.value))}
                placeholder="NN.NNN.N.NNNNN/NN"
                aria-invalid={!!error}
                className="field-input font-mono"
                autoFocus
              />
            </FormRow>
          </FormGroup>
          <button type="submit" disabled={update.isPending || !!error} className="btn-primary h-[52px] w-full text-[17px] sm:hidden">
            {update.isPending ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      </Sheet>
    </>
  );
}

const ROLE_OPTIONS: { value: OrgRole; label: string; desc: string }[] = [
  { value: 'staff',      label: 'Staff',          desc: 'Gestiona caballos y eventos' },
  { value: 'owner_role', label: 'Propietario',    desc: 'Ve solo sus caballos' },
  { value: 'vet',        label: 'Veterinario',    desc: 'Ve los caballos que tiene asignados' },
  { value: 'encargado',  label: 'Encargado',      desc: 'Caballos, eventos y agenda; sin facturación' },
  { value: 'jinete',     label: 'Jinete',         desc: 'Ve sus caballos y carga entrenamientos' },
  { value: 'peon',       label: 'Peón',           desc: 'Carga tareas de sus caballos' },
  { value: 'admin',      label: 'Administrador',  desc: 'Control total de la caballeriza' },
];

// Cupo de caballos por plan (el nombre comercial sale del mapa canónico PLAN_LABELS).
const PLAN_HORSES: Record<string, string> = {
  free:       '3 caballos',
  basic:      '15 caballos',
  pro:        '50 caballos',
  enterprise: 'Sin límite',
};

// Roles habilitados al aprobar una solicitud de ingreso.
const JOIN_ROLE_OPTIONS: { value: OrgRole; label: string }[] = [
  { value: 'jinete',    label: 'Jinete' },
  { value: 'peon',      label: 'Peón' },
  { value: 'encargado', label: 'Encargado' },
  { value: 'vet',       label: 'Veterinario' },
];

const IconCorona = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 7.5 7.5 11 12 4l4.5 7L21 7.5 19 18H5L3 7.5ZM5 20h14v1.5H5V20Z" /></svg>
);

/* ─── Plan ─── */
function PlanGroup({
  plan, horseCount, horseLimit, expiresAt,
}: { plan: string; horseCount: number; horseLimit: number | null; expiresAt: string | null }) {
  const isPro = plan !== 'free';
  const cerca = !!horseLimit && horseCount / horseLimit >= 0.8;

  return (
    <GroupedList header="Plan" footer={cerca ? 'Estás cerca del límite de caballos.' : undefined}>
      <ListRow
        leading={<IconTile color="var(--sys-indigo)">{IconCorona}</IconTile>}
        title="Plan"
        value={PLAN_LABELS[plan] ?? plan}
        subtitle={PLAN_HORSES[plan]}
      />
      <li className="group/row flex items-center gap-3 pl-4">
        <span className="flex shrink-0 py-2.5"><IconTile color="var(--sys-purple)"><IconCaballo size={18} /></IconTile></span>
        <div className="min-w-0 flex-1 border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[17px] text-label">Caballos</span>
            <span className={cn('text-[17px]', cerca ? 'text-sys-orange-text' : 'text-label-2')}>
              {horseLimit ? `${horseCount} de ${horseLimit}` : `${horseCount} · sin límite`}
            </span>
          </div>
          {horseLimit ? <Progress value={horseCount} max={horseLimit} className="mt-2" /> : null}
        </div>
      </li>
      {expiresAt && isPro && <ListRow title="Renueva" value={fechaLarga(expiresAt)} />}
      {!isPro && <ListRow title="Mejorar plan" tint href="/perfil?tab=plan" />}
    </GroupedList>
  );
}

/* ─── Hoja: invitar ─── */
function InviteSheet({ orgId, open, onClose }: { orgId: string; open: boolean; onClose: () => void }) {
  const create = useCreateInvitation(orgId);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('staff');
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const reset = () => {
    setEmail('');
    setRole('staff');
    setCreatedLink(null);
    setCopied(false);
    setEmailError(null);
    setSubmitError(null);
  };

  const handleClose = () => {
    onClose();
    reset();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
      setEmailError('Ingresá un email válido');
      return;
    }
    setEmailError(null);
    setSubmitError(null);
    try {
      const inv = await create.mutateAsync({ email: trimmed, role_in_org: role });
      setCreatedLink(`${window.location.origin}/invitacion/${inv.token}`);
    } catch (err) {
      const msg = getErrorMessage(err, 'No pudimos generar la invitación');
      setSubmitError(msg);
    }
  };

  const handleCopy = async () => {
    if (!createdLink) return;
    await navigator.clipboard.writeText(createdLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      title={createdLink ? 'Invitación lista' : 'Invitar'}
      size="md"
      formId={createdLink ? undefined : 'invite-form'}
      onConfirm={createdLink ? handleClose : undefined}
      confirmLabel={createdLink ? 'Listo' : 'Generar invitación'}
      confirmLoading={create.isPending}
      confirmDisabled={!createdLink && !email.trim()}
    >
      {!createdLink ? (
        <form id="invite-form" onSubmit={handleSubmit} className="space-y-5">
          <FormGroup footer={emailError ? <span className="text-sys-red-text">{emailError}</span> : 'Le generamos un link para que entre.'}>
            <FormRow label="Email" htmlFor="inv-email">
              <input
                id="inv-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                className="field-input"
                placeholder="nombre@email.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError(null); }}
                required
              />
            </FormRow>
          </FormGroup>

          <fieldset>
            <legend className="mb-2 pl-5 text-[15px] font-semibold text-label">Rol</legend>
            <div className="overflow-hidden rounded-[26px] bg-surface">
              {ROLE_OPTIONS.map((opt) => (
                <label key={opt.value} className="group/row flex cursor-pointer items-center gap-3 pl-4 hover:bg-[rgba(118,118,128,0.06)]">
                  <input
                    type="radio"
                    name="role"
                    value={opt.value}
                    checked={role === opt.value}
                    onChange={() => setRole(opt.value)}
                    className="sr-only"
                  />
                  <span className="flex min-w-0 flex-1 items-center gap-3 border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[17px] leading-[22px] text-label">{opt.label}</span>
                      <span className="mt-0.5 block text-[13px] leading-[18px] text-label-2">{opt.desc}</span>
                    </span>
                    <span className={cn('shrink-0 text-tint', role !== opt.value && 'invisible')}><IconTilde size={20} /></span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {submitError && <p className="px-5 text-[13px] text-sys-red-text" role="alert">{submitError}</p>}
        </form>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-2 pt-2 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--sys-green)] text-white"><IconTilde size={28} /></span>
            <p className="text-[15px] text-label-2">Compartí el link. Vale 7 días.</p>
          </div>
          <div className="break-all rounded-[26px] bg-surface px-4 py-3.5 font-mono text-[13px] leading-[18px] text-label">{createdLink}</div>
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={handleCopy} iconLeft={<Copy className="h-4 w-4" />}>
              {copied ? 'Copiado' : 'Copiar link'}
            </Button>
            <Button
              variant="secondary"
              iconLeft={<MessageCircle className="h-4 w-4" />}
              onClick={() =>
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(`Te invito a HandicApp: ${createdLink}`)}`,
                  '_blank',
                )
              }
            >
              WhatsApp
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ─── Hoja: miembro (cambiar rol, quitar) ─── */
function MemberSheet({
  member, isMe, onClose, onChangeRole, onRemove,
}: {
  member: OrgMember | null;
  isMe: boolean;
  onClose: () => void;
  onChangeRole: (role: OrgRole) => void;
  onRemove: () => void;
}) {
  return (
    <Sheet open={!!member} onClose={onClose} title="Miembro" size="md">
      {member && (
        <div className="space-y-5">
          <div className="flex flex-col items-center gap-2 pt-1 text-center">
            <Avatar name={member.user.name} avatarUrl={member.user.avatar_url} avatarColor={member.user.avatar_color} size="xl" />
            <div>
              <p className="text-[20px] font-semibold leading-6 text-label">{member.user.name}</p>
              <p className="text-[15px] text-label-2">{member.user.email}</p>
            </div>
          </div>
          <GroupedList header="Rol">
            {ROLE_OPTIONS.map((opt) => (
              <ListRow
                key={opt.value}
                title={opt.label}
                subtitle={opt.desc}
                onClick={() => onChangeRole(opt.value)}
                trailing={<span className={cn('shrink-0 text-tint', member.role_in_org !== opt.value && 'invisible')}><IconTilde size={20} /></span>}
              />
            ))}
          </GroupedList>
          {!isMe && (
            <GroupedList>
              <ListRow title="Quitar de la caballeriza" destructive onClick={onRemove} />
            </GroupedList>
          )}
        </div>
      )}
    </Sheet>
  );
}

/* ─── Código de la caballeriza ─── */
function JoinCodeGroup({ code }: { code: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success('Código copiado');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section>
      <h2 className="group-header">Código de la caballeriza</h2>
      <div className="flex items-center justify-between gap-3 rounded-[26px] bg-surface py-3 pl-5 pr-3">
        <span className="truncate font-mono text-[28px] font-bold tracking-[0.18em] text-label">{code}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-tint-soft px-3.5 text-[15px] font-semibold text-tint"
        >
          {copied ? <IconTilde size={16} /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <p className="mt-2 px-5 text-[13px] leading-[18px] text-label-2">Con este código piden entrar; vos aprobás.</p>
    </section>
  );
}

/* ─── Solicitudes de ingreso (admin) ─── */
function JoinRequestRow({
  req, onApprove, onReject, loading,
}: {
  req: OrgJoinRequest;
  onApprove: (role: OrgRole) => void;
  onReject: () => void;
  loading: boolean;
}) {
  const [role, setRole] = useState<OrgRole>('jinete');
  return (
    <li className="group/row flex gap-3 pl-4">
      <span className="shrink-0 pt-3"><Avatar name={req.requester.name} size="md" /></span>
      <div className="min-w-0 flex-1 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold leading-[22px] text-label">{req.requester.name}</p>
            <p className="truncate text-[15px] leading-5 text-label-2">{req.requester.email}</p>
          </div>
          <span className="shrink-0 text-[15px] text-label-2">{fechaCorta(req.created_at)}</span>
        </div>
        {req.message && <p className="mt-1.5 line-clamp-3 text-[15px] leading-5 text-label">“{req.message}”</p>}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`jr-role-${req.id}`}>Rol para {req.requester.name}</label>
          <select
            id={`jr-role-${req.id}`}
            value={role}
            onChange={(e) => setRole(e.target.value as OrgRole)}
            className="h-[34px] appearance-none rounded-full bg-fill pl-3.5 pr-8 text-[15px] font-semibold text-label"
          >
            {JOIN_ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" className="pointer-events-none -ml-7 mr-2 text-label-3"><path d="m7 15 5 5 5-5M7 9l5-5 5 5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="flex-1" />
          <button
            type="button"
            onClick={onReject}
            aria-label={`Rechazar solicitud de ${req.requester.name}`}
            className="h-[34px] rounded-full bg-fill px-3.5 text-[15px] font-semibold text-label"
          >
            Rechazar
          </button>
          <button
            type="button"
            onClick={() => onApprove(role)}
            disabled={loading}
            className="h-[34px] rounded-full bg-tint px-3.5 text-[15px] font-semibold text-white disabled:opacity-50"
          >
            {loading ? '…' : 'Aprobar'}
          </button>
        </div>
      </div>
    </li>
  );
}

function JoinRequestsGroup({ orgId, className }: { orgId: string; className?: string }) {
  const toast = useToast();
  const { data: requests } = useJoinRequests(orgId);
  const approve = useApproveJoinRequest(orgId);
  const reject = useRejectJoinRequest(orgId);

  const pending = (requests ?? []).filter((r) => r.status === 'pending');
  if (pending.length === 0) return null;

  return (
    <GroupedList className={className} header={`Solicitudes de ingreso · ${pending.length}`} footer="Al aprobar, elegís su rol.">
      {pending.map((req) => (
        <JoinRequestRow
          key={req.id}
          req={req}
          loading={approve.isPending}
          onApprove={async (role) => {
            try {
              await approve.mutateAsync({ requestId: req.id, role_in_org: role });
              toast.success(`${req.requester.name} se unió a la caballeriza`);
            } catch {
              toast.error('No pudimos aprobar la solicitud');
            }
          }}
          onReject={async () => {
            try {
              await reject.mutateAsync(req.id);
              toast.success('Solicitud rechazada');
            } catch {
              toast.error('No pudimos rechazar la solicitud');
            }
          }}
        />
      ))}
    </GroupedList>
  );
}

/* ─── Unirme con código (sin caballeriza) ─── */
function JoinOrgGroup() {
  const toast = useToast();
  const requestJoin = useRequestJoin();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Ingresá el código de la caballeriza');
      return;
    }
    setError(null);
    try {
      await requestJoin.mutateAsync({ join_code: trimmed });
      setSent(true);
      setCode('');
      toast.success('Solicitud enviada, esperá la aprobación');
    } catch (err) {
      const msg = getErrorMessage(err, 'No pudimos enviar la solicitud');
      setError(msg);
    }
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-[26px] bg-surface px-6 py-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--sys-green)] text-white"><IconTilde size={28} /></span>
        <p className="mt-1 text-[20px] font-semibold leading-6 text-label">Solicitud enviada</p>
        <p className="text-[15px] leading-5 text-label-2">Vas a poder entrar cuando la aprueben.</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setSent(false)}>
          Enviar otra
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <FormGroup
        header="Unirme a una caballeriza"
        footer={error ? <span className="text-sys-red-text">{error}</span> : 'Pedile el código a tu establecimiento.'}
      >
        <FormRow label={<span className="flex items-center gap-2"><IconTile color="var(--sys-gray)"><KeyRound size={16} aria-hidden /></IconTile>Código</span>} htmlFor="join-code">
          <input
            id="join-code"
            className="field-input font-mono uppercase tracking-widest"
            placeholder="ABC123"
            autoCapitalize="characters"
            value={code}
            onChange={(e) => { setCode(e.target.value); setError(null); }}
          />
          <Button type="submit" size="sm" className="shrink-0" loading={requestJoin.isPending} disabled={!code.trim()}>
            Enviar
          </Button>
        </FormRow>
      </FormGroup>
    </form>
  );
}

/* ─── Página ─── */
export default function OrganizacionPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const { data: myOrgs, isLoading: loadingOrgs, error: orgsError } = useMyOrganizations();
  const orgId = myOrgs?.[0]?.id ?? null;
  const { data: org, isLoading: loadingOrg, error: orgError } = useOrganization(orgId);
  const { data: invitations } = useOrgInvitations(orgId);
  const removeMember = useRemoveMember(orgId ?? '');
  const cancelInv = useCancelInvitation(orgId ?? '');
  const changeRole = useChangeMemberRole(orgId ?? '');
  const toast = useToast();
  const [showInvite, setShowInvite] = useState(false);
  const [memberId, setMemberId] = useState<string | null>(null);
  const cobrosActivos = useCobrosActivos();

  if (loadingOrgs || loadingOrg) return <OrganizacionSkeleton />;

  if (orgsError || orgError) {
    return (
      <div>
        <PageHeader title="Caballeriza" />
        <ErrorState onRetry={() => window.location.reload()} />
      </div>
    );
  }

  if (!org) {
    return (
      <div className="space-y-7">
        <PageHeader title="Caballeriza" />
        <JoinOrgGroup />
        <EmptyState
          icon={OrganizationIllustration}
          illustration
          title="Todavía no estás en ninguna caballeriza"
          message="Si te invitaron, abrí el link de la invitación."
        />
      </div>
    );
  }

  const myMember = org.members.find((m) => m.user_id === user?.id);
  const isAdmin = myMember?.role_in_org === 'admin';
  const isOwner = org.owner_id === user?.id;
  const canInvite = isAdmin || isOwner;
  const selected = org.members.find((m) => m.id === memberId) ?? null;

  const quitar = async (m: OrgMember) => {
    const ok = await confirm({
      title: `¿Quitar a ${m.user.name}?`,
      message: 'Pierde el acceso a la caballeriza. Podés volver a invitarla cuando quieras.',
      confirmLabel: 'Quitar',
      danger: true,
    });
    if (!ok) return;
    await removeMember.mutateAsync(m.id);
    setMemberId(null);
  };

  const copiarInvitacion = async (token: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}/invitacion/${token}`);
    toast.success('Link copiado');
  };

  return (
    <div>
      <PageHeader
        title={org.name}
        subtitle={`${TIPO_ORG[org.org_type ?? 'caballeriza'].titulo} · ${org.members.length} miembro${org.members.length === 1 ? '' : 's'}`}
        action={canInvite ? (
          <span className="hidden sm:block">
            <Button size="sm" onClick={() => setShowInvite(true)} iconLeft={<UserPlus className="h-4 w-4" />}>
              Invitar
            </Button>
          </span>
        ) : undefined}
      />

      {/* Celular: una columna en el orden de la app. Compu: dos columnas. */}
      <div className="flex flex-col gap-7 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-5">
        <div className="contents lg:flex lg:flex-col lg:gap-7">
          {/* El plan de la caballeriza solo con cobros activos (COBROS_ACTIVOS del backend). */}
          {cobrosActivos && (
            <div className="order-1 lg:order-none">
              <PlanGroup plan={org.plan} horseCount={org.horse_count} horseLimit={org.horse_limit} expiresAt={org.plan_expires_at} />
            </div>
          )}

          <div className="order-2 lg:order-none">
            <RenspaGroup orgId={org.id} renspa={org.renspa ?? null} editable={isAdmin || isOwner} tipo={org.org_type ?? 'caballeriza'} />
          </div>

          {invitations && invitations.length > 0 && (
            <GroupedList className="order-4 lg:order-none" header={`Invitaciones pendientes · ${invitations.length}`}>
              {invitations.map((inv) => (
                <ListRow
                  key={inv.id}
                  leading={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-fill text-label-2"><Mail size={18} aria-hidden /></span>}
                  title={inv.email}
                  subtitle={`${ROLE_LABELS[inv.role_in_org]} · vence el ${fechaCorta(inv.expires_at)}`}
                  trailing={
                    <span className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copiarInvitacion(inv.token)}
                        aria-label={`Copiar link de ${inv.email}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-tint-soft text-tint"
                      >
                        <Copy size={15} aria-hidden />
                      </button>
                      {canInvite && (
                        <button
                          type="button"
                          onClick={() => cancelInv.mutate(inv.id)}
                          aria-label={`Cancelar invitación de ${inv.email}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-fill text-label-2 hover:text-sys-red-text"
                        >
                          <X size={15} aria-hidden />
                        </button>
                      )}
                    </span>
                  }
                />
              ))}
            </GroupedList>
          )}

          {canInvite && org.join_code && (
            <div className="order-5 lg:order-none"><JoinCodeGroup code={org.join_code} /></div>
          )}
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-7">
          {canInvite && orgId && <JoinRequestsGroup orgId={orgId} className="order-2 lg:order-none" />}

          <GroupedList
            className="order-3 lg:order-none"
            header="Miembros"
            headerAction={<span className="text-[15px] text-label-2">{org.members.length}</span>}
          >
            {org.members.map((member) => {
              const isOrgOwner = member.user_id === org.owner_id;
              const isMe = member.user_id === user?.id;
              const editable = canInvite && !isOrgOwner;
              return (
                <ListRow
                  key={member.id}
                  onClick={editable ? () => setMemberId(member.id) : undefined}
                  chevron={editable}
                  leading={<Avatar name={member.user.name} avatarUrl={member.user.avatar_url} avatarColor={member.user.avatar_color} size="md" />}
                  title={<>{member.user.name}{isMe && <span className="text-label-2"> (vos)</span>}</>}
                  subtitle={ROLE_LABELS[member.role_in_org]}
                  trailing={isOrgOwner ? (
                    <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[13px] font-semibold text-label-2">Dueño</span>
                  ) : undefined}
                />
              );
            })}
            {canInvite && (
              <ListRow
                onClick={() => setShowInvite(true)}
                leading={<span className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-soft text-tint"><Plus size={20} aria-hidden /></span>}
                title="Invitar miembro"
                tint
              />
            )}
          </GroupedList>
        </div>
      </div>

      {orgId && <InviteSheet orgId={orgId} open={showInvite} onClose={() => setShowInvite(false)} />}

      <MemberSheet
        member={selected}
        isMe={selected?.user_id === user?.id}
        onClose={() => setMemberId(null)}
        onChangeRole={(role) => selected && role !== selected.role_in_org && changeRole.mutate({ memberId: selected.id, role_in_org: role })}
        onRemove={() => selected && quitar(selected)}
      />
    </div>
  );
}
