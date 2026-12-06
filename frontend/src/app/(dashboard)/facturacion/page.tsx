'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Receipt, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import {
  useBills, useCreateBill, useSendBill, useApproveBill, useDisputeBill, useDeleteBill,
  STATUS_META, monthLabel, type Bill,
} from '@/hooks/use-billing';
import { useHorses } from '@/hooks/use-horses';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { SkeletonRow } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, FormGroup, FormRow } from '@/components/nativo/list';
import { Segmented } from '@/components/nativo/controls';
import { FotoCaballo } from '@/components/nativo/caballo';
import { formatAmount, type Currency } from '@/lib/currency';
import { cn } from '@/lib/cn';

const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][i] }));

/** Color del estado (texto chico a la derecha del monto). */
const ESTADO_TEXTO: Record<Bill['status'], string> = {
  borrador: 'text-label-2',
  enviada: 'text-sys-orange-text',
  aprobada: 'text-sys-green-text',
  disputada: 'text-sys-red-text',
};

const monedaDe = (bill: Bill): Currency => ((bill as { currency?: string }).currency === 'USD' ? 'USD' : 'ARS');

/** Suma por moneda: "$865.000" o "$865.000 + US$ 1.200". */
function totalPorMoneda(bills: Bill[]): string {
  const ars = bills.filter((b) => monedaDe(b) === 'ARS').reduce((s, b) => s + Number(b.total), 0);
  const usd = bills.filter((b) => monedaDe(b) === 'USD').reduce((s, b) => s + Number(b.total), 0);
  const partes = [];
  if (ars || !usd) partes.push(formatAmount(ars, 'ARS'));
  if (usd) partes.push(formatAmount(usd, 'USD'));
  return partes.join(' + ');
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/* ─── Hoja: nueva factura ─── */

function CreateBillSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const { data: horses } = useHorses();
  // Facturables: caballos ajenos que están en la caballeriza, como establecimiento
  // o por una de sus organizaciones (mismo criterio que `assertRelacionComercial`).
  const facturables = horses?.filter((h) => h.owner_id !== user?.id && (h.establishment_id || h.organization_id));
  const createBill = useCreateBill();
  const now = new Date();
  const [horseId, setHorseId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [items, setItems] = useState<{ description: string; quantity: string; unit_price: string }[]>([
    { description: '', quantity: '1', unit_price: '' },
  ]);
  const [notes, setNotes] = useState('');
  const [currency, setCurrency] = useState<'ARS' | 'USD'>('ARS');

  const selectedHorse = horses?.find((h) => h.id === horseId);

  const addItem = () => setItems([...items, { description: '', quantity: '1', unit_price: '' }]);
  const removeItem = (i: number) => setItems(items.filter((_, idx) => idx !== i));
  const updateItem = (i: number, field: string, value: string) => {
    const updated = [...items];
    updated[i] = { ...updated[i], [field]: value };
    setItems(updated);
  };

  const total = items.reduce((sum, i) => sum + (parseFloat(i.quantity || '0') * parseFloat(i.unit_price || '0')), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!horseId || !ownerId) return;
    await createBill.mutateAsync({
      horse_id: horseId,
      owner_id: ownerId,
      month,
      year,
      currency,
      items: items.filter((i) => i.description && i.unit_price).map((i) => ({
        description: i.description,
        quantity: parseFloat(i.quantity),
        unit_price: parseFloat(i.unit_price),
      })),
      notes: notes || undefined,
    });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Nueva factura"
      size="lg"
      formId="create-bill-form"
      confirmLabel="Crear borrador"
      confirmLoading={createBill.isPending}
      confirmDisabled={!horseId || !ownerId}
    >
      <form id="create-bill-form" onSubmit={handleSubmit} className="space-y-5">
        <FormGroup>
          <FormRow label="Caballo" htmlFor="bill-horse">
            <select id="bill-horse" value={horseId} required className="field-input"
              onChange={(e) => { setHorseId(e.target.value); setOwnerId(horses?.find((h) => h.id === e.target.value)?.owner_id ?? ''); }}>
              <option value="">Elegir</option>
              {facturables?.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          </FormRow>
          <FormRow label="Propietario">
            <span className={cn('flex min-h-[52px] flex-1 items-center text-[17px]', selectedHorse?.owner?.name ? 'text-label-2' : 'text-label-3')}>
              {selectedHorse?.owner?.name ?? 'Sale del caballo'}
            </span>
          </FormRow>
          <FormRow label="Mes" htmlFor="bill-month">
            <select id="bill-month" value={month} onChange={(e) => setMonth(parseInt(e.target.value))} className="field-input">
              {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </FormRow>
          <FormRow label="Año" htmlFor="bill-year">
            <input id="bill-year" type="number" inputMode="numeric" value={year} min={2020} className="field-input"
              onChange={(e) => setYear(parseInt(e.target.value))} />
          </FormRow>
          <FormRow label="Moneda">
            <Segmented
              ariaLabel="Moneda"
              value={currency}
              onChange={setCurrency}
              className="w-full"
              options={[{ value: 'ARS', label: 'Pesos' }, { value: 'USD', label: 'Dólares' }]}
            />
          </FormRow>
        </FormGroup>

        <FormGroup header="Ítems">
          {items.map((item, i) => (
            <div key={i} className="flex items-center gap-2 border-b border-separator px-4 py-2">
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_56px_minmax(84px,0.6fr)] gap-2">
                <input aria-label="Descripción" value={item.description} onChange={(e) => updateItem(i, 'description', e.target.value)}
                  placeholder="Descripción" className="field-input" required />
                <input aria-label="Cantidad" type="number" inputMode="decimal" value={item.quantity} onChange={(e) => updateItem(i, 'quantity', e.target.value)}
                  placeholder="Cant." min="0" step="0.01" className="field-input text-right" />
                <input aria-label="Precio" type="number" inputMode="decimal" value={item.unit_price} onChange={(e) => updateItem(i, 'unit_price', e.target.value)}
                  placeholder="Precio" min="0" step="0.01" className="field-input text-right" required />
              </div>
              {items.length > 1 && (
                <button type="button" onClick={() => removeItem(i)} aria-label="Quitar ítem"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-fill text-label-2 hover:text-sys-red-text">
                  <X size={14} aria-hidden />
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={addItem} className="flex min-h-[52px] w-full items-center gap-2 border-b border-separator px-4 text-[17px] text-tint">
            <Plus size={18} aria-hidden /> Agregar ítem
          </button>
          <div className="flex min-h-[52px] items-center justify-between px-4">
            <span className="text-[17px] font-semibold text-label">Total</span>
            <span className="text-[17px] font-semibold tabular-nums text-label">{formatAmount(total, currency)}</span>
          </div>
        </FormGroup>

        <FormGroup header="Notas">
          <div className="px-4">
            <textarea aria-label="Notas" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" className="field-input" />
          </div>
        </FormGroup>
      </form>
    </Sheet>
  );
}

/* ─── Hoja: detalle de la factura ─── */

function BillDetailSheet({
  bill, isEst, isProp, onClose, onDispute,
}: {
  bill: Bill | null;
  isEst: boolean;
  isProp: boolean;
  onClose: () => void;
  onDispute: (id: string) => void;
}) {
  const confirm = useConfirm();
  const sendBill = useSendBill();
  const approveBill = useApproveBill();
  const deleteBill = useDeleteBill();

  if (!bill) return null;
  const moneda = monedaDe(bill);
  const meta = STATUS_META[bill.status];

  const descargarPdf = async () => {
    const token = localStorage.getItem('token');
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
    const res = await fetch(`${base}/billing/${bill.id}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `factura-${bill.horse?.name ?? 'caballo'}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const eliminar = async () => {
    const ok = await confirm({ title: '¿Eliminar factura?', message: 'Solo se pueden eliminar borradores.', confirmLabel: 'Eliminar', danger: true });
    if (!ok) return;
    await deleteBill.mutateAsync(bill.id);
    onClose();
  };

  const puedeEnviar = isEst && bill.status === 'borrador';
  const puedeAprobar = isProp && bill.status === 'enviada';

  return (
    <Sheet
      open
      onClose={onClose}
      title={bill.horse?.name ?? 'Factura'}
      size="md"
      footer={(puedeEnviar || puedeAprobar) ? (
        <>
          {puedeEnviar && (
            <Button fullWidth loading={sendBill.isPending} onClick={async () => { await sendBill.mutateAsync(bill.id); onClose(); }}>
              Enviar al propietario
            </Button>
          )}
          {puedeAprobar && (
            <>
              <Button variant="outline" fullWidth onClick={() => onDispute(bill.id)}>Disputar</Button>
              <Button fullWidth loading={approveBill.isPending} onClick={async () => { await approveBill.mutateAsync(bill.id); onClose(); }}>
                Aprobar
              </Button>
            </>
          )}
        </>
      ) : undefined}
    >
      <div className="space-y-5">
        <div className="rounded-[26px] bg-surface px-4 py-4">
          <p className={cn('text-[15px] font-semibold', ESTADO_TEXTO[bill.status])}>{meta?.label}</p>
          <p className="big-number mt-0.5 text-label">{formatAmount(Number(bill.total), moneda)}</p>
          <p className="mt-0.5 text-[15px] text-label-2">{monthLabel(bill.month, bill.year)}</p>
          {bill.dispute_reason && <p className="mt-2 text-[15px] leading-5 text-sys-red-text">Motivo: {bill.dispute_reason}</p>}
        </div>

        <GroupedList header="Detalle" footer={bill.notes ?? undefined}>
          {bill.items.map((item, i) => (
            <ListRow
              key={i}
              title={item.description}
              subtitle={`${item.quantity} × ${formatAmount(item.unit_price, moneda)}`}
              value={<span className="tabular-nums text-label">{formatAmount(item.total, moneda)}</span>}
            />
          ))}
        </GroupedList>

        <GroupedList>
          <ListRow title="Descargar PDF" tint onClick={descargarPdf} />
          {puedeEnviar && <ListRow title="Eliminar borrador" destructive onClick={eliminar} />}
        </GroupedList>
      </div>
    </Sheet>
  );
}

/* ─── Página ─── */

export default function FacturacionPage() {
  const { user } = useAuth();
  const { data: bills, isLoading } = useBills();
  const { data: horses } = useHorses();
  const disputeBill = useDisputeBill();

  const [showCreate, setShowCreate] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [disputingId, setDisputingId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  // Desde Hoy se llega con #factura-{id}. El navegador solo desplaza al cargar la página,
  // y para entonces la lista todavía no existe: lo hacemos a mano cuando llegan los datos.
  useEffect(() => {
    if (!bills?.length || typeof window === 'undefined') return;
    const hash = window.location.hash.slice(1);
    if (!hash.startsWith('factura-')) return;
    document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [bills]);

  const isEst = user?.role === 'establecimiento';
  const isProp = user?.role === 'propietario';

  const fotoDe = useMemo(() => new Map((horses ?? []).map((h) => [h.id, h.image_url])), [horses]);
  // El propietario no ve borradores (todavía no se los mandaron) y lo que tiene
  // por aprobar es solo lo enviado: lo observado ya lo contestó.
  const sinAprobar = (bills ?? []).filter((b) => b.status !== 'aprobada' && (isEst || b.status !== 'borrador'));
  const aprobadas = (bills ?? []).filter((b) => b.status === 'aprobada');
  const pendientesDeAprobacion = sinAprobar.filter((b) => b.status === 'enviada' || (isEst && b.status === 'disputada'));
  const borradores = sinAprobar.filter((b) => b.status === 'borrador');
  const openBill = (bills ?? []).find((b) => b.id === openId) ?? null;

  const resumenSub = isEst
    ? [plural(pendientesDeAprobacion.length, 'enviada', 'enviadas'), borradores.length ? plural(borradores.length, 'borrador', 'borradores') : null].filter(Boolean).join(' · ')
    : plural(pendientesDeAprobacion.length, 'factura', 'facturas');

  const fila = (bill: Bill) => (
    <li key={bill.id} id={`factura-${bill.id}`} className="group/row scroll-mt-24">
      <button
        type="button"
        onClick={() => setOpenId(bill.id)}
        className="flex min-h-[66px] w-full items-center gap-3 pl-4 text-left transition-colors hover:bg-[rgba(118,118,128,0.06)] active:bg-fill"
      >
        <FotoCaballo url={fotoDe.get(bill.horse_id)} name={bill.horse?.name} className="h-11 w-11 rounded-full" />
        <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] leading-[22px] text-label">{bill.horse?.name ?? 'Factura'}</span>
            <span className="mt-0.5 block truncate text-[15px] leading-5 text-label-2">{monthLabel(bill.month, bill.year)}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className={cn('block text-[17px] font-semibold tabular-nums leading-[22px]', bill.status === 'aprobada' ? 'text-label-2 font-normal' : 'text-label')}>
              {formatAmount(Number(bill.total), monedaDe(bill))}
            </span>
            {bill.status !== 'aprobada' && (
              <span className={cn('block text-[13px] font-semibold', ESTADO_TEXTO[bill.status])}>{STATUS_META[bill.status]?.label}</span>
            )}
          </span>
          <svg width="9" height="15" viewBox="0 0 9 15" fill="none" aria-hidden="true" className="shrink-0 text-chevron">
            <path d="M1.5 1.5 7.5 7.5l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
    </li>
  );

  return (
    <div>
      <PageHeader
        title="Facturación"
        action={isEst ? (
          <Button size="sm" onClick={() => setShowCreate(true)} iconLeft={<Plus className="h-4 w-4" />}>
            Nueva factura
          </Button>
        ) : undefined}
      />

      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3, 4].map((i) => <SkeletonRow key={i} />)}</div>
      ) : !bills?.length ? (
        <div className="rounded-[26px] bg-surface">
          <EmptyState
            icon={Receipt}
            title={isEst ? 'Todavía no hiciste facturas' : 'Todavía no tenés facturas'}
            message={isEst ? 'Llevá el control de lo que cobrás a cada propietario.' : 'Cuando el establecimiento te mande una, aparece acá.'}
            action={isEst ? { label: 'Nueva factura', onClick: () => setShowCreate(true) } : undefined}
          />
        </div>
      ) : (
        <div className="space-y-7">
          {pendientesDeAprobacion.length > 0 && (
            <div className="rounded-[26px] bg-surface px-4 py-4">
              <p className="text-[15px] font-semibold text-sys-orange-text">{isEst ? 'Falta que te aprueben' : 'Por aprobar'}</p>
              <p className="big-number mt-0.5 text-label">{totalPorMoneda(pendientesDeAprobacion)}</p>
              <p className="mt-0.5 text-[15px] text-label-2">{resumenSub}</p>
            </div>
          )}

          <div className="grid items-start gap-7 lg:grid-cols-2 lg:gap-5">
            {sinAprobar.length > 0 && (
              <GroupedList header="Sin aprobar" footer={isProp ? 'Tocá una factura para ver el detalle y aprobarla.' : undefined}>
                {sinAprobar.map(fila)}
              </GroupedList>
            )}
            {aprobadas.length > 0 && (
              <GroupedList header="Aprobadas">
                {aprobadas.map(fila)}
              </GroupedList>
            )}
          </div>
        </div>
      )}

      <CreateBillSheet key={showCreate ? 'abierta' : 'cerrada'} open={showCreate} onClose={() => setShowCreate(false)} />

      <BillDetailSheet
        bill={disputingId ? null : openBill}
        isEst={isEst}
        isProp={isProp}
        onClose={() => setOpenId(null)}
        onDispute={(id) => { setDisputingId(id); }}
      />

      {/* Hoja: disputar */}
      <Sheet
        open={!!disputingId}
        onClose={() => { setDisputingId(null); setDisputeReason(''); }}
        title="Disputar factura"
        size="sm"
        footer={
          <Button
            variant="danger"
            fullWidth
            disabled={!disputeReason.trim()}
            loading={disputeBill.isPending}
            onClick={async () => {
              if (!disputingId) return;
              await disputeBill.mutateAsync({ id: disputingId, reason: disputeReason });
              setDisputingId(null);
              setDisputeReason('');
              setOpenId(null);
            }}
          >
            Disputar
          </Button>
        }
      >
        <FormGroup header="Motivo">
          <div className="px-4">
            <textarea aria-label="Motivo de la disputa" rows={3} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="¿Qué no está bien?" className="field-input" />
          </div>
        </FormGroup>
      </Sheet>
    </div>
  );
}
