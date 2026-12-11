'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Receipt, Users, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import { useToast } from '@/lib/toast-context';
import {
  useBills, useCreateBill, useSendBill, useDisputeBill, useDeleteBill, usePayBill, useResolveBill,
  useEmitirVarias, useCuentasCorrientes, useCuentaCorriente,
  CATEGORIAS_FACTURA, ESTADO_FACTURA, estadoFactura, monthLabel,
  type Bill, type CategoriaFactura, type CuentaResumida, type EmisionMasiva, type MovimientoCuenta, type SaldoCuenta,
} from '@/hooks/use-billing';
import { useHorses } from '@/hooks/use-horses';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { SkeletonRow } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, FormGroup, FormRow } from '@/components/nativo/list';
import { Segmented, Switch } from '@/components/nativo/controls';
import { IconTilde } from '@/components/nativo/icons';
import { FotoCaballo, fechaCorta } from '@/components/nativo/caballo';
import { formatAmount, type Currency } from '@/lib/currency';
import { cn } from '@/lib/cn';
import { hoyISO } from '../../../../../packages/shared/src/sanidad';

const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][i] }));

const CATEGORIA_LABEL: Record<CategoriaFactura, string> = {
  alimentacion: 'Alimentación',
  veterinario: 'Veterinario',
  herradero: 'Herradero',
  entrenamiento: 'Entrenamiento',
  mantenimiento: 'Mantenimiento',
  transporte: 'Transporte',
  otros: 'Otros',
};

const monedaDe = (bill: Bill): Currency => (bill.currency === 'USD' ? 'USD' : 'ARS');

/** Suma por moneda: "$865.000" o "$865.000 + US$ 1.200". */
function totalPorMoneda(bills: Bill[]): string {
  const ars = bills.filter((b) => monedaDe(b) === 'ARS').reduce((s, b) => s + Number(b.total), 0);
  const usd = bills.filter((b) => monedaDe(b) === 'USD').reduce((s, b) => s + Number(b.total), 0);
  const partes = [];
  if (ars || !usd) partes.push(formatAmount(ars, 'ARS'));
  if (usd) partes.push(formatAmount(usd, 'USD'));
  return partes.join(' + ');
}

/** Lo que debe en cada moneda: "$120.000 + US$ 300". Vacío si no debe nada. */
function debeTexto(saldos: SaldoCuenta[]): string {
  return saldos.filter((s) => s.debe > 0).map((s) => formatAmount(s.debe, s.currency)).join(' + ');
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Segunda línea de la fila: el concepto (emisiones masivas) o el mes facturado. */
function bajadaFactura(bill: Bill): string {
  const periodo = bill.issue_date ? fechaCorta(bill.issue_date) : monthLabel(bill.month, bill.year);
  return bill.concept ? `${bill.concept} · ${periodo}` : monthLabel(bill.month, bill.year);
}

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

/* ─── Hoja: cobro a varios (emisión masiva) ─── */

function CobroVariosSheet({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data: horses } = useHorses();
  const emitir = useEmitirVarias();
  // Mismo criterio que la factura individual: caballos ajenos que están en la caballeriza.
  const facturables = useMemo(
    () => (horses ?? []).filter((h) => h.owner_id !== user?.id && (h.establishment_id || h.organization_id)),
    [horses, user?.id],
  );
  const [concepto, setConcepto] = useState('');
  const [categoria, setCategoria] = useState<CategoriaFactura | ''>('');
  const [monto, setMonto] = useState('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [fecha, setFecha] = useState(() => hoyISO());
  const [todos, setTodos] = useState(true);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [notas, setNotas] = useState('');
  const [resultado, setResultado] = useState<EmisionMasiva | null>(null);

  const montoNum = parseFloat(monto || '0');
  const cantidad = todos ? facturables.length : elegidos.length;
  const listo = concepto.trim().length > 0 && montoNum > 0 && !!fecha && cantidad > 0;
  const alternar = (id: string) => setElegidos((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    try {
      const res = await emitir.mutateAsync({
        concept: concepto.trim(),
        category: categoria || undefined,
        amount: montoNum,
        date: fecha,
        currency,
        ...(todos ? { all_horses: true } : { horse_ids: elegidos }),
        notes: notas.trim() || undefined,
      });
      toast.success(`${plural(res.creadas.length, 'factura emitida', 'facturas emitidas')} por ${formatAmount(res.total, res.currency)}`);
      // Si alguno quedó afuera, se muestra cuál y por qué antes de cerrar.
      if (res.omitidos.length) setResultado(res);
      else onClose();
    } catch { /* el toast ya avisó; la hoja queda abierta */ }
  };

  if (resultado) {
    return (
      <Sheet open onClose={onClose} title="Cobro emitido" size="lg" onConfirm={onClose}>
        <div className="space-y-5">
          <div className="rounded-[26px] bg-surface px-4 py-4">
            <p className="text-[15px] font-semibold text-sys-green-text">{plural(resultado.creadas.length, 'factura emitida', 'facturas emitidas')}</p>
            <p className="big-number mt-0.5 text-label">{formatAmount(resultado.total, resultado.currency)}</p>
          </div>
          <GroupedList header={`No se facturaron · ${resultado.omitidos.length}`}>
            {resultado.omitidos.map((o) => (
              <ListRow key={o.horse_id} title={o.horse_name} subtitle={<span className="whitespace-normal">{o.motivo}</span>} chevron={false} />
            ))}
          </GroupedList>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Cobro a varios"
      size="lg"
      formId="cobro-varios-form"
      confirmLabel="Emitir"
      confirmLoading={emitir.isPending}
      confirmDisabled={!listo}
    >
      <form id="cobro-varios-form" onSubmit={handleSubmit} className="space-y-5">
        <FormGroup footer="Se emite una factura por caballo, a nombre de su dueño. Queda enviada y suma a su cuenta.">
          <FormRow label="Concepto" htmlFor="cv-concepto">
            <input id="cv-concepto" type="text" required maxLength={200} value={concepto} onChange={(e) => setConcepto(e.target.value)}
              placeholder="Ej. Pensión de diciembre" className="field-input" />
          </FormRow>
          <FormRow label="Categoría" htmlFor="cv-categoria">
            <select id="cv-categoria" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaFactura | '')} className="field-input">
              <option value="">Sin categoría</option>
              {CATEGORIAS_FACTURA.map((c) => <option key={c} value={c}>{CATEGORIA_LABEL[c]}</option>)}
            </select>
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
          <FormRow label="Monto por caballo" htmlFor="cv-monto">
            <input id="cv-monto" type="number" inputMode="decimal" required min="0.01" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)}
              placeholder="0" className="field-input text-right font-semibold" />
          </FormRow>
          <FormRow label="Fecha" htmlFor="cv-fecha">
            <input id="cv-fecha" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} className="field-input text-right" />
          </FormRow>
        </FormGroup>

        <GroupedList
          header={todos ? 'Caballos' : `Caballos · ${elegidos.length}`}
          footer={facturables.length === 0 ? 'No hay caballos de otros propietarios en tu caballeriza.' : undefined}
        >
          <ListRow
            title="Todos los caballos"
            subtitle={plural(facturables.length, 'caballo', 'caballos')}
            chevron={false}
            trailing={<Switch checked={todos} onChange={setTodos} label="Facturar a todos los caballos" />}
          />
          {!todos && facturables.map((h) => {
            const activo = elegidos.includes(h.id);
            return (
              <ListRow
                key={h.id}
                onClick={() => alternar(h.id)}
                chevron={false}
                leading={<FotoCaballo url={h.image_url} name={h.name} className="h-9 w-9 rounded-full" iconSize={16} />}
                title={h.name}
                subtitle={h.owner?.name}
                trailing={
                  <span role="checkbox" aria-checked={activo} aria-label={`Facturar a ${h.name}`}
                    className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
                      activo ? 'bg-tint text-white' : 'border-2 border-chevron text-transparent')}>
                    <IconTilde size={12} />
                  </span>
                }
              />
            );
          })}
        </GroupedList>

        <FormGroup header="Notas">
          <div className="px-4">
            <textarea aria-label="Notas" rows={2} maxLength={1000} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" className="field-input" />
          </div>
        </FormGroup>

        {listo && (
          <div className="flex min-h-[52px] items-center justify-between rounded-[26px] bg-surface px-4">
            <span className="text-[17px] font-semibold text-label">Total · {plural(cantidad, 'factura', 'facturas')}</span>
            <span className="text-[17px] font-semibold tabular-nums text-label">{formatAmount(montoNum * cantidad, currency)}</span>
          </div>
        )}
      </form>
    </Sheet>
  );
}

/* ─── Hoja: marcar pagada ─── */

function PagoSheet({ billId, descripcion, onClose }: { billId: string; descripcion?: string; onClose: () => void }) {
  const pagar = usePayBill();
  const hoy = hoyISO();
  const [fecha, setFecha] = useState(hoy);
  const [nota, setNota] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await pagar.mutateAsync({ id: billId, paid_date: fecha, note: nota.trim() || undefined });
      onClose();
    } catch { /* el toast ya avisó */ }
  };

  return (
    <Sheet open onClose={onClose} title="Marcar pagada" description={descripcion} size="sm" formId="pago-form"
      confirmLabel="Marcar pagada" confirmLoading={pagar.isPending} confirmDisabled={!fecha}>
      <form id="pago-form" onSubmit={handleSubmit}>
        <FormGroup>
          <FormRow label="Fecha del pago" htmlFor="pago-fecha">
            <input id="pago-fecha" type="date" required max={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} className="field-input text-right" />
          </FormRow>
          <FormRow label="Nota" htmlFor="pago-nota">
            <input id="pago-nota" type="text" maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" className="field-input text-right" />
          </FormRow>
        </FormGroup>
      </form>
    </Sheet>
  );
}

/* ─── Hoja: detalle de la factura ─── */

function BillDetailSheet({
  bill, isEst, isProp, onClose, onDispute, onPagar,
}: {
  bill: Bill | null;
  isEst: boolean;
  isProp: boolean;
  onClose: () => void;
  onDispute: (id: string) => void;
  onPagar: (id: string) => void;
}) {
  const confirm = useConfirm();
  const sendBill = useSendBill();
  const resolveBill = useResolveBill();
  const payBill = usePayBill();
  const deleteBill = useDeleteBill();

  if (!bill) return null;
  const moneda = monedaDe(bill);
  const estado = estadoFactura(bill);
  const meta = ESTADO_FACTURA[estado];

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

  const desmarcarPago = async () => {
    const ok = await confirm({ title: '¿Desmarcar el pago?', message: 'La factura vuelve a figurar como impaga en la cuenta del propietario.', confirmLabel: 'Desmarcar', danger: true });
    if (!ok) return;
    await payBill.mutateAsync({ id: bill.id, paid: false });
  };

  const puedeEnviar = isEst && estado === 'borrador';
  const puedeCobrar = isEst && (estado === 'enviada' || estado === 'observada');
  const puedeResolver = isEst && estado === 'observada';
  // El propietario ya no aprueba: la factura impacta al enviarse. Solo puede observarla mientras esté impaga.
  const puedeObservar = isProp && estado === 'enviada';

  return (
    <Sheet
      open
      onClose={onClose}
      title={bill.horse?.name ?? 'Factura'}
      size="md"
      footer={(puedeEnviar || puedeCobrar || puedeObservar) ? (
        <>
          {puedeEnviar && (
            <Button fullWidth loading={sendBill.isPending} onClick={async () => { await sendBill.mutateAsync(bill.id); onClose(); }}>
              Enviar al propietario
            </Button>
          )}
          {puedeResolver && (
            <Button variant="outline" fullWidth loading={resolveBill.isPending} onClick={async () => { await resolveBill.mutateAsync(bill.id); }}>
              Dar por resuelta
            </Button>
          )}
          {puedeCobrar && <Button fullWidth onClick={() => onPagar(bill.id)}>Marcar pagada</Button>}
          {puedeObservar && <Button variant="outline" fullWidth onClick={() => onDispute(bill.id)}>Observar</Button>}
        </>
      ) : undefined}
    >
      <div className="space-y-5">
        <div className="rounded-[26px] bg-surface px-4 py-4">
          <p className={cn('text-[15px] font-semibold', meta.texto)}>
            {meta.label}{estado === 'pagada' && bill.paid_date ? ` el ${fechaCorta(bill.paid_date)}` : ''}
          </p>
          <p className="big-number mt-0.5 text-label">{formatAmount(Number(bill.total), moneda)}</p>
          <p className="mt-0.5 text-[15px] text-label-2">{bajadaFactura(bill)}</p>
          {estado === 'pagada' && bill.payment_note && <p className="mt-2 text-[15px] leading-5 text-label-2">{bill.payment_note}</p>}
          {estado === 'observada' && bill.dispute_reason && <p className="mt-2 text-[15px] leading-5 text-sys-red-text">Motivo: {bill.dispute_reason}</p>}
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

        <GroupedList footer={puedeObservar ? 'Si algo no está bien, observala: el establecimiento recibe el motivo.' : undefined}>
          <ListRow title="Descargar PDF" tint onClick={descargarPdf} />
          {isEst && estado === 'pagada' && <ListRow title="Desmarcar pago" destructive onClick={desmarcarPago} disabled={payBill.isPending} />}
          {puedeEnviar && <ListRow title="Eliminar borrador" destructive onClick={eliminar} />}
        </GroupedList>
      </div>
    </Sheet>
  );
}

/* ─── Cuentas corrientes (establecimiento) ─── */

function SaldoTexto({ cuenta }: { cuenta: Pick<CuentaResumida, 'al_dia' | 'saldos'> }) {
  const debe = debeTexto(cuenta.saldos);
  return cuenta.al_dia || !debe
    ? <span className="shrink-0 text-[15px] font-semibold text-sys-green-text">Al día</span>
    : <span className="shrink-0 text-[17px] font-semibold tabular-nums text-label">{debe}</span>;
}

function CuentaSheet({ ownerId, onClose, onPagar }: { ownerId: string; onClose: () => void; onPagar: (m: MovimientoCuenta) => void }) {
  const { data: cuenta, isLoading, isError, refetch } = useCuentaCorriente(ownerId);
  const debe = cuenta ? debeTexto(cuenta.saldos) : '';

  return (
    <Sheet open onClose={onClose} title={cuenta?.owner.name ?? 'Cuenta corriente'} description="Cuenta corriente" size="lg">
      {isLoading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <SkeletonRow key={i} />)}</div>
      ) : isError || !cuenta ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="space-y-5">
          <div className="rounded-[26px] bg-surface px-4 py-4">
            <p className={cn('text-[15px] font-semibold', debe ? 'text-sys-orange-text' : 'text-sys-green-text')}>{debe ? 'Debe' : 'Al día'}</p>
            <p className="big-number mt-0.5 text-label">{debe || formatAmount(0, 'ARS')}</p>
            {(cuenta.owner.phone || cuenta.owner.email) && (
              <p className="mt-0.5 truncate text-[15px] text-label-2">{[cuenta.owner.phone, cuenta.owner.email].filter(Boolean).join(' · ')}</p>
            )}
          </div>

          {cuenta.saldos.map((s) => (
            <GroupedList key={s.currency} header={cuenta.saldos.length > 1 ? (s.currency === 'USD' ? 'Dólares' : 'Pesos') : 'Resumen'}>
              <ListRow title="Facturado" value={<span className="tabular-nums">{formatAmount(s.facturado, s.currency)}</span>} chevron={false} />
              <ListRow title="Pagado" value={<span className="tabular-nums">{formatAmount(s.pagado, s.currency)}</span>} chevron={false} />
              {s.observado > 0 && (
                <ListRow title="Observado" subtitle="No cuenta como deuda" value={<span className="tabular-nums">{formatAmount(s.observado, s.currency)}</span>} chevron={false} />
              )}
            </GroupedList>
          ))}

          <GroupedList header="Movimientos">
            {cuenta.movimientos.length === 0 ? (
              <ListRow title={<span className="text-label-2">Sin movimientos</span>} chevron={false} />
            ) : cuenta.movimientos.map((m) => {
              const esPago = m.tipo === 'pago';
              const impaga = !esPago && !m.pagada;
              return (
                <ListRow
                  key={m.id}
                  chevron={false}
                  title={esPago ? `Pago · ${m.concepto}` : m.concepto}
                  subtitle={
                    <>
                      {[m.horse_name, fechaCorta(m.fecha)].filter(Boolean).join(' · ')}
                      {impaga && m.observada && <span className="text-sys-red-text"> · Observada</span>}
                    </>
                  }
                  trailing={
                    <span className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className={cn('text-[17px] font-semibold tabular-nums', esPago ? 'text-sys-green-text' : m.pagada ? 'text-label-2' : 'text-label')}>
                        {esPago ? '−' : ''}{formatAmount(m.monto, m.currency)}
                      </span>
                      {impaga && (
                        <button type="button" onClick={() => onPagar(m)} className="text-[15px] font-semibold text-tint">Marcar pagada</button>
                      )}
                    </span>
                  }
                />
              );
            })}
          </GroupedList>
        </div>
      )}
    </Sheet>
  );
}

function CuentasCorrientes({ onAbrir }: { onAbrir: (ownerId: string) => void }) {
  const { data: cuentas, isLoading, isError, refetch } = useCuentasCorrientes();

  if (isLoading) return <div className="space-y-3">{[1, 2, 3, 4].map((i) => <SkeletonRow key={i} />)}</div>;
  if (isError) return <ErrorState onRetry={() => refetch()} />;
  if (!cuentas?.length) {
    return (
      <div className="rounded-[26px] bg-surface">
        <EmptyState icon={Users} title="Sin cuentas todavía" message="Cuando le envíes una factura a un propietario, su cuenta aparece acá." />
      </div>
    );
  }

  const conDeuda = cuentas.filter((c) => !c.al_dia);
  const alDia = cuentas.filter((c) => c.al_dia);
  const fila = (c: CuentaResumida) => (
    <ListRow
      key={c.owner.id}
      onClick={() => onAbrir(c.owner.id)}
      chevron
      leading={<Avatar name={c.owner.name ?? '?'} size="md" />}
      title={c.owner.name ?? 'Sin nombre'}
      subtitle={plural(c.facturas, 'factura', 'facturas')}
      trailing={<SaldoTexto cuenta={c} />}
    />
  );

  return (
    <div className="grid items-start gap-7 lg:grid-cols-2 lg:gap-5">
      {conDeuda.length > 0 && <GroupedList header={`Con saldo · ${conDeuda.length}`}>{conDeuda.map(fila)}</GroupedList>}
      {alDia.length > 0 && <GroupedList header={`Al día · ${alDia.length}`}>{alDia.map(fila)}</GroupedList>}
    </div>
  );
}

/* ─── Página ─── */

type Vista = 'facturas' | 'cuentas';

export default function FacturacionPage() {
  const { user } = useAuth();
  const { data: bills, isLoading } = useBills();
  const { data: horses } = useHorses();
  const disputeBill = useDisputeBill();

  const [vista, setVista] = useState<Vista>('facturas');
  const [showCreate, setShowCreate] = useState(false);
  const [showVarios, setShowVarios] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [disputingId, setDisputingId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [cuentaId, setCuentaId] = useState<string | null>(null);
  const [pago, setPago] = useState<{ id: string; descripcion?: string } | null>(null);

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
  // El propietario no ve borradores (todavía no se los mandaron).
  const visibles = (bills ?? []).filter((b) => isEst || b.status !== 'borrador');
  const pendientes = visibles.filter((b) => estadoFactura(b) !== 'pagada');
  const pagadas = visibles.filter((b) => estadoFactura(b) === 'pagada');
  // Lo que se debe hoy: enviado e impago. Lo observado no cuenta hasta que se resuelva.
  const porCobrar = pendientes.filter((b) => estadoFactura(b) === 'enviada');
  const observadas = pendientes.filter((b) => estadoFactura(b) === 'observada');
  const borradores = pendientes.filter((b) => estadoFactura(b) === 'borrador');
  const openBill = (bills ?? []).find((b) => b.id === openId) ?? null;

  const resumenSub = [
    plural(porCobrar.length, isEst ? 'enviada' : 'factura', isEst ? 'enviadas' : 'facturas'),
    observadas.length ? plural(observadas.length, 'observada', 'observadas') : null,
    borradores.length ? plural(borradores.length, 'borrador', 'borradores') : null,
  ].filter(Boolean).join(' · ');

  const fila = (bill: Bill) => {
    const estado = estadoFactura(bill);
    return (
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
              <span className="mt-0.5 block truncate text-[15px] leading-5 text-label-2">{bajadaFactura(bill)}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className={cn('block text-[17px] font-semibold tabular-nums leading-[22px]', estado === 'pagada' ? 'text-label-2 font-normal' : 'text-label')}>
                {formatAmount(Number(bill.total), monedaDe(bill))}
              </span>
              {estado !== 'pagada' && (
                <span className={cn('block text-[13px] font-semibold', ESTADO_FACTURA[estado].texto)}>{ESTADO_FACTURA[estado].label}</span>
              )}
            </span>
            <svg width="9" height="15" viewBox="0 0 9 15" fill="none" aria-hidden="true" className="shrink-0 text-chevron">
              <path d="M1.5 1.5 7.5 7.5l-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div>
      <PageHeader
        title="Facturación"
        action={isEst ? (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <Button size="sm" variant="outline" onClick={() => setShowVarios(true)} iconLeft={<Users className="h-4 w-4" />}>
              Cobro a varios
            </Button>
            <Button size="sm" onClick={() => setShowCreate(true)} iconLeft={<Plus className="h-4 w-4" />}>
              Nueva factura
            </Button>
          </div>
        ) : undefined}
      />

      {isEst && (
        <Segmented<Vista>
          ariaLabel="Vista de facturación"
          value={vista}
          onChange={setVista}
          className="mb-5 sm:max-w-[320px]"
          options={[{ value: 'facturas', label: 'Facturas' }, { value: 'cuentas', label: 'Cuentas corrientes' }]}
        />
      )}

      {isEst && vista === 'cuentas' ? (
        <CuentasCorrientes onAbrir={setCuentaId} />
      ) : isLoading ? (
        <div className="space-y-3">{[1, 2, 3, 4].map((i) => <SkeletonRow key={i} />)}</div>
      ) : !visibles.length ? (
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
          {(porCobrar.length > 0 || observadas.length > 0) && (
            <div className="rounded-[26px] bg-surface px-4 py-4">
              <p className="text-[15px] font-semibold text-sys-orange-text">{isEst ? 'Por cobrar' : 'A pagar'}</p>
              <p className="big-number mt-0.5 text-label">{totalPorMoneda(porCobrar)}</p>
              <p className="mt-0.5 text-[15px] text-label-2">{resumenSub}</p>
            </div>
          )}

          <div className="grid items-start gap-7 lg:grid-cols-2 lg:gap-5">
            {pendientes.length > 0 && (
              <GroupedList header="Pendientes" footer={isProp ? 'Tocá una factura para ver el detalle. Si algo no está bien, podés observarla.' : undefined}>
                {pendientes.map(fila)}
              </GroupedList>
            )}
            {pagadas.length > 0 && (
              <GroupedList header="Pagadas">
                {pagadas.map(fila)}
              </GroupedList>
            )}
          </div>
        </div>
      )}

      <CreateBillSheet key={showCreate ? 'abierta' : 'cerrada'} open={showCreate} onClose={() => setShowCreate(false)} />
      {showVarios && <CobroVariosSheet onClose={() => setShowVarios(false)} />}

      <BillDetailSheet
        bill={disputingId || pago ? null : openBill}
        isEst={isEst}
        isProp={isProp}
        onClose={() => setOpenId(null)}
        onDispute={(id) => { setDisputingId(id); }}
        onPagar={(id) => setPago({ id, descripcion: openBill ? `${openBill.horse?.name ?? 'Factura'} · ${formatAmount(Number(openBill.total), monedaDe(openBill))}` : undefined })}
      />

      {/* Cuenta corriente de un propietario (se oculta mientras se carga un pago) */}
      {cuentaId && !pago && (
        <CuentaSheet
          ownerId={cuentaId}
          onClose={() => setCuentaId(null)}
          onPagar={(m) => setPago({ id: m.bill_id, descripcion: `${m.concepto} · ${formatAmount(m.monto, m.currency)}` })}
        />
      )}

      {pago && <PagoSheet billId={pago.id} descripcion={pago.descripcion} onClose={() => setPago(null)} />}

      {/* Hoja: observar */}
      <Sheet
        open={!!disputingId}
        onClose={() => { setDisputingId(null); setDisputeReason(''); }}
        title="Observar factura"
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
            Enviar observación
          </Button>
        }
      >
        <FormGroup header="Motivo" footer="El establecimiento recibe tu observación. Mientras esté observada, no cuenta como deuda.">
          <div className="px-4">
            <textarea aria-label="Motivo de la observación" rows={3} maxLength={1000} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="¿Qué no está bien?" className="field-input" />
          </div>
        </FormGroup>
      </Sheet>
    </div>
  );
}
