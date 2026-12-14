'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { FileSignature, Plus } from 'lucide-react';
import { ContractIllustration } from '@/components/illustrations';
import {
  useContracts, useCreateContract, useSignContract, useRejectContract, useDeleteContract,
  type Contract,
} from '@/hooks/use-contracts';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import { usePropietarios, useHorses } from '@/hooks/use-horses';
import { BuscarPersonaPorEmail } from '@/components/buscar-persona-email';
import { PageHeader, Button, EmptyState, ListSkeleton } from '@/components/ui';
import { Sheet } from '@/components/nativo/sheet';
import { FormGroup, FormRow, IconTile } from '@/components/nativo/list';
import { EstadoChip } from '@/components/nativo/controls';
import { Chevron, IconTilde } from '@/components/nativo/icons';
import { fechaCorta } from '@/components/nativo/caballo';
import { cn } from '@/lib/cn';

const STATUS_META: Record<string, { label: string; tono: 'ok' | 'alerta' | 'aviso'; color: string }> = {
  pending:  { label: 'Pendiente', tono: 'aviso',  color: 'var(--sys-orange)' },
  signed:   { label: 'Firmado',   tono: 'ok',     color: 'var(--sys-green)' },
  rejected: { label: 'Rechazado', tono: 'alerta', color: 'var(--sys-red)' },
};

const GRUPOS: { status: Contract['status']; titulo: string }[] = [
  { status: 'pending', titulo: 'Pendientes' },
  { status: 'signed', titulo: 'Firmados' },
  { status: 'rejected', titulo: 'Rechazados' },
];

/** "3 sep · 14:20" */
const fechaHora = (iso: string) =>
  `${fechaCorta(iso)} · ${new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}`;

const DEFAULT_BODY = `CONTRATO DE PENSIÓN EQUINA

Entre el establecimiento ({establecimiento}) y el propietario ({propietario}), se acuerda:

1. El caballo quedará alojado en las instalaciones del establecimiento.
2. El propietario se compromete al pago mensual según lo acordado.
3. El establecimiento proveerá alimentación, veterinaria básica y cuidados diarios.
4. Cualquier gasto extraordinario (cirugías, medicamentos especiales) será consultado y acordado con el propietario.
5. El contrato tiene una duración mínima de 3 meses, renovable automáticamente.

Firmado electrónicamente en HandicApp.`;

/* ─── Una parte que firma (línea de tiempo) ─── */
function FilaFirma({ label, at, ultimo }: { label: string; at: string | null; ultimo?: boolean }) {
  return (
    <div className="relative flex min-h-[48px] items-center gap-3 pl-4 pr-4">
      {!ultimo && <span aria-hidden="true" className="absolute left-[27px] top-[34px] h-[22px] w-0.5 bg-separator" />}
      {at ? (
        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--sys-green)] text-white">
          <IconTilde size={14} />
        </span>
      ) : (
        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[var(--sys-orange)]">
          <span className="h-2 w-2 rounded-full bg-[var(--sys-orange)]" />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate text-[17px] text-label">{label}</span>
      {at
        ? <span className="shrink-0 text-[15px] text-label-2">{fechaCorta(at)}</span>
        : <span className="shrink-0 text-[15px] font-semibold text-sys-orange-text">Falta firmar</span>}
    </div>
  );
}

/* ─── Firma dibujada (contrato abierto) ─── */
function FirmaImagen({ role, name, at, url }: { role: string; name: string | null; at: string | null; url: string | null }) {
  return (
    <div className="min-w-0 flex-1 rounded-[18px] bg-fill p-3">
      <p className="truncate text-[13px] font-semibold text-label-2">{role}</p>
      {at ? (
        <>
          {url && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={url} alt={`Firma de ${name ?? role}`} className="mt-2 h-16 w-full rounded-[12px] bg-white object-contain" />
          )}
          <p className="mt-2 truncate text-[15px] text-label">{name ?? '—'}</p>
          <p className="text-[13px] text-label-2">{fechaHora(at)}</p>
        </>
      ) : (
        <p className="mt-2 text-[15px] text-label-3">Sin firmar</p>
      )}
    </div>
  );
}

/* ─── Tarjeta de contrato ─── */
function ContractCard({
  contract, userId, onSign, onReject, onDelete,
}: {
  contract: Contract;
  userId: string;
  onSign: (c: Contract) => void;
  onReject: (c: Contract) => void;
  onDelete: (c: Contract) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const meta = STATUS_META[contract.status] ?? STATUS_META.pending;
  const isOwner = contract.owner_id === userId;
  const isEstablishment = contract.establishment_id === userId;

  // Doble firma: cada parte firma la suya. El contrato queda "signed" recién
  // cuando ambas firmaron.
  const ownerSigned = !!contract.signed_at;
  const establishmentSigned = !!contract.establishment_signed_at;
  const canSign =
    contract.status === 'pending' &&
    ((isOwner && !ownerSigned) || (isEstablishment && !establishmentSigned));
  const canReject = isOwner && !ownerSigned && contract.status === 'pending';
  const canCancel = isEstablishment && contract.status === 'pending' && !establishmentSigned && !ownerSigned;

  const contraparte = isOwner ? contract.establishment?.name : contract.owner?.name;
  const bajada = [contraparte, contract.horse?.name, fechaCorta(contract.created_at)].filter(Boolean).join(' · ');
  const estName = contract.establishment?.name ?? 'Establecimiento';
  const ownName = contract.owner?.name ?? 'Propietario';

  return (
    <article className="overflow-hidden rounded-[26px] bg-surface">
      <div className="flex items-start gap-3 px-4 pb-2 pt-4">
        <IconTile color={meta.color} size={36}><FileSignature size={18} strokeWidth={2.2} /></IconTile>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-semibold leading-[22px] text-label">{contract.title}</h3>
          <p className="mt-0.5 truncate text-[15px] leading-5 text-label-2">{bajada}</p>
        </div>
        <EstadoChip tono={meta.tono}>{meta.label}</EstadoChip>
      </div>

      {contract.status !== 'rejected' && (
        <div className="py-1">
          <FilaFirma label={isEstablishment ? 'Tu firma' : estName} at={contract.establishment_signed_at} />
          <FilaFirma label={isOwner ? 'Tu firma' : ownName} at={contract.signed_at} ultimo />
        </div>
      )}
      {contract.status === 'rejected' && contract.rejection_reason && (
        <p className="px-4 pb-3 text-[15px] leading-5 text-sys-red-text">Motivo: {contract.rejection_reason}</p>
      )}

      <div className="ml-4 border-t border-separator">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          aria-expanded={expanded}
          className="flex min-h-[48px] w-full items-center justify-between pr-4 text-[17px] text-tint"
        >
          {expanded ? 'Ocultar contrato' : 'Ver contrato'}
          <Chevron className={cn('shrink-0 text-chevron transition-transform', expanded && 'rotate-90')} />
        </button>
      </div>

      {expanded && (
        <div className="space-y-4 px-4 pb-4">
          <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap rounded-[18px] bg-fill p-3 font-sans text-[15px] leading-[22px] text-label">
            {contract.body}
          </pre>

          <div className="flex flex-col gap-3 sm:flex-row">
            <FirmaImagen
              role={estName}
              name={contract.establishment_signed_name}
              at={contract.establishment_signed_at}
              url={contract.establishment_signature_url}
            />
            <FirmaImagen
              role={ownName}
              name={contract.signed_name}
              at={contract.signed_at}
              url={contract.owner_signature_url}
            />
          </div>

          {(canSign || canReject) && (
            <div className="flex gap-2">
              {canReject && (
                <Button variant="outline" className="flex-1" onClick={() => onReject(contract)}>
                  Rechazar
                </Button>
              )}
              {canSign && (
                <Button className="flex-1" onClick={() => onSign(contract)}>
                  Firmar
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {canCancel && (
        <div className="ml-4 border-t border-separator">
          <button type="button" onClick={() => onDelete(contract)} className="flex min-h-[48px] w-full items-center pr-4 text-[17px] text-sys-red-text">
            Cancelar contrato
          </button>
        </div>
      )}
    </article>
  );
}

/* ─── Lienzo de firma: toma el ancho de su contenedor ─── */
function PadFirma({ padRef, onEnd }: { padRef: React.RefObject<SignatureCanvas | null>; onEnd: () => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (boxRef.current) setWidth(Math.floor(boxRef.current.clientWidth));
  }, []);
  return (
    <div ref={boxRef} className="overflow-hidden rounded-[26px] bg-white">
      {width > 0 && (
        <SignatureCanvas
          ref={padRef}
          penColor="black"
          onEnd={onEnd}
          canvasProps={{ className: 'block touch-none', width, height: 180 }}
        />
      )}
    </div>
  );
}

/* ─── Page ─── */
export default function ContratosPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const { data: contracts, isLoading } = useContracts();
  // Solo el admin ve el listado entero de propietarios; el establecimiento lo busca por email exacto.
  const esAdmin = user?.role === 'admin';
  const { data: propietarios } = usePropietarios(esAdmin);
  const [ownerName, setOwnerName] = useState('');
  const { data: horses } = useHorses();
  const createContract = useCreateContract();
  const signContract = useSignContract();
  const rejectContract = useRejectContract();
  const deleteContract = useDeleteContract();

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    owner_id: '',
    horse_id: '',
    title: 'Contrato de Pensión',
    body: DEFAULT_BODY,
  });
  const [signingContract, setSigningContract] = useState<Contract | null>(null);
  const [signedName, setSignedName] = useState('');
  const [hasSignature, setHasSignature] = useState(false);
  const sigPadRef = useRef<SignatureCanvas>(null);
  const [rejectingContract, setRejectingContract] = useState<Contract | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const isEstablishment = user?.role === 'establecimiento' || user?.role === 'admin';

  const resetForm = () => {
    setForm({ owner_id: '', horse_id: '', title: 'Contrato de Pensión', body: DEFAULT_BODY });
    setOwnerName('');
  };
  const closeCreate = () => { setShowCreate(false); resetForm(); };

  // Abre la hoja de firma autocompletando con el nombre del usuario actual.
  const openSign = (c: Contract) => {
    setSigningContract(c);
    setSignedName(user?.name ?? '');
    setHasSignature(false);
  };
  const closeSign = () => {
    setSigningContract(null);
    setSignedName('');
    setHasSignature(false);
  };
  const clearSignature = () => {
    sigPadRef.current?.clear();
    setHasSignature(false);
  };
  const confirmSign = async () => {
    if (!signingContract || !sigPadRef.current) return;
    if (sigPadRef.current.isEmpty() || !signedName.trim()) return;
    const canvas = sigPadRef.current.getCanvas();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png'),
    );
    if (!blob) return;
    const file = new File([blob], 'firma.png', { type: 'image/png' });
    await signContract.mutateAsync({ id: signingContract.id, signature: file, signed_name: signedName.trim() });
    closeSign();
  };
  const closeReject = () => { setRejectingContract(null); setRejectReason(''); };
  const confirmReject = async () => {
    if (!rejectingContract) return;
    await rejectContract.mutateAsync({ id: rejectingContract.id, reason: rejectReason });
    closeReject();
  };
  const handleDelete = async (c: Contract) => {
    const ok = await confirm({ title: 'Cancelar contrato', message: `“${c.title}” se borra y nadie lo va a poder firmar.`, confirmLabel: 'Cancelar contrato', cancelLabel: 'Volver', danger: true });
    if (ok) deleteContract.mutate(c.id);
  };

  const pendientes = (contracts ?? []).filter((c) => c.status === 'pending').length;

  return (
    <div>
      <PageHeader
        title="Contratos"
        subtitle={pendientes > 0 ? `${pendientes} sin cerrar` : 'De pensión, con firma electrónica'}
        action={isEstablishment ? (
          <Button size="sm" onClick={() => setShowCreate(true)} iconLeft={<Plus className="h-4 w-4" />}>
            Nuevo contrato
          </Button>
        ) : undefined}
      />

      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : !contracts?.length ? (
        <div className="rounded-[26px] bg-surface">
          <EmptyState
            icon={ContractIllustration}
            illustration
            title={isEstablishment ? 'Todavía no creaste contratos' : 'No tenés contratos'}
            message={isEstablishment ? 'Tus propietarios los firman desde la app, sin papel.' : 'Cuando un establecimiento te mande uno, aparece acá.'}
            action={isEstablishment ? { label: 'Crear contrato', onClick: () => setShowCreate(true) } : undefined}
          />
        </div>
      ) : (
        <div className="space-y-7">
          {GRUPOS.map(({ status, titulo }) => {
            const items = contracts.filter((c) => c.status === status);
            if (!items.length) return null;
            return (
              <section key={status}>
                <h2 className="group-header">{titulo}</h2>
                <div className="grid items-start gap-3 lg:grid-cols-2">
                  {items.map((c) => (
                    <ContractCard
                      key={c.id}
                      contract={c}
                      userId={user?.id ?? ''}
                      onSign={openSign}
                      onReject={setRejectingContract}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* ── Hoja: crear contrato ── */}
      <Sheet
        open={showCreate}
        onClose={closeCreate}
        title="Nuevo contrato"
        size="xl"
        formId="create-contract-form"
        confirmLabel="Crear contrato"
        confirmLoading={createContract.isPending}
        confirmDisabled={!form.owner_id || !form.title}
      >
        <form
          id="create-contract-form"
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form.owner_id || !form.title) return;
            // Reemplazar tokens del template con los nombres reales antes de enviar.
            const establecimiento = user?.name ?? 'el establecimiento';
            const propietario = ownerName
              || (propietarios ?? []).find((p) => p.id === form.owner_id)?.name
              || 'el propietario';
            const body = form.body
              .replace(/\{establecimiento\}/g, establecimiento)
              .replace(/\{propietario\}/g, propietario);
            await createContract.mutateAsync({ ...form, body, horse_id: form.horse_id || undefined });
            closeCreate();
          }}
        >
          {!esAdmin && (
            <FormGroup header="Propietario" footer="Escribí el email con el que el propietario se registró en HandicApp. Recibe un aviso para firmarlo.">
              <BuscarPersonaPorEmail
                id="ct-owner-email"
                role="propietario"
                value={form.owner_id ? { id: form.owner_id, name: ownerName } : null}
                onChange={(p) => { setForm((f) => ({ ...f, owner_id: p?.id ?? '' })); setOwnerName(p?.name ?? ''); }}
              />
            </FormGroup>
          )}
          <FormGroup footer={esAdmin ? 'El propietario recibe un aviso para firmarlo.' : undefined}>
            {esAdmin && (
              <FormRow label="Propietario" htmlFor="ct-owner">
                <select id="ct-owner" className="field-input" required value={form.owner_id}
                  onChange={(e) => setForm((p) => ({ ...p, owner_id: e.target.value }))}>
                  <option value="">Elegir</option>
                  {(propietarios ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </FormRow>
            )}
            <FormRow label="Caballo" htmlFor="ct-horse">
              <select id="ct-horse" className="field-input" value={form.horse_id}
                onChange={(e) => setForm((p) => ({ ...p, horse_id: e.target.value }))}>
                <option value="">Ninguno en particular</option>
                {(horses ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </FormRow>
            <FormRow label="Título" htmlFor="ct-title">
              <input id="ct-title" className="field-input" required value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
            </FormRow>
          </FormGroup>
          <FormGroup header="Texto del contrato">
            <div className="px-4">
              <textarea aria-label="Texto del contrato" className="field-input" rows={12} required value={form.body}
                onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))} />
            </div>
          </FormGroup>
        </form>
      </Sheet>

      {/* ── Hoja: firmar ── */}
      <Sheet
        open={!!signingContract}
        onClose={closeSign}
        title="Firmar"
        description={signingContract?.title}
        size="md"
        onConfirm={confirmSign}
        confirmLabel="Confirmar firma"
        confirmLoading={signContract.isPending}
        confirmDisabled={!signedName.trim() || !hasSignature}
      >
        <div className="space-y-5">
          <section>
            <div className="mb-2 flex items-baseline justify-between px-5">
              <h3 className="text-[15px] font-semibold text-label">Tu firma</h3>
              <button type="button" onClick={clearSignature} className="text-[15px] text-tint">Borrar</button>
            </div>
            {signingContract && <PadFirma padRef={sigPadRef} onEnd={() => setHasSignature(true)} />}
            <p className="mt-2 px-5 text-[13px] leading-[18px] text-label-2">Dibujala con el dedo o el mouse. Queda con fecha y hora.</p>
          </section>
          <FormGroup>
            <FormRow label="Nombre" htmlFor="ct-signed-name">
              <input id="ct-signed-name" className="field-input" value={signedName} placeholder="Nombre completo"
                onChange={(e) => setSignedName(e.target.value)} />
            </FormRow>
          </FormGroup>
        </div>
      </Sheet>

      {/* ── Hoja: rechazar ── */}
      <Sheet
        open={!!rejectingContract}
        onClose={closeReject}
        title="Rechazar contrato"
        size="sm"
        footer={
          <Button variant="danger" fullWidth loading={rejectContract.isPending} onClick={confirmReject}>
            Rechazar
          </Button>
        }
      >
        <FormGroup header="Motivo (opcional)">
          <div className="px-4">
            <textarea aria-label="Motivo del rechazo" className="field-input" rows={3} value={rejectReason}
              placeholder="¿Qué querés que ajusten?"
              onChange={(e) => setRejectReason(e.target.value)} />
          </div>
        </FormGroup>
      </Sheet>
    </div>
  );
}
