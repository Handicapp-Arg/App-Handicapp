'use client';

import { useState, useRef, Suspense, type ComponentType, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Rocket, Zap, Crown, Building2, Lock, Eye, EyeOff, Camera, Image as ImageIcon, LogOut, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { AVATAR_PALETTE } from '@/lib/avatar-color';
import api from '@/lib/api';
import { formatMoney } from '@/lib/currency';
import { Spinner } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import { VetVerifiedBadge, isVetVerified } from '@/components/ui/verified-badge';
import { Avatar } from '@/components/ui/avatar';
import { PaymentMethods } from '@/components/ui/payment-methods';
import { GroupedList, ListRow, IconTile, FormGroup, FormRow } from '@/components/nativo/list';
import { Segmented, EstadoChip, Progress } from '@/components/nativo/controls';
import { Sheet } from '@/components/nativo/sheet';
import { fechaLarga } from '@/components/nativo/caballo';
import { usePlanStatus, usePlanCatalog, useSubscribe, type Plan, type PlanRoleTarget } from '@/hooks/use-plan';
import { useUnreadCount } from '@/hooks/use-notifications';
import { useAccesoReproduccion } from '@/hooks/use-reproduccion';
import { PLAN_LABELS } from '@/hooks/use-organizations';
import { seccionesParaRol, tabsParaRol, type NavItem } from '@/lib/navegacion';
import { cn } from '@/lib/cn';
import { validarCuit, formatearCuit, normalizarCuit } from '../../../../../packages/shared/src/cuit';

/* ─── Textos y mapas ─── */

const ROL_LABEL: Record<string, string> = {
  admin: 'Superadmin', propietario: 'Propietario', establecimiento: 'Establecimiento',
  veterinario: 'Veterinario', encargado: 'Encargado', jinete: 'Jinete', peon: 'Peón',
};

/** Traducción de las keys de features del backend a labels legibles. */
const FEATURE_LABELS: Record<string, string> = {
  libreta_digital: 'Libreta digital',
  reportes: 'Reportes',
  reproductivo: 'Módulo reproductivo',
};
const featureLabel = (key: string) => FEATURE_LABELS[key] ?? key;
/** Features que se muestran: WhatsApp no está en la v1 (no se promete). */
const featuresVisibles = (features: readonly string[]) => features.filter((f) => f !== 'whatsapp');

/** Rol del usuario → role_target del catálogo de planes. */
function roleTargetFor(role?: string): PlanRoleTarget {
  if (role === 'veterinario') return 'veterinario';
  if (role === 'establecimiento') return 'establecimiento';
  if (role === 'haras') return 'haras';
  return 'propietario';
}

/** Contacto de ventas para planes Enterprise (a medida, sin checkout self-serve). */
const SALES_MAILTO = 'mailto:ventas@handicapp.com?subject=Consulta%20plan%20Enterprise';

/** Color de tile (sistema iOS) por ítem de navegación: cada sección con el suyo. */
const TILE_SECCION: Record<string, string> = {
  supervision: 'var(--sys-indigo)',
  eventos: 'var(--sys-green)',
  avisos: 'var(--sys-red)',
  facturacion: 'var(--sys-blue)',
  contratos: 'var(--sys-orange)',
  caballeriza: 'var(--sys-pink)',
  reportes: 'var(--sys-purple)',
  'mi-plan': 'var(--sys-indigo)',
  catalogo: 'var(--sys-gray)',
};
const TILE_RESERVA = ['var(--sys-blue)', 'var(--sys-purple)', 'var(--sys-orange)', 'var(--sys-pink)', 'var(--sys-gray)'];

/* ─── Identidad por tier: solo un tile de color del sistema ─── */
interface TierStyle {
  id: 'free' | 'pro' | 'premium' | 'enterprise';
  tagline: string;
  Icon: ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  color: string;
}

const TIERS: Record<TierStyle['id'], TierStyle> = {
  free: { id: 'free', tagline: 'Para empezar', Icon: Rocket, color: 'var(--sys-gray)' },
  pro: { id: 'pro', tagline: 'El más elegido', Icon: Zap, color: 'var(--sys-blue)' },
  premium: { id: 'premium', tagline: 'Todo lo que necesitás', Icon: Crown, color: 'var(--sys-purple)' },
  enterprise: { id: 'enterprise', tagline: 'A la medida de tu operación', Icon: Building2, color: 'var(--sys-indigo)' },
};

/** Deriva el tier visual del plan (tier_key con fallback al número de tier). */
function resolveTier(plan: Pick<Plan, 'tier_key' | 'tier'>): TierStyle {
  const key = (plan.tier_key || '').toLowerCase();
  if (/free|gratis|basic/.test(key)) return TIERS.free;
  if (/enterprise|empresa|corp|haras/.test(key)) return TIERS.enterprise;
  if (/premium|plus|full/.test(key)) return TIERS.premium;
  if (/pro/.test(key)) return TIERS.pro;
  const byNum: TierStyle['id'][] = ['free', 'pro', 'premium', 'enterprise'];
  return TIERS[byNum[plan.tier] ?? 'free'];
}

/** Extrae un mensaje de error legible de una respuesta de axios. */
function errMessage(err: unknown, fallback: string): string {
  const m = err && typeof err === 'object' && 'response' in err
    ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
    : null;
  return m || fallback;
}

/* ─── Piezas chicas ─── */

/** Línea de resultado bajo un grupo: verde si salió bien, roja si no. */
function Resultado({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <p role={error ? 'alert' : 'status'} className={cn('px-5 text-[13px] leading-[18px]', error ? 'text-sys-red-text' : 'text-sys-green-text')}>
      {error || ok}
    </p>
  );
}

/** Pie de un formulario: resultado + botón pastilla. */
function PieForm({ ok, error, children }: { ok?: string; error?: string; children: ReactNode }) {
  return (
    <div className="mt-3 space-y-3">
      <Resultado ok={ok} error={error} />
      <div className="flex justify-end">{children}</div>
    </div>
  );
}

/** Tilde verde del sistema (features incluidas). */
function Tilde() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0 text-sys-green-text">
      <path d="M5 12.5 10 17.5 19 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PasswordInput({ id, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [show, setShow] = useState(false);
  return (
    <>
      <input id={id} {...props} type={show ? 'text' : 'password'} className="field-input" />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        className="ml-2 shrink-0 text-label-3 transition hover:text-label-2"
      >
        {show ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
      </button>
    </>
  );
}

/* ─── Mi plan ─── */

function PlanCard({
  plan, current, recommended, onSubscribe,
}: {
  plan: Plan;
  current: boolean;
  recommended: boolean;
  onSubscribe: (plan: Plan) => void;
}) {
  const t = resolveTier(plan);
  // Solo se puede pagar un plan que no es el actual y que tiene precio.
  const canSubscribe = !current && plan.price_ars > 0;

  return (
    <div className="flex flex-col rounded-[26px] bg-surface p-5">
      <div className="flex items-center gap-3">
        <IconTile color={t.color} size={36}><t.Icon size={18} strokeWidth={2.2} aria-hidden /></IconTile>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-semibold leading-[22px] text-label">{plan.name}</h3>
          <p className="truncate text-[13px] leading-[18px] text-label-2">{t.tagline}</p>
        </div>
        {current && <EstadoChip tono="ok">Tu plan</EstadoChip>}
      </div>

      <div className="mt-4 flex items-baseline gap-1 text-label">
        {plan.price_ars > 0 ? (
          <>
            <span className="big-number">{formatMoney(plan.price_ars)}</span>
            <span className="text-[15px] text-label-2">/mes</span>
          </>
        ) : (
          <span className="big-number">{t.id === 'enterprise' ? 'A medida' : 'Gratis'}</span>
        )}
      </div>

      <ul className="mt-4 space-y-2.5 border-t border-separator pt-4 text-[15px] leading-5 text-label">
        <li className="flex items-center gap-2.5"><Tilde />{plan.horse_limit == null ? 'Caballos ilimitados' : `Hasta ${plan.horse_limit} caballos`}</li>
        {plan.staff_limit != null && (
          <li className="flex items-center gap-2.5"><Tilde />{plan.staff_limit === 0 ? 'Sin equipo' : `${plan.staff_limit} en el equipo`}</li>
        )}
        {featuresVisibles(plan.features).map((f) => (
          <li key={f} className="flex items-center gap-2.5">
            <Tilde />
            {featureLabel(f)}
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-1 items-end">
        {current ? (
          <span className="btn-secondary w-full cursor-default text-label-2">Tu plan actual</span>
        ) : t.id === 'enterprise' ? (
          <a href={SALES_MAILTO} className="btn-secondary w-full">Contactar ventas</a>
        ) : canSubscribe ? (
          <button type="button" onClick={() => onSubscribe(plan)} className={cn('w-full', recommended ? 'btn-primary' : 'btn-secondary')}>
            Suscribirme
          </button>
        ) : (
          <span className="btn-secondary w-full cursor-default text-label-3">Incluido</span>
        )}
      </div>
    </div>
  );
}

/* Checkout: resumen + medios de pago + pago seguro (redirige a MercadoPago). */
function CheckoutSheet({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const subscribe = useSubscribe();
  const [error, setError] = useState('');

  const handlePay = async () => {
    if (!plan) return;
    setError('');
    try {
      const data = await subscribe.mutateAsync({ plan_id: plan.id });
      // Redirige el navegador a MercadoPago para autorizar el cobro.
      window.location.href = data.init_point;
    } catch (err: unknown) {
      setError(errMessage(err, 'No pudimos iniciar el pago. Probá de nuevo en unos minutos.'));
    }
  };

  const close = () => { if (subscribe.isPending) return; setError(''); onClose(); };
  const t = plan ? resolveTier(plan) : null;

  return (
    <Sheet
      open={!!plan}
      onClose={close}
      title="Confirmar suscripción"
      size="md"
      dismissible={!subscribe.isPending}
      footer={
        <>
          <Button variant="outline" size="lg" onClick={close} disabled={subscribe.isPending} className="hidden sm:inline-flex">Cancelar</Button>
          <Button size="lg" fullWidth onClick={handlePay} loading={subscribe.isPending} iconLeft={subscribe.isPending ? undefined : <Lock className="h-4 w-4" aria-hidden />} className="sm:w-auto">
            {subscribe.isPending ? 'Redirigiendo…' : 'Ir al pago seguro'}
          </Button>
        </>
      }
    >
      {plan && t && (
        <div className="space-y-6">
          <div className="flex items-center gap-3 rounded-[26px] bg-surface p-4">
            <IconTile color={t.color} size={36}><t.Icon size={18} strokeWidth={2.2} aria-hidden /></IconTile>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold text-label">{plan.name}</p>
              <p className="truncate text-[13px] text-label-2">{t.tagline}</p>
            </div>
            <div className="text-right">
              <p className="text-[22px] font-bold leading-7 tracking-[-0.02em] text-label tabular-nums">{formatMoney(plan.price_ars)}</p>
              <p className="text-[13px] text-label-2">por mes</p>
            </div>
          </div>

          <GroupedList header="Incluye">
            <ListRow leading={<Tilde />} title={plan.horse_limit == null ? 'Caballos ilimitados' : `Hasta ${plan.horse_limit} caballos`} />
            {plan.staff_limit != null && plan.staff_limit > 0 && (
              <ListRow leading={<Tilde />} title={`Hasta ${plan.staff_limit} en el equipo`} />
            )}
            {featuresVisibles(plan.features).slice(0, 2).map((f) => (
              <ListRow key={f} leading={<Tilde />} title={featureLabel(f)} />
            ))}
          </GroupedList>

          <GroupedList header="Medios de pago" footer="Pago seguro con MercadoPago. Tus datos de tarjeta no se guardan en HandicApp.">
            <li className="px-4 py-3.5"><PaymentMethods /></li>
          </GroupedList>

          <Resultado error={error} />
        </div>
      )}
    </Sheet>
  );
}

function MiPlan({ role }: { role?: string }) {
  const { data: status, isLoading: loadingStatus } = usePlanStatus();
  const { data: catalog, isLoading: loadingCatalog } = usePlanCatalog();
  const [checkoutPlan, setCheckoutPlan] = useState<Plan | null>(null);

  const roleTarget = roleTargetFor(role);
  const myPlans = (catalog ?? [])
    .filter((p) => p.role_target === roleTarget)
    .sort((a, b) => a.tier - b.tier);

  const currentTier = myPlans.find((p) => p.tier_key === status?.plan)?.tier ?? -1;
  // Recomendado: el primer plan pago por encima del actual (sin contar Enterprise).
  const recommendedId = myPlans.find((p) => p.tier > currentTier && p.price_ars > 0 && resolveTier(p).id !== 'enterprise')?.id;

  return (
    <div className="space-y-7">
      {/* Plan actual */}
      {loadingStatus || !status ? (
        <div className="h-40 animate-pulse rounded-[26px] bg-surface" />
      ) : (
        <div className="grid gap-x-6 gap-y-7 lg:grid-cols-2">
          <section className="rounded-[26px] bg-surface p-5">
            <p className="text-[13px] font-semibold text-label-2">Tu plan</p>
            <p className="title-2 mt-0.5">{status.label}</p>
            <p className="mt-0.5 text-[15px] text-label-2">
              {status.price_ars > 0 ? `${formatMoney(status.price_ars)}/mes` : 'Plan gratuito'}
              {status.plan_expires_at && ` · vence el ${fechaLarga(status.plan_expires_at)}`}
            </p>
            <div className="mt-5 flex items-baseline justify-between text-[15px]">
              <span className="font-semibold text-label">Caballos</span>
              <span className="text-label-2 tabular-nums">
                {status.horse_limit == null ? `${status.horse_count} · ilimitado` : `${status.horse_count} de ${status.horse_limit}`}
              </span>
            </div>
            <Progress
              className="mt-2"
              value={status.horse_limit == null ? 1 : status.horse_count}
              max={status.horse_limit == null ? 1 : status.horse_limit}
            />
            {status.is_limited && (
              <p className="mt-2 text-[13px] text-sys-red-text">Llegaste al límite de caballos de tu plan.</p>
            )}
          </section>

          <GroupedList header="Incluye" footer={featuresVisibles(status.features).length ? undefined : 'Tu plan no incluye funciones adicionales.'}>
            <ListRow
              leading={<Tilde />}
              title={status.horse_limit == null ? 'Caballos ilimitados' : `Hasta ${status.horse_limit} caballos`}
              value={`${status.horse_count} en uso`}
            />
            {featuresVisibles(status.features).map((f) => (
              <ListRow key={f} leading={<Tilde />} title={featureLabel(f)} />
            ))}
          </GroupedList>
        </div>
      )}

      {/* Catálogo del rol */}
      <section>
        <h2 className="group-header">Planes</h2>
        {loadingCatalog ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {[1, 2].map((i) => <div key={i} className="h-72 animate-pulse rounded-[26px] bg-surface" />)}
          </div>
        ) : myPlans.length === 0 ? (
          <p className="px-5 text-[15px] text-label-2">No hay planes para tu rol por ahora.</p>
        ) : (
          <>
            <div className={cn('grid items-stretch gap-4 sm:grid-cols-2', myPlans.length >= 4 ? 'xl:grid-cols-4' : myPlans.length === 3 ? 'xl:grid-cols-3' : '')}>
              {myPlans.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  current={status?.plan === p.tier_key}
                  recommended={p.id === recommendedId}
                  onSubscribe={setCheckoutPlan}
                />
              ))}
            </div>
            <div className="mt-5 flex flex-col items-center gap-2.5 sm:flex-row sm:justify-center sm:gap-4">
              <PaymentMethods />
              <p className="flex items-center gap-1.5 text-[13px] text-label-2">
                <Lock className="h-3.5 w-3.5" aria-hidden />
                Tarjeta de crédito o débito vía MercadoPago
              </p>
            </div>
          </>
        )}
      </section>

      <CheckoutSheet plan={checkoutPlan} onClose={() => setCheckoutPlan(null)} />
    </div>
  );
}

/* ─── Secciones (celular): reemplaza al menú hamburguesa ─── */

function SeccionesMovil({ role }: { role?: string }) {
  const { data: planStatus } = usePlanStatus();
  const { data: unread } = useUnreadCount();

  const tabs = new Set(tabsParaRol(role).map((i) => i.key));
  const { data: acceso } = useAccesoReproduccion(!!role && role !== 'jinete' && role !== 'peon');
  const items: NavItem[] = seccionesParaRol(role, { planFeatures: planStatus?.features, cobrosActivos: planStatus?.cobros_activos, reproduccion: acceso?.ve })
    .flatMap((s) => s.items)
    .filter((i) => !tabs.has(i.key));
  if (!items.length) return null;

  const unreadCount = unread?.count ?? 0;
  const valor = (key: string): ReactNode => {
    if (key === 'avisos' && unreadCount > 0) {
      return (
        <span className="rounded-full bg-[var(--sys-red)] px-2 text-[13px] font-bold leading-[22px] text-white tabular-nums">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      );
    }
    if (key === 'mi-plan' && planStatus) {
      return planStatus.horse_limit == null ? planStatus.label : `${planStatus.label} · ${planStatus.horse_count} de ${planStatus.horse_limit}`;
    }
    return null;
  };

  return (
    <GroupedList header="Secciones" className="md:hidden">
      {items.map((item, idx) => {
        const Icon = item.icon;
        const v = valor(item.key);
        return (
          <ListRow
            key={item.key}
            href={item.href}
            title={item.label}
            leading={
              <IconTile color={TILE_SECCION[item.key] ?? TILE_RESERVA[idx % TILE_RESERVA.length]}>
                <Icon size={18} strokeWidth={2.2} aria-hidden />
              </IconTile>
            }
            value={typeof v === 'string' ? v : undefined}
            trailing={typeof v === 'string' ? undefined : v}
          />
        );
      })}
    </GroupedList>
  );
}

/* ─── Borrar cuenta ─── */

function EliminarCuenta() {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const close = () => { if (deleting) return; setOpen(false); setPassword(''); setError(''); };

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setError(''); setDeleting(true);
    try {
      await api.delete('/auth/me', { data: { password } });
      // 204: la cuenta ya no existe. logout limpia la sesión y lleva a /login.
      logout();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      setError(status === 401 || status === 403 ? 'La contraseña es incorrecta' : getErrorMessage(err, 'No pudimos borrar la cuenta'));
      setDeleting(false);
    }
  };

  return (
    <>
      <GroupedList footer="Se borran tus datos y los caballos a tu nombre. No se puede deshacer.">
        <ListRow
          destructive
          onClick={() => setOpen(true)}
          title="Borrar cuenta"
          leading={<IconTile color="var(--sys-red)"><Trash2 size={17} strokeWidth={2.2} aria-hidden /></IconTile>}
        />
      </GroupedList>

      <Sheet
        open={open}
        onClose={close}
        title="Borrar cuenta"
        size="sm"
        dismissible={!deleting}
        description="Se borran tus datos personales y los caballos a tu nombre. No se puede deshacer."
        footer={
          <>
            <Button variant="outline" size="lg" onClick={close} disabled={deleting} className="hidden sm:inline-flex">Cancelar</Button>
            <Button variant="danger" size="lg" fullWidth type="submit" form="delete-account-form" loading={deleting} disabled={!password} className="sm:w-auto">
              Borrar definitivamente
            </Button>
          </>
        }
      >
        <form id="delete-account-form" onSubmit={handleDelete} className="space-y-3 pt-2">
          <FormGroup>
            <FormRow label="Contraseña" htmlFor="del-pass">
              <PasswordInput id="del-pass" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tu contraseña" />
            </FormRow>
          </FormGroup>
          <Resultado error={error} />
        </form>
      </Sheet>
    </>
  );
}

/* ─── Matrícula profesional (solo veterinarios) ─── */

const LICENCIA: Record<string, { label: string; tono: 'ok' | 'alerta' | 'aviso' | 'neutro' }> = {
  none: { label: 'Sin cargar', tono: 'neutro' },
  pending: { label: 'Pendiente', tono: 'aviso' },
  approved: { label: 'Aprobada', tono: 'ok' },
  rejected: { label: 'Rechazada', tono: 'alerta' },
};

function MatriculaVet() {
  const { user, refreshUser } = useAuth();
  const status = user?.vet_license_status ?? 'none';
  const estado = LICENCIA[status] ?? LICENCIA.none;

  const [number, setNumber] = useState(user?.vet_license_number || '');
  const [province, setProvince] = useState(user?.vet_province || '');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(''); setError('');
    if (!number.trim() || !province.trim()) {
      setError('Ingresá el número de matrícula y la provincia.');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('number', number.trim());
      form.append('province', province.trim());
      if (file) form.append('file', file);
      await api.post('/auth/vet-license', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser();
      setFile(null);
      if (fileInput.current) fileInput.current.value = '';
      setMsg('Matrícula enviada. Un administrador la va a validar.');
    } catch (err: unknown) {
      setError(errMessage(err, 'No se pudo enviar la matrícula'));
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={handleSubmit}>
      <FormGroup
        header="Matrícula profesional"
        footer={status === 'rejected' ? undefined : 'La valida un administrador.'}
      >
        <div className="flex min-h-[52px] items-center gap-3 pl-4">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 self-stretch border-b border-separator pr-4">
            <span className="text-[17px] text-label">Estado</span>
            <EstadoChip tono={estado.tono}>{estado.label}</EstadoChip>
          </div>
        </div>
        <FormRow label="Número" htmlFor="vet-num">
          <input id="vet-num" type="text" value={number} onChange={(e) => setNumber(e.target.value)} className="field-input" placeholder="12345" />
        </FormRow>
        <FormRow label="Provincia" htmlFor="vet-prov">
          <input id="vet-prov" type="text" value={province} onChange={(e) => setProvince(e.target.value)} className="field-input" placeholder="Buenos Aires" />
        </FormRow>
        {user?.vet_license_url && !file && (
          <a
            href={user.vet_license_url}
            target="_blank"
            rel="noopener noreferrer"
            className="group/field flex min-h-[52px] items-center gap-3 pl-4 transition-colors hover:bg-[rgba(118,118,128,0.06)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={user.vet_license_url} alt="Matrícula cargada" className="h-9 w-9 shrink-0 rounded-[8px] object-cover" />
            <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator pr-4">
              <span className="flex-1 text-[17px] text-label">Foto cargada</span>
              <span className="text-[17px] text-tint">Ver</span>
            </span>
          </a>
        )}
        <FormRow label="Foto" htmlFor="vet-file">
          <input
            id="vet-file"
            ref={fileInput}
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="sr-only"
          />
          <button type="button" onClick={() => fileInput.current?.click()} className="flex min-h-[52px] min-w-0 flex-1 items-center justify-between gap-2 text-left">
            <span className={cn('truncate text-[17px]', file ? 'text-label' : 'text-label-3')}>
              {file ? file.name : user?.vet_license_url ? 'Reemplazar (opcional)' : 'Elegir foto del carnet'}
            </span>
            <Camera className="h-[18px] w-[18px] shrink-0 text-tint" aria-hidden />
          </button>
        </FormRow>
      </FormGroup>
      <PieForm ok={msg} error={error || (status === 'rejected' && !msg ? 'Tu matrícula fue rechazada. Revisá los datos y volvé a enviarla.' : '')}>
        <Button type="submit" loading={saving} className="w-full sm:w-auto">{saving ? 'Enviando…' : 'Enviar para validación'}</Button>
      </PieForm>
    </form>
  );
}

/* ─── CUIT (veterinario firmante o titular) ─── */

/** Roles que cargan CUIT: sale en la libreta sanitaria que se entrega a SENASA. */
const ROLES_CON_CUIT = ['veterinario', 'propietario', 'establecimiento'];

function CuitTitular() {
  const { user, refreshUser } = useAuth();
  const actual = user?.cuit ?? null;
  const [cuit, setCuit] = useState(actual ? formatearCuit(actual) : '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(''); setError('');
    const vacio = !normalizarCuit(cuit);
    const v = vacio ? null : validarCuit(cuit);
    if (v && !v.ok) { setError(v.error); return; }
    const nuevo = v && v.ok ? v.cuit : null;
    if (nuevo === actual) return;
    setSaving(true);
    try {
      await api.patch('/auth/profile', { cuit: nuevo });
      await refreshUser();
      setCuit(nuevo ? formatearCuit(nuevo) : '');
      setMsg(nuevo ? 'CUIT actualizado.' : 'CUIT borrado.');
    } catch (err: unknown) {
      setError(errMessage(err, 'No se pudo guardar el CUIT'));
    } finally { setSaving(false); }
  };

  return (
    <form onSubmit={handleSubmit}>
      <FormGroup header="CUIT" footer="Sale en la libreta sanitaria que se entrega a SENASA.">
        <FormRow label="CUIT" htmlFor="perfil-cuit">
          <input
            id="perfil-cuit"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={13}
            value={cuit}
            onChange={(e) => setCuit(e.target.value)}
            onBlur={() => { if (validarCuit(cuit).ok) setCuit(formatearCuit(cuit)); }}
            className="field-input"
            placeholder="XX-XXXXXXXX-X"
          />
        </FormRow>
      </FormGroup>
      <PieForm ok={msg} error={error}>
        <Button type="submit" variant="secondary" loading={saving} className="w-full sm:w-auto">{saving ? 'Guardando…' : 'Guardar CUIT'}</Button>
      </PieForm>
    </form>
  );
}

/* ─── Contacto ─── */

function Contacto() {
  const { user, refreshUser } = useAuth();
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingPhone, setSavingPhone] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(''); setError(''); setSavingPhone(true);
    try {
      await api.patch('/auth/profile', { phone: phone.trim() || null });
      await refreshUser();
      setMsg('Teléfono actualizado.');
    } catch (err: unknown) {
      setError(errMessage(err, 'No se pudo actualizar el teléfono'));
    } finally { setSavingPhone(false); }
  };

  return (
    <form onSubmit={handlePhoneSubmit}>
      <FormGroup header="Contacto" footer="Con código de país.">
        <FormRow label="Teléfono" htmlFor="perfil-tel">
          <input id="perfil-tel" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="field-input" placeholder="+54 9 11 …" />
        </FormRow>
      </FormGroup>
      <PieForm ok={msg} error={error}>
        <Button type="submit" variant="secondary" loading={savingPhone} className="w-full sm:w-auto">{savingPhone ? 'Guardando…' : 'Guardar teléfono'}</Button>
      </PieForm>
    </form>
  );
}

/* ─── Página ─── */

type PerfilTab = 'plan' | 'config';

// useSearchParams necesita un Suspense arriba para el prerender.
export default function PerfilRoute() {
  return <Suspense><PerfilPage /></Suspense>;
}

function PerfilPage() {
  const { user, refreshUser, logout } = useAuth();
  const router = useRouter();
  const { data: planStatus } = usePlanStatus();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [emailPassword, setEmailPassword] = useState('');
  const cambiaEmail = email.trim().toLowerCase() !== (user?.email ?? '').toLowerCase();
  const [profileMsg, setProfileMsg] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // "Mi plan" solo con cobros activos (COBROS_ACTIVOS del backend). La pestaña vive en la URL (?tab=plan).
  const cobrosActivos = planStatus?.cobros_activos === true;
  const tabs = ([['config', 'Cuenta'], ['plan', 'Mi plan']] as const)
    .filter(([key]) => key !== 'plan' || cobrosActivos);
  const tabParam = useSearchParams().get('tab');
  const tab: PerfilTab = tabs.some(([k]) => k === tabParam) ? (tabParam as PerfilTab) : 'config';
  const setTab = (t: PerfilTab) => router.replace(`/perfil?tab=${t}`, { scroll: false });

  const avatarInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null);

  // Color de avatar elegido por el usuario (null = automático por nombre).
  const [savingColor, setSavingColor] = useState<string | null>(null);
  const handleColorSelect = async (colorId: string | null) => {
    if ((user?.avatar_color ?? null) === colorId) return;
    setSavingColor(colorId ?? 'auto');
    try {
      await api.patch('/auth/profile', { avatar_color: colorId });
      await refreshUser();
    } catch {
      /* noop */
    } finally {
      setSavingColor(null);
    }
  };

  const handleImageUpload = async (kind: 'avatar' | 'cover', file?: File) => {
    if (!file) return;
    setUploading(kind);
    try {
      const form = new FormData();
      form.append('file', file);
      await api.post(`/auth/${kind}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser();
    } catch {
      /* noop */
    } finally {
      setUploading(null);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(''); setProfileError(''); setSavingProfile(true);
    try {
      await api.patch('/auth/profile', cambiaEmail ? { name, email, currentPassword: emailPassword } : { name });
      await refreshUser();
      setEmailPassword('');
      setProfileMsg('Datos actualizados.');
    } catch (err: unknown) {
      setProfileError(errMessage(err, 'Error al actualizar'));
    } finally { setSavingProfile(false); }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(''); setPasswordError('');
    if (newPassword !== confirmPassword) { setPasswordError('Las contraseñas nuevas no coinciden'); return; }
    setSavingPassword(true);
    try {
      // El cambio cierra todas las sesiones: el backend devuelve un par nuevo
      // para que este navegador siga adentro.
      const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
      if (data?.accessToken && data?.refreshToken) {
        localStorage.setItem('token', data.accessToken);
        localStorage.setItem('refreshToken', data.refreshToken);
      }
      setPasswordMsg('Contraseña actualizada.');
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (err: unknown) {
      setPasswordError(errMessage(err, 'Error al cambiar contraseña'));
    } finally { setSavingPassword(false); }
  };

  const plan = (user as { plan?: string } | null)?.plan;
  const planLabel = planStatus?.label ?? (plan ? PLAN_LABELS[plan] ?? plan : null);
  const rolLabel = user?.role ? ROL_LABEL[user.role] ?? user.role : null;
  const lineaRol = [rolLabel, cobrosActivos && planLabel && `Plan ${planLabel}`].filter(Boolean).join(' · ');

  return (
    <div className="space-y-7 pb-6">
      <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => handleImageUpload('avatar', e.target.files?.[0])} />
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => handleImageUpload('cover', e.target.files?.[0])} />

      {/* Cabecera centrada (Ajustes de iOS) */}
      <header className="flex flex-col items-center pt-2 text-center">
        <button
          type="button"
          onClick={() => avatarInput.current?.click()}
          disabled={uploading === 'avatar'}
          aria-label="Cambiar foto de perfil"
          className="relative rounded-full transition active:scale-[0.97]"
        >
          <Avatar
            name={user?.name}
            avatarUrl={user?.avatar_url}
            avatarColor={user?.avatar_color}
            size="xl"
            className="h-[88px] w-[88px] text-[32px]"
          />
          {uploading === 'avatar' && (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/35"><Spinner size="sm" color="white" /></span>
          )}
        </button>
        <button
          type="button"
          onClick={() => avatarInput.current?.click()}
          disabled={uploading === 'avatar'}
          className="mt-2 text-[15px] text-tint disabled:opacity-50"
        >
          {uploading === 'avatar' ? 'Subiendo…' : 'Cambiar foto'}
        </button>
        <h1 className="mt-3 flex items-center gap-1.5 text-[22px] font-bold leading-7 tracking-[-0.02em] text-label">
          {user?.name}
          {isVetVerified(user) && <VetVerifiedBadge size="md" />}
        </h1>
        {user?.email && <p className="mt-0.5 text-[15px] leading-5 text-label-2">{user.email}</p>}
        {lineaRol && <p className="mt-0.5 text-[15px] leading-5 text-label-2">{lineaRol}</p>}
      </header>

      {/* Celular: secciones que no están en la barra de pestañas (reemplaza la hamburguesa) */}
      <SeccionesMovil role={user?.role} />

      {/* Sin cobros activos queda una sola pestaña (Cuenta): sin selector. */}
      {tabs.length > 1 && (
        <Segmented
          ariaLabel="Secciones del perfil"
          value={tab}
          onChange={setTab}
          options={tabs.map(([value, label]) => ({ value, label }))}
          className="mx-auto w-full max-w-[420px]"
        />
      )}

      <div key={tab} className="animate-fade-in">
        {tab === 'plan' ? (
          <MiPlan role={user?.role} />
        ) : (
          <div className="grid items-start gap-x-6 gap-y-7 lg:grid-cols-2">
            {/* Columna 1: datos, imagen, contacto */}
            <div className="space-y-7">
              <form onSubmit={handleProfileSubmit}>
                <FormGroup header="Datos personales" footer={cambiaEmail ? 'Para cambiar el email, confirmá con tu contraseña actual.' : undefined}>
                  <FormRow label="Nombre" htmlFor="perfil-nombre">
                    <input id="perfil-nombre" type="text" required value={name} onChange={(e) => setName(e.target.value)} className="field-input" autoComplete="name" />
                  </FormRow>
                  <FormRow label="Email" htmlFor="perfil-email">
                    <input id="perfil-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" autoComplete="email" />
                  </FormRow>
                  {cambiaEmail && (
                    <FormRow label="Contraseña actual" htmlFor="perfil-email-clave">
                      <input id="perfil-email-clave" type="password" required value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} className="field-input" autoComplete="current-password" />
                    </FormRow>
                  )}
                </FormGroup>
                <PieForm ok={profileMsg} error={profileError}>
                  <Button type="submit" variant="secondary" loading={savingProfile} className="w-full sm:w-auto">{savingProfile ? 'Guardando…' : 'Guardar cambios'}</Button>
                </PieForm>
              </form>

              <GroupedList header="Imagen">
                <ListRow
                  onClick={() => avatarInput.current?.click()}
                  disabled={uploading === 'avatar'}
                  title="Foto de perfil"
                  leading={<IconTile color="var(--sys-blue)"><Camera size={17} strokeWidth={2.2} aria-hidden /></IconTile>}
                  value={uploading === 'avatar' ? 'Subiendo…' : user?.avatar_url ? 'Cambiar' : 'Agregar'}
                  chevron
                />
                <ListRow
                  onClick={() => coverInput.current?.click()}
                  disabled={uploading === 'cover'}
                  title="Foto de portada"
                  leading={
                    user?.cover_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={user.cover_url} alt="" className="h-[30px] w-[30px] rounded-[8px] object-cover" />
                      : <IconTile color="var(--sys-purple)"><ImageIcon size={17} strokeWidth={2.2} aria-hidden /></IconTile>
                  }
                  value={uploading === 'cover' ? 'Subiendo…' : user?.cover_url ? 'Cambiar' : 'Agregar'}
                  chevron
                />
              </GroupedList>

              <FormGroup header="Color de avatar" footer="Se usa cuando no tenés foto.">
                <div className="flex flex-wrap items-center gap-3 px-4 py-4">
                  <button
                    type="button"
                    onClick={() => handleColorSelect(null)}
                    disabled={savingColor !== null}
                    aria-label="Color automático"
                    aria-pressed={!user?.avatar_color}
                    title="Automático"
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full bg-fill text-label-2 transition disabled:opacity-60',
                      !user?.avatar_color && 'ring-2 ring-tint ring-offset-2 ring-offset-surface',
                    )}
                  >
                    {savingColor === 'auto' ? <Spinner size="sm" /> : <span className="text-[13px] font-semibold">A</span>}
                  </button>
                  {AVATAR_PALETTE.map((p) => {
                    const selected = user?.avatar_color === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleColorSelect(p.id)}
                        disabled={savingColor !== null}
                        aria-label={`Color ${p.id}`}
                        aria-pressed={selected}
                        title={p.id}
                        className={cn(
                          'flex h-9 w-9 items-center justify-center rounded-full text-white transition disabled:opacity-60',
                          selected && 'ring-2 ring-tint ring-offset-2 ring-offset-surface',
                        )}
                        style={{ backgroundImage: `linear-gradient(135deg, ${p.from}, ${p.to})` }}
                      >
                        {savingColor === p.id && <Spinner size="sm" color="white" />}
                      </button>
                    );
                  })}
                </div>
              </FormGroup>

              <Contacto />
            </div>

            {/* Columna 2: matrícula, seguridad, cuenta */}
            <div className="space-y-7">
              {user?.role === 'veterinario' && <MatriculaVet />}
              {!!user && ROLES_CON_CUIT.includes(user.role) && <CuitTitular />}

              <form onSubmit={handlePasswordSubmit}>
                <FormGroup header="Contraseña" footer="Mínimo 6 caracteres.">
                  <FormRow label="Actual" htmlFor="pass-actual">
                    <PasswordInput id="pass-actual" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Requerida" />
                  </FormRow>
                  <FormRow label="Nueva" htmlFor="pass-nueva">
                    <PasswordInput id="pass-nueva" required minLength={6} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Nueva contraseña" />
                  </FormRow>
                  <FormRow label="Confirmar" htmlFor="pass-confirmar">
                    <PasswordInput id="pass-confirmar" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repetila" />
                  </FormRow>
                </FormGroup>
                <PieForm ok={passwordMsg} error={passwordError}>
                  <Button type="submit" variant="secondary" loading={savingPassword} className="w-full sm:w-auto">{savingPassword ? 'Cambiando…' : 'Cambiar contraseña'}</Button>
                </PieForm>
              </form>

              <GroupedList>
                <ListRow
                  destructive
                  onClick={logout}
                  title="Cerrar sesión"
                  leading={<IconTile color="var(--sys-gray)"><LogOut size={17} strokeWidth={2.2} aria-hidden /></IconTile>}
                />
              </GroupedList>

              <EliminarCuenta />

              <p className="flex justify-center gap-4 text-[13px] text-label-2">
                <Link href="/terminos" className="hover:text-label hover:underline">Términos y condiciones</Link>
                <Link href="/privacidad" className="hover:text-label hover:underline">Privacidad</Link>
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
