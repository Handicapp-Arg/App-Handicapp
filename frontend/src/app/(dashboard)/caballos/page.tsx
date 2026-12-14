'use client';

import { cn } from '@/lib/cn';

import { useState, useRef, useEffect, useCallback, useContext, createContext } from 'react';
import {
  BotonConsultarSenasa, errorMicrochip, errorRenspa, limpiarMicrochip, limpiarRenspa,
  microchipParaGuardar, renspaParaGuardar,
} from '@/components/identificacion';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useHorses,
  useCreateHorse,
  useUpdateHorse,
  useDeleteHorse,
  useUploadHorseImage,
  useRemoveHorseImage,
  useEstablishments,
  usePropietarios,
} from '@/hooks/use-horses';
import { useBreeds, useActivities } from '@/hooks/use-catalog-items';
import { useAuth } from '@/lib/auth-context';
import { getErrorMessage } from '@/lib/errors';
import ImagePicker from '@/components/image-picker';
import ConfirmDialog from '@/components/confirm-dialog';
import { Plus, Search as SearchIcon, X } from 'lucide-react';
import { HorseIllustration } from '@/components/illustrations';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { usePlanStatus } from '@/hooks/use-plan';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, IconTile, FormGroup, FormRow } from '@/components/nativo/list';
import { Progress, EstadoChip } from '@/components/nativo/controls';
import { Chevron } from '@/components/nativo/icons';
import { TarjetaCaballo, FotoCaballo, hoyLargo } from '@/components/nativo/caballo';
import { useResumenRutina } from '@/components/rutina';
import { CampoPelaje } from '@/components/pelaje';
import type { Horse } from '@/types';

interface DatosEdicion {
  name: string;
  birth_date: string | null;
  /** Solo viaja si quien edita puede mudar el caballo (dueño o admin). */
  establishment_id?: string | null;
  microchip: string | null;
  renspa: string | null;
  breed_id: string | null;
  activity_id: string | null;
  sex: 'macho' | 'hembra' | 'castrado' | null;
  color: string | null;
  internal_number: string | null;
  field_name: string | null;
  lot_name: string | null;
}

function EditModal({
  horse,
  establishments,
  puedeMudar,
  breeds,
  activities,
  onClose,
  onSave,
  onImageUpload,
  onRemoveImage,
  isPending,
  isError,
}: {
  horse: Horse;
  establishments?: { id: string; name: string }[];
  /** Cambiar dónde está el caballo: solo su dueño y el admin. */
  puedeMudar: boolean;
  breeds?: { id: string; name: string }[];
  activities?: { id: string; name: string }[];
  onClose: () => void;
  onSave: (data: DatosEdicion) => Promise<void>;
  onImageUpload: (file: File) => void;
  onRemoveImage: () => void;
  isPending: boolean;
  isError: boolean;
}) {
  const [name, setName] = useState(horse.name);
  const [birthDate, setBirthDate] = useState(horse.birth_date ?? '');
  const [establishmentId, setEstablishmentId] = useState(horse.establishment_id ?? '');
  const [microchip, setMicrochip] = useState(horse.microchip ?? '');
  const [renspa, setRenspa] = useState(horse.renspa ?? '');
  const [errorIdent, setErrorIdent] = useState<string | null>(null);
  const [breedId, setBreedId] = useState(horse.breed_id ?? '');
  const [activityId, setActivityId] = useState(horse.activity_id ?? '');
  const [sex, setSex] = useState<string>(horse.sex ?? '');
  const [color, setColor] = useState(horse.color ?? '');
  const [internalNumber, setInternalNumber] = useState(horse.internal_number ?? '');
  const [fieldName, setFieldName] = useState(horse.field_name ?? '');
  const [lotName, setLotName] = useState(horse.lot_name ?? '');
  const [imageFiles, setImageFiles] = useState<File[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const err = errorMicrochip(microchip) ?? errorRenspa(renspa);
    setErrorIdent(err);
    if (err) return;
    await onSave({
      name,
      birth_date: birthDate || null,
      ...(puedeMudar ? { establishment_id: establishmentId || null } : {}),
      microchip: microchipParaGuardar(microchip),
      renspa: renspaParaGuardar(renspa),
      breed_id: breedId || null,
      activity_id: activityId || null,
      sex: (sex || null) as 'macho' | 'hembra' | 'castrado' | null,
      color: color.trim().toLowerCase() || null,
      internal_number: internalNumber.trim() || null,
      field_name: fieldName.trim() || null,
      lot_name: lotName.trim() || null,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFiles([file]);
    e.target.value = '';
    onImageUpload(file);
  };

  const currentImage = imageFiles.length > 0
    ? URL.createObjectURL(imageFiles[0])
    : horse.image_url;

  return (
    <Sheet open onClose={onClose} title="Editar caballo" formId="form-editar-caballo" confirmLabel="Guardar cambios" confirmLoading={isPending} size="lg">
      <form id="form-editar-caballo" onSubmit={handleSubmit} className="space-y-6">
        {/* Foto */}
        <div className="flex flex-col items-center gap-2 pt-1">
          <FotoCaballo url={currentImage} name={horse.name} className="h-24 w-24 rounded-full" iconSize={40} />
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          <div className="flex gap-4">
            <button type="button" onClick={() => fileInputRef.current?.click()} className="text-[15px] font-semibold text-tint">
              {currentImage ? 'Cambiar foto' : 'Agregar foto'}
            </button>
            {currentImage && (
              <button type="button" onClick={onRemoveImage} className="text-[15px] font-semibold text-sys-red-text">Quitar</button>
            )}
          </div>
        </div>

        <FormGroup>
          <FormRow label="Nombre" htmlFor="ed-nombre">
            <input id="ed-nombre" type="text" required value={name} onChange={(e) => setName(e.target.value)} className="field-input" />
          </FormRow>
          <FormRow label="Sexo" htmlFor="ed-sexo">
            <select id="ed-sexo" value={sex} onChange={(e) => setSex(e.target.value)} className="field-input">
              <option value="">Sin especificar</option>
              <option value="macho">Macho</option>
              <option value="hembra">Hembra</option>
              <option value="castrado">Castrado</option>
            </select>
          </FormRow>
          <CampoPelaje id="ed-pelaje" value={color} onChange={setColor} />
          <FormRow label="Nacimiento" htmlFor="ed-nac">
            <input id="ed-nac" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="field-input" />
          </FormRow>
          {puedeMudar && establishments && establishments.length > 0 && (
            <FormRow label="Establecimiento" htmlFor="ed-est">
              <select id="ed-est" value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className="field-input">
                <option value="">Sin establecimiento</option>
                {establishments.map((est) => <option key={est.id} value={est.id}>{est.name}</option>)}
              </select>
            </FormRow>
          )}
        </FormGroup>

        <FormGroup header="Número y ubicación" footer="Opcional. El número no se repite dentro de la caballeriza y sirve para buscarlo.">
          <FormRow label="Número" htmlFor="ed-numero">
            <input id="ed-numero" type="text" maxLength={20} value={internalNumber} onChange={(e) => setInternalNumber(e.target.value)} placeholder="Ej. 214" className="field-input" />
          </FormRow>
          <FormRow label="Campo" htmlFor="ed-campo">
            <input id="ed-campo" type="text" maxLength={60} value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="Opcional" className="field-input" />
          </FormRow>
          <FormRow label="Lote" htmlFor="ed-lote">
            <input id="ed-lote" type="text" maxLength={60} value={lotName} onChange={(e) => setLotName(e.target.value)} placeholder="Opcional" className="field-input" />
          </FormRow>
        </FormGroup>

        <FormGroup header="Clasificación">
          {breeds && breeds.length > 0 && (
            <FormRow label="Raza" htmlFor="ed-raza">
              <select id="ed-raza" value={breedId} onChange={(e) => setBreedId(e.target.value)} className="field-input">
                <option value="">Sin raza</option>
                {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormRow>
          )}
          {activities && activities.length > 0 && (
            <FormRow label="Actividad" htmlFor="ed-act">
              <select id="ed-act" value={activityId} onChange={(e) => setActivityId(e.target.value)} className="field-input">
                <option value="">Sin actividad</option>
                {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </FormRow>
          )}
        </FormGroup>

        <FormGroup
          header="Identificación oficial"
          footer={errorIdent
            ? <span role="alert" className="text-sys-red-text">{errorIdent}</span>
            : <>Microchip de 15 dígitos. Sin RENSPA, vale el de la caballeriza. <BotonConsultarSenasa renspa={renspa || horse.organizacion_renspa} /></>}
        >
          <FormRow label="Microchip" htmlFor="ed-chip">
            <input
              id="ed-chip"
              type="text"
              value={microchip}
              onChange={(e) => { setMicrochip(limpiarMicrochip(e.target.value)); setErrorIdent(null); }}
              inputMode="numeric"
              placeholder="15 dígitos"
              aria-invalid={!!errorMicrochip(microchip)}
              className="field-input font-mono"
            />
          </FormRow>
          <FormRow label="RENSPA" htmlFor="ed-renspa">
            <input
              id="ed-renspa"
              type="text"
              value={renspa}
              onChange={(e) => { setRenspa(limpiarRenspa(e.target.value)); setErrorIdent(null); }}
              inputMode="numeric"
              placeholder="NN.NNN.N.NNNNN/NN"
              aria-invalid={!!errorRenspa(renspa)}
              className="field-input font-mono"
            />
          </FormRow>
        </FormGroup>

        {isError && <p role="alert" className="px-5 text-[15px] text-sys-red-text">No se pudo guardar el caballo. Revisá los datos.</p>}

        <button type="submit" disabled={isPending}
          className="h-[52px] w-full rounded-full bg-tint text-[17px] font-semibold text-white transition active:scale-[0.99] disabled:opacity-50 sm:hidden">
          {isPending ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </form>
    </Sheet>
  );
}

// ── Página ────────────────────────────────────────────────────────────────────
type FiltroSanitario = 'atencion' | 'sin_cargar' | null;

// Predicados de los dos filtros sanitarios. Separados a propósito: "sin_datos" no es
// atención, porque si no el filtro incluye a casi todos y deja de servir.
const necesitaAtencion = (h: Horse) => h.health?.status === 'rojo' || h.health?.status === 'amarillo';
const tieneSinCargar = (h: Horse) => (h.health?.faltan ?? 0) > 0;

export default function CaballosPage() {
  const router = useRouter();
  const { data: horses, isLoading, error } = useHorses();
  const { user, can } = useAuth();
  const createHorse = useCreateHorse();
  const updateHorse = useUpdateHorse();
  const deleteHorse = useDeleteHorse();
  const uploadImage = useUploadHorseImage();
  const removeImage = useRemoveHorseImage();
  const { data: establishments } = useEstablishments();
  const { data: breeds } = useBreeds();
  const { data: activities } = useActivities();

  const { data: planStatus } = usePlanStatus();
  // Plan, límite y "Mejorar" solo con cobros activos (COBROS_ACTIVOS del backend).
  const plan = planStatus?.cobros_activos ? planStatus : undefined;
  // El listado de propietarios es solo del admin (al resto el servidor le da 403).
  const { data: propietarios } = usePropietarios(user?.role === 'admin');

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [microchip, setMicrochip] = useState('');
  const [renspa, setRenspa] = useState('');
  const [breedId, setBreedId] = useState('');
  const [activityId, setActivityId] = useState('');
  const [sex, setSex] = useState('');
  const [color, setColor] = useState('');
  const [internalNumber, setInternalNumber] = useState('');
  const [fieldName, setFieldName] = useState('');
  const [lotName, setLotName] = useState('');

  const [editingHorse, setEditingHorse] = useState<Horse | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const [confirmRemoveImage, setConfirmRemoveImage] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  // Filtros sanitarios que llegan desde Hoy: "atención" (rojo/amarillo: vencido o por
  // vencer) y "sin cargar" (vacunas que nunca se registraron). Son excluyentes porque
  // responden a preguntas distintas: qué está mal vs. qué falta informar (CONTEXT.md:
  // "Sin cargar" es información, no alarma). Leerlo en el initializer es seguro: el chip
  // y la lista se pintan recién cuando llegan los caballos (cliente), así que el HTML
  // del servidor no depende de este valor.
  const [filtro, setFiltro] = useState<FiltroSanitario>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('atencion') === '1') return 'atencion';
    if (params.get('sin_cargar') === '1') return 'sin_cargar';
    return null;
  });
  const soloAtencion = filtro === 'atencion';
  const soloSinCargar = filtro === 'sin_cargar';
  // Activar un filtro apaga el otro; la URL acompaña para que el estado sea compartible.
  const cambiarFiltro = (next: FiltroSanitario) => {
    setFiltro(next);
    router.replace(next ? `/caballos?${next}=1` : '/caballos');
  };

  // Abrir el modal de edición al llegar con ?edit={id} (desde el detalle del caballo)
  useEffect(() => {
    if (typeof window === 'undefined' || !horses) return;
    const editId = new URLSearchParams(window.location.search).get('edit');
    if (editId) {
      const h = horses.find((x) => x.id === editId);
      if (h) {
        setEditingHorse(h);
        router.replace('/caballos');
      }
    }
  }, [horses, router]);

  const handleCreate = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setCreateError(null);

    // Misma validación que el backend (packages/shared/src/identificacion.ts).
    const errIdent = errorMicrochip(microchip) ?? errorRenspa(renspa);
    if (errIdent) {
      setCreateError(errIdent);
      return;
    }

    try {
      const result = await createHorse.mutateAsync({
        name,
        birth_date: birthDate || undefined,
        owner_id: ownerId || undefined,
        establishment_id: establishmentId || undefined,
        microchip: microchipParaGuardar(microchip) ?? undefined,
        renspa: renspaParaGuardar(renspa) ?? undefined,
        breed_id: breedId || undefined,
        activity_id: activityId || undefined,
        sex: sex || undefined,
        color: color.trim().toLowerCase() || undefined,
        internal_number: internalNumber.trim() || undefined,
        field_name: fieldName.trim() || undefined,
        lot_name: lotName.trim() || undefined,
      });
      if (imageFiles.length > 0) {
        try {
          await uploadImage.mutateAsync({ id: result.horse.id, file: imageFiles[0] });
        } catch (imgErr) {
          setCreateError(getErrorMessage(imgErr, 'El caballo se creó pero falló la subida de la foto'));
          return;
        }
      }
      setName(''); setBirthDate(''); setImageFiles([]); setEstablishmentId(''); setOwnerId('');
      setMicrochip(''); setRenspa(''); setBreedId(''); setActivityId(''); setSex(''); setColor('');
      setInternalNumber(''); setFieldName(''); setLotName('');
      setShowForm(false);
    } catch (err) {
      setCreateError(getErrorMessage(err, 'No se pudo crear el caballo'));
    }
  };

  const closeCreateForm = () => {
    setShowForm(false);
    setCreateError(null);
  };

  const handleSaveEdit = async (data: DatosEdicion) => {
    if (!editingHorse) return;
    await updateHorse.mutateAsync({ id: editingHorse.id, ...data });
    setEditingHorse(null);
  };

  const esCampo = user?.role === 'peon' || user?.role === 'jinete';
  const puedeCrear = can('horses', 'create');
  const abrirAlta = () => { setCreateError(null); setShowForm(true); };

  if (isLoading) {
    return (
      <div>
        <PageHeader title="Caballos" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-[236px] animate-pulse rounded-[28px] bg-surface" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Caballos" />
        <ErrorState title="No pudimos cargar los caballos" message="Revisá la conexión e intentá de nuevo." onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const total = horses?.length ?? 0;
  const nAtencion = (horses ?? []).filter(necesitaAtencion).length;
  const nSinCargar = (horses ?? []).filter(tieneSinCargar).length;
  const q = search.toLowerCase();
  const base = soloAtencion
    ? (horses ?? []).filter(necesitaAtencion)
    : soloSinCargar
      ? (horses ?? []).filter(tieneSinCargar)
      : (horses ?? []);
  const filteredHorses = search
    ? base.filter((h) =>
        h.name.toLowerCase().includes(q) ||
        h.breed?.name.toLowerCase().includes(q) ||
        h.microchip?.includes(q) ||
        h.internal_number?.toLowerCase().includes(q) ||
        h.owner?.name.toLowerCase().includes(q))
    : base;

  const subtitulo = esCampo
    ? user?.role === 'peon' ? hoyLargo() : `${total} asignado${total === 1 ? '' : 's'}`
    : [`${total} caballo${total === 1 ? '' : 's'}`, plan?.label ? `Plan ${plan.label}` : null].filter(Boolean).join(' · ');

  return (
    <div>

      {/* Confirmación eliminar caballo */}
      {confirmDelete && (
        <ConfirmDialog
          title={`¿Eliminar a ${confirmDelete.name}?`}
          message="Esta acción no se puede deshacer. Se eliminarán todos los eventos asociados."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={async () => {
            await deleteHorse.mutateAsync(confirmDelete.id);
            setConfirmDelete(null);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {/* Confirmación eliminar foto */}
      {confirmRemoveImage && editingHorse && (
        <ConfirmDialog
          title="¿Eliminar la foto?"
          message="Se quitará la imagen del caballo."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={() => {
            removeImage.mutate(editingHorse.id);
            setConfirmRemoveImage(false);
          }}
          onCancel={() => setConfirmRemoveImage(false)}
        />
      )}

      {/* Edición */}
      {editingHorse && (
        <EditModal
          horse={editingHorse}
          establishments={establishments}
          puedeMudar={user?.role === 'admin' || editingHorse.owner_id === user?.id}
          breeds={breeds}
          activities={activities}
          onClose={() => setEditingHorse(null)}
          onSave={handleSaveEdit}
          onImageUpload={(file) => uploadImage.mutate({ id: editingHorse.id, file })}
          onRemoveImage={() => setConfirmRemoveImage(true)}
          isPending={updateHorse.isPending}
          isError={updateHorse.isError}
        />
      )}

      {/* Alta */}
      <Sheet
        open={showForm}
        onClose={closeCreateForm}
        title="Agregar caballo"
        formId="form-alta-caballo"
        confirmLabel="Crear caballo"
        confirmLoading={createHorse.isPending || uploadImage.isPending}
        size="lg"
      >
        <form id="form-alta-caballo" onSubmit={handleCreate} className="space-y-6">
          <FormGroup footer="Solo el nombre es obligatorio.">
            <FormRow label="Nombre" htmlFor="alta-nombre">
              <input id="alta-nombre" type="text" required value={name} onChange={(e) => setName(e.target.value)} className="field-input" placeholder="Ej. Centella" />
            </FormRow>
            <FormRow label="Sexo" htmlFor="alta-sexo">
              <select id="alta-sexo" value={sex} onChange={(e) => setSex(e.target.value)} className="field-input">
                <option value="">Sin especificar</option>
                <option value="macho">Macho</option>
                <option value="hembra">Hembra</option>
                <option value="castrado">Castrado</option>
              </select>
            </FormRow>
            <CampoPelaje id="alta-pelaje" value={color} onChange={setColor} />
            <FormRow label="Nacimiento" htmlFor="alta-nac">
              <input id="alta-nac" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="field-input" />
            </FormRow>
          </FormGroup>

          <FormGroup header="Más datos">
            <FormRow label="Microchip" htmlFor="alta-chip">
              <input id="alta-chip" type="text" value={microchip} onChange={(e) => setMicrochip(limpiarMicrochip(e.target.value))} inputMode="numeric" placeholder="15 dígitos" aria-invalid={!!errorMicrochip(microchip)} className="field-input font-mono" />
            </FormRow>
            <FormRow label="RENSPA" htmlFor="alta-renspa">
              <input id="alta-renspa" type="text" value={renspa} onChange={(e) => setRenspa(limpiarRenspa(e.target.value))} inputMode="numeric" placeholder="NN.NNN.N.NNNNN/NN" aria-invalid={!!errorRenspa(renspa)} className="field-input font-mono" />
            </FormRow>
            {breeds && breeds.length > 0 && (
              <FormRow label="Raza" htmlFor="alta-raza">
                <select id="alta-raza" value={breedId} onChange={(e) => setBreedId(e.target.value)} className="field-input">
                  <option value="">Sin raza</option>
                  {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </FormRow>
            )}
            {activities && activities.length > 0 && (
              <FormRow label="Actividad" htmlFor="alta-act">
                <select id="alta-act" value={activityId} onChange={(e) => setActivityId(e.target.value)} className="field-input">
                  <option value="">Sin actividad</option>
                  {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </FormRow>
            )}
            {user?.role === 'admin' && propietarios && propietarios.length > 0 && (
              <FormRow label="Propietario" htmlFor="alta-prop">
                <select id="alta-prop" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="field-input" required>
                  <option value="">Elegir</option>
                  {propietarios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </FormRow>
            )}
            {establishments && establishments.length > 0 && (
              <FormRow label="Establecimiento" htmlFor="alta-est">
                <select id="alta-est" value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className="field-input">
                  <option value="">Sin establecimiento</option>
                  {establishments.map((est) => <option key={est.id} value={est.id}>{est.name}</option>)}
                </select>
              </FormRow>
            )}
          </FormGroup>

          <FormGroup header="Número y ubicación" footer="Opcional. El número no se repite dentro de la caballeriza y sirve para buscarlo.">
            <FormRow label="Número" htmlFor="alta-numero">
              <input id="alta-numero" type="text" maxLength={20} value={internalNumber} onChange={(e) => setInternalNumber(e.target.value)} placeholder="Ej. 214" className="field-input" />
            </FormRow>
            <FormRow label="Campo" htmlFor="alta-campo">
              <input id="alta-campo" type="text" maxLength={60} value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="Opcional" className="field-input" />
            </FormRow>
            <FormRow label="Lote" htmlFor="alta-lote">
              <input id="alta-lote" type="text" maxLength={60} value={lotName} onChange={(e) => setLotName(e.target.value)} placeholder="Opcional" className="field-input" />
            </FormRow>
          </FormGroup>

          <div className="rounded-[26px] bg-surface p-4">
            <ImagePicker files={imageFiles} onChange={setImageFiles} single label="Foto del caballo" />
          </div>

          {createError && (
            <p role="alert" className="rounded-[14px] bg-red-50 px-4 py-3 text-[15px] text-sys-red-text">{createError}</p>
          )}

          <button type="submit" disabled={createHorse.isPending || uploadImage.isPending}
            className="h-[52px] w-full rounded-full bg-tint text-[17px] font-semibold text-white transition active:scale-[0.99] disabled:opacity-50 sm:hidden">
            {createHorse.isPending || uploadImage.isPending ? 'Creando…' : 'Crear caballo'}
          </button>
        </form>
      </Sheet>

      <PageHeader
        title="Caballos"
        subtitle={subtitulo}
        action={puedeCrear && total > 0 ? (
          <Button size="sm" className="hidden md:inline-flex" iconLeft={<Plus className="h-4 w-4" />} onClick={abrirAlta}>
            Agregar caballo
          </Button>
        ) : undefined}
      />

      {/* Peón: el avance de la rutina de todos sus caballos, arriba de todo */}
      {user?.role === 'peon' && total > 0 && <ResumenRutinaPeon horses={horses ?? []} />}

      {/* Buscar + filtros */}
      {total > 0 && user?.role !== 'peon' && (
        <div className="mb-4 space-y-3">
          <div className="relative md:max-w-md">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-label-3" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre o número"
              aria-label="Buscar caballos"
              className="h-10 w-full rounded-[12px] bg-fill pl-10 pr-9 text-[17px] text-label placeholder:text-label-3 outline-none focus:ring-2 focus:ring-tint/25"
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda" className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-label-3 text-surface">
                <X className="h-3 w-3" strokeWidth={3} />
              </button>
            )}
          </div>
          {(nAtencion > 0 || nSinCargar > 0) && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Filtrar">
              <Chip activo={!filtro} onClick={() => cambiarFiltro(null)}>Todos <span className="opacity-70">{total}</span></Chip>
              {nAtencion > 0 && (
                <Chip activo={soloAtencion} onClick={() => cambiarFiltro(soloAtencion ? null : 'atencion')} punto="var(--sys-red)">
                  Necesitan atención <span className="opacity-60">{nAtencion}</span>
                </Chip>
              )}
              {nSinCargar > 0 && (
                // Gris a propósito: "sin cargar" es información que falta, no una alarma.
                <Chip activo={soloSinCargar} onClick={() => cambiarFiltro(soloSinCargar ? null : 'sin_cargar')} punto="var(--sys-gray)">
                  Sin cargar <span className="opacity-60">{nSinCargar}</span>
                </Chip>
              )}
            </div>
          )}
        </div>
      )}

      {!filteredHorses.length ? (
        <EmptyState
          icon={search || filtro ? SearchIcon : HorseIllustration}
          illustration={!search && !filtro}
          title={
            search ? 'Sin resultados'
            : soloAtencion ? 'Está todo al día'
            : soloSinCargar ? 'Libreta completa'
            : esCampo ? 'Todavía no tenés caballos asignados'
            : 'Todavía no registraste caballos'
          }
          message={
            search ? 'Probá con otro nombre o limpiá la búsqueda.'
            : soloAtencion ? 'Ningún caballo tiene vacunas vencidas ni por vencer.'
            : soloSinCargar ? 'Todos los caballos tienen sus vacunas cargadas.'
            : esCampo ? 'Cuando te asignen un caballo, aparece acá.'
            : 'Cargá tu primer caballo para registrar eventos, salud y entrenamientos.'
          }
          action={
            filtro
              ? { label: 'Ver todos', onClick: () => cambiarFiltro(null) }
              : !search && puedeCrear
                ? { label: 'Agregar caballo', onClick: abrirAlta }
                : undefined
          }
        />
      ) : user?.role === 'peon' ? (
        <>
          <h2 className="mb-2 pl-5 text-[17px] font-semibold text-label">Tus caballos</h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {filteredHorses.map((horse) => <FilaCaballoPeon key={horse.id} horse={horse} />)}
          </ul>
          <p className="mt-2 px-5 text-[13px] text-label-2">Tocá un caballo para tildar su rutina.</p>
        </>
      ) : (
        <ul className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredHorses.map((horse) => {
            const myCo = horse.co_owners?.find((co) => co.user?.id === user?.id);
            const myPct = myCo?.percentage != null
              ? Number(myCo.percentage)
              : (horse.owner?.id === user?.id && (!horse.co_owners || horse.co_owners.length === 0)) ? 100 : null;
            return (
              <li key={horse.id}>
                <TarjetaCaballo
                  horse={horse}
                  href={`/caballos/${horse.id}`}
                  conChevron
                  className="h-[236px] w-full"
                >
                  {/* Datos de gestión discretos arriba a la derecha */}
                  <span className="absolute right-3 top-3 flex gap-1.5">
                    {/* Jinete: el Entrenamiento de hoy todavía no está tildado. */}
                    {horse.entrenamiento_pendiente && <EstadoChip tono="aviso" vidrio>Entrenamiento pendiente</EstadoChip>}
                    {user?.role === 'propietario' && myPct != null && myPct < 100 && (
                      <span className="rounded-full bg-white/85 px-2 py-0.5 text-[12px] font-semibold text-black backdrop-blur-md dark:bg-black/50 dark:text-white">{myPct} %</span>
                    )}
                    {user?.role !== 'propietario' && !esCampo && horse.owner && (
                      <span className="max-w-[140px] truncate rounded-full bg-white/85 px-2.5 py-0.5 text-[12px] font-semibold text-black backdrop-blur-md dark:bg-black/50 dark:text-white">{horse.owner.name}</span>
                    )}
                  </span>
                </TarjetaCaballo>
              </li>
            );
          })}
        </ul>
      )}

      {esCampo && user?.role === 'jinete' && filteredHorses.length > 0 && (
        <p className="mt-3 px-5 text-[13px] text-label-2">Ves los caballos que te asignaron.</p>
      )}

      {/* Tu plan / agregar caballo */}
      {puedeCrear && total > 0 && (
        <GroupedList
          header={plan?.horse_limit ? 'Tu plan' : undefined}
          // En computadora "Agregar caballo" ya está arriba: el grupo solo queda si muestra el plan.
          className={cn('mt-8 md:max-w-md', !plan?.horse_limit && 'md:hidden')}
          footer={plan?.is_limited ? `Llegaste al límite del Plan ${plan.label}. Mejorá el plan para sumar más caballos.` : undefined}
        >
          <ListRow
            onClick={plan?.is_limited ? undefined : abrirAlta}
            disabled={plan?.is_limited}
            chevron={false}
            leading={<IconTile color={plan?.is_limited ? 'var(--sys-gray)' : 'var(--tint)'}><Plus className="h-[18px] w-[18px]" strokeWidth={2.6} /></IconTile>}
            title={<span className={plan?.is_limited ? 'text-label-3' : 'text-tint'}>Agregar caballo</span>}
            value={plan?.horse_limit ? `${plan.horse_count} de ${plan.horse_limit}` : undefined}
          />
          {plan?.horse_limit && (user?.role === 'propietario' || user?.role === 'establecimiento') ? (
            <ListRow
              href="/perfil?tab=plan"
              leading={<IconTile color="var(--tint)"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z" /></svg></IconTile>}
              title="Mejorar plan"
            />
          ) : null}
        </GroupedList>
      )}
    </div>
  );
}

/* ─── Piezas de la lista ─── */

function Chip({ activo, onClick, punto, children }: { activo: boolean; onClick: () => void; punto?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold transition ${
        activo ? 'bg-tint text-white' : 'bg-surface text-label hover:bg-fill'
      }`}
    >
      {punto && !activo && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: punto }} />}
      {children}
    </button>
  );
}

/** Peón: avance de la rutina de hoy sumando todos sus caballos. */
function ResumenRutinaPeon({ horses }: { horses: Horse[] }) {
  return (
    <div className="mb-6 rounded-[26px] bg-surface px-5 py-4">
      <ResumenRutinaTotal horses={horses} />
    </div>
  );
}

function ResumenRutinaTotal({ horses }: { horses: Horse[] }) {
  // Un hook por caballo: se suman los avances. Pocos caballos por peón.
  const parciales = horses.slice(0, 30).map((h) => <AvanceCaballo key={h.id} horseId={h.id} />);
  return <AvanceTotal>{parciales}</AvanceTotal>;
}

/* Suma de avances: cada <AvanceCaballo> reporta su parte a este contexto. */
const AvanceCtx = createContext<((id: string, hechas: number, total: number) => void) | null>(null);

function AvanceTotal({ children }: { children: React.ReactNode }) {
  const [partes, setPartes] = useState<Record<string, { hechas: number; total: number }>>({});
  const reportar = useCallback((id: string, hechas: number, total: number) => {
    setPartes((p) => (p[id]?.hechas === hechas && p[id]?.total === total ? p : { ...p, [id]: { hechas, total } }));
  }, []);
  const hechas = Object.values(partes).reduce((a, p) => a + p.hechas, 0);
  const total = Object.values(partes).reduce((a, p) => a + p.total, 0);
  return (
    <AvanceCtx.Provider value={reportar}>
      {children}
      <div className="flex items-baseline justify-between">
        <p className="text-[17px] font-semibold text-label">Rutina de hoy</p>
        {total > 0 && <p className="text-[17px] font-semibold text-label-2">{total - hechas ? `Faltan ${total - hechas}` : 'Completa'}</p>}
      </div>
      <p className="mt-1 text-label">
        <span className="big-number">{hechas}</span>
        <span className="text-[22px] font-semibold text-label-2"> de {total} hechas</span>
      </p>
      <Progress value={hechas} max={total} className="mt-3 !h-2.5" />
    </AvanceCtx.Provider>
  );
}

function AvanceCaballo({ horseId }: { horseId: string }) {
  const reportar = useContext(AvanceCtx);
  const r = useResumenRutina(horseId);
  useEffect(() => {
    if (!r.isLoading) reportar?.(horseId, r.hechas, r.total);
  }, [r.isLoading, r.hechas, r.total, horseId, reportar]);
  return null;
}

/** Fila grande del peón: foto redonda, nombre, avance y lo que sigue. */
function FilaCaballoPeon({ horse }: { horse: Horse }) {
  const r = useResumenRutina(horse.id);
  return (
    <li>
      <Link href={`/caballos/${horse.id}?tab=rutina`} className="flex items-center gap-4 rounded-[26px] bg-surface py-4 pl-4 pr-4 transition active:scale-[0.99]">
        <FotoCaballo url={horse.image_url} name={horse.name} className="h-[84px] w-[84px] rounded-full" iconSize={36} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[24px] font-bold leading-7 tracking-[-0.01em] text-label">{horse.name}</span>
            <span className="shrink-0 text-label"><span className="text-[20px] font-bold">{r.hechas}</span><span className="text-[15px] font-semibold text-label-2"> de {r.total}</span></span>
          </span>
          <Progress value={r.hechas} max={r.total} className="mt-2" />
          <span className="mt-1.5 block truncate text-[15px] text-label-2">
            {r.isLoading ? ' ' : r.siguiente ? `Sigue: ${r.siguiente.label.toLowerCase()}` : 'Rutina completa'}
          </span>
        </span>
        <Chevron className="shrink-0 text-chevron" />
      </Link>
    </li>
  );
}
