'use client';

import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import {
  usePlanCatalog, useUpdatePlan,
  type Plan, type PlanFeature, type PlanRoleTarget,
} from '@/hooks/use-plan';
import { PageHeader } from '@/components/ui/page-header';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, FormGroup, FormRow, IconTile } from '@/components/nativo/list';
import { Switch } from '@/components/nativo/controls';
import { IconPermisos } from '@/components/nativo/icons';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/currency';

const formatARS = (n: number) => formatMoney(n);

const ROLE_ORDER: PlanRoleTarget[] = ['propietario', 'veterinario', 'establecimiento', 'haras'];

const ROLE_LABEL: Record<PlanRoleTarget, string> = {
  propietario:     'Propietario',
  veterinario:     'Veterinario',
  establecimiento: 'Establecimiento',
  haras:           'Haras',
};

const FEATURES: { key: PlanFeature; label: string }[] = [
  { key: 'whatsapp',       label: 'WhatsApp' },
  { key: 'libreta_digital', label: 'Libreta digital' },
  { key: 'reportes',       label: 'Reportes' },
  { key: 'reproductivo',   label: 'Módulo reproductivo' },
];

const FEATURE_LABEL: Record<string, string> = Object.fromEntries(FEATURES.map((f) => [f.key, f.label]));

// ─────────────────────────── Límite (fila con "Ilimitado") ───────────────────────────
function LimitRows({
  id, label, value, onChange,
}: { id: string; label: string; value: number | null; onChange: (v: number | null) => void }) {
  const unlimited = value === null;
  return (
    <>
      <ListRow
        title={`${label} ilimitados`}
        trailing={<Switch checked={unlimited} onChange={(v) => onChange(v ? null : 0)} label={`${label} ilimitados`} />}
      />
      {!unlimited && (
        <li className="group/row flex min-h-[52px] items-center gap-3 pl-4">
          <label htmlFor={id} className="shrink-0 text-[17px] text-label">Máximo de {label.toLowerCase()}</label>
          <span className="flex min-w-0 flex-1 self-stretch border-b border-separator pr-4 group-last/row:border-b-0">
            <input
              id={id}
              type="number"
              min={0}
              inputMode="numeric"
              className="field-input text-right tabular-nums"
              value={String(value ?? '')}
              placeholder="0"
              onChange={(e) => {
                const raw = e.target.value;
                onChange(raw === '' ? 0 : Math.max(0, Number(raw)));
              }}
            />
          </span>
        </li>
      )}
    </>
  );
}

// ─────────────────────────── Edit modal ───────────────────────────
function EditPlanModal({ plan, open, onClose }: { plan: Plan | null; open: boolean; onClose: () => void }) {
  const update = useUpdatePlan();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [horseLimit, setHorseLimit] = useState<number | null>(null);
  const [staffLimit, setStaffLimit] = useState<number | null>(null);
  const [features, setFeatures] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initId, setInitId] = useState<string | null>(null);

  // Sync local state cuando cambia el plan editado.
  if (plan && plan.id !== initId) {
    setInitId(plan.id);
    setName(plan.name);
    setPrice(String(plan.price_ars));
    setHorseLimit(plan.horse_limit);
    setStaffLimit(plan.staff_limit);
    setFeatures(plan.features);
    setActive(plan.active);
    setError(null);
  }

  if (!plan) return null;

  const toggleFeature = (key: string) =>
    setFeatures((prev) => (prev.includes(key) ? prev.filter((f) => f !== key) : [...prev, key]));

  const handleSave = async () => {
    setError(null);
    try {
      await update.mutateAsync({
        id: plan.id,
        name: name.trim(),
        price_ars: Number(price) || 0,
        horse_limit: horseLimit,
        staff_limit: staffLimit,
        features,
        active,
      });
      onClose();
    } catch (err) {
      const msg =
        typeof err === 'object' && err && 'response' in err
          ? // @ts-expect-error axios shape
            (err.response?.data?.message ?? null)
          : err instanceof Error
            ? err.message
            : null;
      setError(msg ?? 'No pudimos guardar el plan');
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={plan.name}
      description={`${ROLE_LABEL[plan.role_target]} · ${plan.tier_key}`}
      size="lg"
      dismissible={false}
      onConfirm={handleSave}
      confirmLabel="Guardar"
      confirmDisabled={!name.trim()}
      confirmLoading={update.isPending}
    >
      <div className="space-y-5">
        <FormGroup>
          <FormRow label="Nombre" htmlFor="plan-name">
            <input id="plan-name" className="field-input text-right" value={name} onChange={(e) => setName(e.target.value)} required />
          </FormRow>
          <FormRow label="Precio por mes" htmlFor="plan-price">
            <input id="plan-price" type="number" min={0} inputMode="numeric" className="field-input text-right tabular-nums"
              value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
          </FormRow>
        </FormGroup>

        <GroupedList header="Límites">
          <LimitRows id="plan-horses" label="Caballos" value={horseLimit} onChange={setHorseLimit} />
          <LimitRows id="plan-staff" label="Staff" value={staffLimit} onChange={setStaffLimit} />
        </GroupedList>

        <GroupedList header="Funciones incluidas">
          {FEATURES.map((f) => (
            <ListRow key={f.key} title={f.label}
              trailing={<Switch checked={features.includes(f.key)} onChange={() => toggleFeature(f.key)} label={f.label} />} />
          ))}
        </GroupedList>

        <GroupedList footer="Apagado, no se ofrece a clientes nuevos.">
          <ListRow title="Plan activo" trailing={<Switch checked={active} onChange={setActive} label="Plan activo" />} />
        </GroupedList>

        {error && <p role="alert" className="px-4 text-[15px] text-sys-red-text">{error}</p>}
      </div>
    </Sheet>
  );
}

// ─────────────────────────── Fila de plan ───────────────────────────
function limite(n: number | null, sing: string, plural: string) {
  if (n === null) return `${plural.charAt(0).toUpperCase()}${plural.slice(1)} ilimitados`;
  return `${n} ${n === 1 ? sing : plural}`;
}

function PlanRow({ plan, onEdit }: { plan: Plan; onEdit: () => void }) {
  const update = useUpdatePlan();
  const staff = plan.staff_limit === null ? 'staff ilimitado' : `${plan.staff_limit} de staff`;
  return (
    <li className="group/row flex items-center gap-3 pl-4">
      <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
        <button type="button" onClick={onEdit} className={cn('min-w-0 flex-1 text-left', !plan.active && 'opacity-50')}>
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-[17px] font-semibold leading-[22px] text-label">{plan.name}</span>
            <span className="shrink-0 text-[17px] tabular-nums">
              {plan.price_ars > 0 ? (
                <><span className="font-semibold text-label">{formatARS(plan.price_ars)}</span><span className="text-[15px] text-label-2"> /mes</span></>
              ) : (
                <span className="text-label-2">Sin cargo</span>
              )}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[15px] leading-5 text-label-2">
            {limite(plan.horse_limit, 'caballo', 'caballos')} · {staff}
          </span>
          {plan.features.length > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {plan.features.map((f) => (
                <span key={f} className="rounded-full bg-fill px-2 py-0.5 text-[12px] font-semibold text-label">{FEATURE_LABEL[f] ?? f}</span>
              ))}
            </span>
          )}
          {!plan.active && <span className="mt-1 block text-[13px] text-label-2">No se ofrece a clientes nuevos</span>}
        </button>
        <Switch
          checked={plan.active}
          disabled={update.isPending}
          onChange={(v) => update.mutate({ id: plan.id, active: v })}
          label={`${plan.name} activo`}
        />
      </div>
    </li>
  );
}

// ─────────────────────────── Page ───────────────────────────
export default function PlanesPage() {
  const { user } = useAuth();
  const { data: plans, isLoading } = usePlanCatalog();
  const [editing, setEditing] = useState<Plan | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<PlanRoleTarget, Plan[]>();
    for (const p of plans ?? []) {
      const arr = map.get(p.role_target) ?? [];
      arr.push(p);
      map.set(p.role_target, arr);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.tier - b.tier);
    return map;
  }, [plans]);

  if (user?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center px-8 py-20 text-center">
        <IconTile color="var(--sys-gray)" size={36}><IconPermisos size={20} /></IconTile>
        <h1 className="mt-4 text-[20px] font-semibold text-label">Acceso restringido</h1>
        <p className="mt-1 text-[15px] text-label-2">Solo el equipo de HandicApp puede gestionar los planes.</p>
      </div>
    );
  }

  const total = plans?.length ?? 0;

  return (
    <div className="space-y-6 pb-6">
      <PageHeader
        title="Planes"
        subtitle={total ? `${total} planes · precios por mes, en pesos` : 'Precios, límites y funciones'}
      />

      {isLoading && (
        <div className="space-y-2" aria-label="Cargando">
          {Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton-shimmer h-[66px] rounded-[26px]" />)}
        </div>
      )}

      {!isLoading && total === 0 && (
        <p className="py-10 text-center text-[15px] text-label-2">No hay planes cargados.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        {!isLoading && ROLE_ORDER.map((role) => {
          const rolePlans = grouped.get(role);
          if (!rolePlans || rolePlans.length === 0) return null;
          return (
            <GroupedList
              key={role}
              header={ROLE_LABEL[role]}
              headerAction={<span className="text-[15px] text-label-2">{rolePlans.length} planes</span>}
            >
              {rolePlans.map((p) => (
                <PlanRow key={p.id} plan={p} onEdit={() => setEditing(p)} />
              ))}
            </GroupedList>
          );
        })}
      </div>

      {total > 0 && (
        <p className="px-5 text-[13px] leading-[18px] text-label-2">Tocá un plan para editar precio, límites y funciones.</p>
      )}

      <EditPlanModal
        plan={editing}
        open={!!editing}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}
