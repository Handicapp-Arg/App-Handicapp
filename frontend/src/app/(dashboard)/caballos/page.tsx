'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import {
  useHorses,
  useCreateHorse,
  useUpdateHorse,
  useDeleteHorse,
  useUploadHorseImage,
  useRemoveHorseImage,
  useEstablishments,
  useHorseOwnership,
  useUpdateOwnership,
  usePropietarios,
} from '@/hooks/use-horses';
import { useBreeds, useActivities } from '@/hooks/use-catalog-items';
import { useAuth } from '@/lib/auth-context';
import { getErrorMessage } from '@/lib/errors';
import { useSubmitClaim } from '@/hooks/use-horse-records';
import type { HorseRecord } from '@/types';
import { cldTransform } from '@/lib/cloudinary';
import { calcAge } from '@/lib/utils';
import ImagePicker from '@/components/image-picker';
import ConfirmDialog from '@/components/confirm-dialog';
import { Plus, Search as SearchIcon, Filter as FilterIcon, X } from 'lucide-react';
import { HorseIllustration } from '@/components/illustrations';
import { avatarGradient } from '@/lib/avatar-color';
import { SkeletonCard, PageLoader } from '@/components/ui/skeleton';
import { HorseVerifiedBadge } from '@/components/ui/verified-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import type { Horse, HorseOwnership } from '@/types';

const inputClass =
  'w-full rounded-lg border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-4 py-2.5 text-sm text-gray-900 transition focus:border-[var(--color-primary)] focus:bg-[var(--surface-card)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/12';

// Chips de filtro sanitario: misma base, el color lo pone el estado activo.
const chipClass =
  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer';
const chipIdleClass =
  'border-[var(--surface-card-border)] bg-[var(--surface-card)] text-gray-600 hover:bg-gray-50 dark:hover:bg-white/5';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      {children}
    </div>
  );
}


function OwnershipSection({
  horseId,
  ownerId,
  canManage,
}: {
  horseId: string;
  ownerId: string;
  canManage: boolean;
}) {
  const { data: ownership, isLoading } = useHorseOwnership(horseId);
  const { data: propietarios } = usePropietarios();
  const updateOwnership = useUpdateOwnership();
  const [editing, setEditing] = useState(false);
  const [entries, setEntries] = useState<{ user_id: string; percentage: number }[]>([]);
  const [error, setError] = useState('');

  const startEditing = () => {
    if (ownership?.length) {
      setEntries(ownership.map((o) => ({ user_id: o.user_id, percentage: Number(o.percentage) || 0 })));
    } else {
      setEntries([{ user_id: ownerId, percentage: 100 }]);
    }
    setError('');
    setEditing(true);
  };

  const total = entries.reduce((s, e) => s + (e.percentage || 0), 0);

  const addEntry = () => {
    setEntries([...entries, { user_id: '', percentage: 0 }]);
  };

  const removeEntry = (idx: number) => {
    if (entries[idx].user_id === ownerId) return;
    setEntries(entries.filter((_, i) => i !== idx));
  };

  const save = async () => {
    if (total !== 100) {
      setError(`Los porcentajes deben sumar 100% (actual: ${total}%)`);
      return;
    }
    if (entries.some((e) => !e.user_id)) {
      setError('Seleccioná un propietario para cada entrada');
      return;
    }
    setError('');
    await updateOwnership.mutateAsync({ horseId, owners: entries });
    setEditing(false);
  };

  const usedUserIds = new Set(entries.map((e) => e.user_id));
  const availablePropietarios = propietarios?.filter((p) => !usedUserIds.has(p.id)) ?? [];

  if (isLoading) return <div className="text-xs text-gray-400">Cargando tenencia...</div>;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-700">Tenencia</p>
        {canManage && !editing && (
          <button type="button" onClick={startEditing}
            className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer">
            Editar
          </button>
        )}
      </div>

      {!editing ? (
        <div className="space-y-1.5">
          {ownership?.length ? ownership.map((o) => (
            <div key={o.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
              <span className="text-sm text-gray-700">{o.user?.name ?? 'Sin nombre'}</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                {o.percentage != null ? `${Number(o.percentage)}%` : '—'}
              </span>
            </div>
          )) : (
            <p className="text-xs text-gray-400">Propietario único (100%)</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <select
                value={entry.user_id}
                onChange={(e) => {
                  const updated = [...entries];
                  updated[idx].user_id = e.target.value;
                  setEntries(updated);
                }}
                disabled={entry.user_id === ownerId}
                className={`${inputClass} flex-1 ${entry.user_id === ownerId ? 'opacity-60' : ''}`}
              >
                <option value="">Seleccionar...</option>
                {propietarios?.map((p) => (
                  (p.id === entry.user_id || !usedUserIds.has(p.id) || p.id === entry.user_id) && (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  )
                ))}
              </select>
              <div className="relative w-20">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={entry.percentage || ''}
                  onChange={(e) => {
                    const newVal = Math.max(0, Math.min(100, parseInt(e.target.value) || 0));
                    const updated = [...entries];
                    updated[idx].percentage = newVal;

                    if (entries.length > 1) {
                      const ownerIdx = updated.findIndex((en) => en.user_id === ownerId);
                      if (entry.user_id !== ownerId && ownerIdx !== -1) {
                        // Ajustar el porcentaje del propietario principal
                        const otherSum = updated.reduce((s, en, i) => i !== ownerIdx && i !== idx ? s + (en.percentage || 0) : s, 0);
                        updated[ownerIdx].percentage = Math.max(0, 100 - newVal - otherSum);
                      } else {
                        // Si se cambia el principal, distribuir el resto proporcionalmente entre los demás
                        const others = updated.filter((_, i) => i !== idx);
                        const oldOtherSum = others.reduce((s, en) => s + (en.percentage || 0), 0);
                        const remaining = 100 - newVal;
                        if (oldOtherSum > 0) {
                          others.forEach((en) => {
                            en.percentage = Math.round((en.percentage / oldOtherSum) * remaining);
                          });
                          // Ajustar redondeo en el último otro
                          const newOtherSum = others.reduce((s, en) => s + en.percentage, 0);
                          if (newOtherSum !== remaining && others.length > 0) {
                            others[others.length - 1].percentage += remaining - newOtherSum;
                          }
                        } else if (others.length > 0) {
                          others[0].percentage = remaining;
                        }
                      }
                    }

                    setEntries(updated);
                  }}
                  className={`${inputClass} pr-6 text-right`}
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">%</span>
              </div>
              {entry.user_id !== ownerId && (
                <button type="button" onClick={() => removeEntry(idx)}
                  className="p-1 text-red-400 hover:text-red-600 cursor-pointer">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          ))}

          {/* Barra de progreso */}
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${total === 100 ? 'bg-emerald-500' : total > 100 ? 'bg-red-500' : 'bg-amber-500'}`}
                style={{ width: `${Math.min(total, 100)}%` }}
              />
            </div>
            <p className={`text-xs font-medium ${total === 100 ? 'text-emerald-600' : 'text-red-500'}`}>
              Total: {total}%
            </p>
          </div>

          {availablePropietarios.length > 0 && (
            <button type="button" onClick={addEntry}
              className="flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Agregar co-propietario
            </button>
          )}

          {error && <p className="text-xs text-red-500">{error}</p>}

          <div className="flex gap-2">
            <button type="button" onClick={save} disabled={updateOwnership.isPending}
              className="rounded-lg bg-clay-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer">
              {updateOwnership.isPending ? 'Guardando...' : 'Guardar tenencia'}
            </button>
            <button type="button" onClick={() => setEditing(false)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 cursor-pointer">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function EditModal({
  horse,
  establishments,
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
  breeds?: { id: string; name: string }[];
  activities?: { id: string; name: string }[];
  onClose: () => void;
  onSave: (data: {
    name: string;
    birth_date: string | null;
    establishment_id: string | null;
    microchip: string | null;
    breed_id: string | null;
    activity_id: string | null;
  }) => Promise<void>;
  onImageUpload: (file: File) => void;
  onRemoveImage: () => void;
  isPending: boolean;
  isError: boolean;
}) {
  const [name, setName] = useState(horse.name);
  const [birthDate, setBirthDate] = useState(horse.birth_date ?? '');
  const [establishmentId, setEstablishmentId] = useState(horse.establishment_id ?? '');
  const [microchip, setMicrochip] = useState(horse.microchip ?? '');
  const [breedId, setBreedId] = useState(horse.breed_id ?? '');
  const [activityId, setActivityId] = useState(horse.activity_id ?? '');
  const [imageFiles, setImageFiles] = useState<File[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    await onSave({
      name,
      birth_date: birthDate || null,
      establishment_id: establishmentId || null,
      microchip: microchip || null,
      breed_id: breedId || null,
      activity_id: activityId || null,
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

  /* ── Sección: foto compacta + nombre ── */
  const headerSection = (
    <div className="flex items-center gap-4 p-5 pb-0">
      <div className="relative h-16 w-16 shrink-0">
        <div className="h-16 w-16 overflow-hidden rounded-xl bg-gray-100">
          {currentImage ? (
            <img src={currentImage} alt={horse.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-gray-300">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
          )}
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
      </div>
      <div className="min-w-0 flex-1">
        <Field label="Nombre">
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
      </div>
    </div>
  );

  /* ── Acciones de foto ── */
  const photoActions = (
    <div className="flex gap-2 px-5 pt-2">
      <button type="button" onClick={() => fileInputRef.current?.click()}
        className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:border-gray-300 hover:bg-gray-50 cursor-pointer">
        {currentImage ? 'Cambiar foto' : 'Subir foto'}
      </button>
      {currentImage && (
        <button type="button" onClick={onRemoveImage}
          className="rounded-lg border border-red-100 px-3 py-1.5 text-xs font-medium text-red-500 hover:border-red-300 hover:bg-red-50 cursor-pointer">
          Quitar foto
        </button>
      )}
    </div>
  );

  /* ── Campos del formulario agrupados ── */
  const formFields = (
    <div className="p-5 space-y-5">
      {/* Datos básicos */}
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Datos básicos</p>
        <Field label="Fecha de nacimiento">
          <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputClass} />
        </Field>
        {establishments && establishments.length > 0 && (
          <Field label="Establecimiento">
            <select value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className={inputClass}>
              <option value="">Sin establecimiento</option>
              {establishments.map((est) => <option key={est.id} value={est.id}>{est.name}</option>)}
            </select>
          </Field>
        )}
      </div>

      {/* Clasificación */}
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Clasificación</p>
        <div className="grid grid-cols-2 gap-3">
          {breeds && breeds.length > 0 && (
            <Field label="Raza">
              <select value={breedId} onChange={(e) => setBreedId(e.target.value)} className={inputClass}>
                <option value="">Sin raza</option>
                {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
          )}
          {activities && activities.length > 0 && (
            <Field label="Actividad">
              <select value={activityId} onChange={(e) => setActivityId(e.target.value)} className={inputClass}>
                <option value="">Sin actividad</option>
                {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          )}
        </div>
        <Field label="Microchip">
          <input
            type="text"
            value={microchip}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 15);
              setMicrochip(v);
            }}
            inputMode="numeric"
            maxLength={15}
            placeholder="15 dígitos numéricos"
            className={inputClass}
          />
        </Field>
      </div>

      {isError && <p className="text-sm text-red-600">Error al actualizar el caballo</p>}
    </div>
  );

  return createPortal(
    <>
      {/* ── MOBILE: pantalla completa ── */}
      <div className="fixed inset-0 z-[999] flex flex-col bg-[var(--surface-card)] sm:hidden">
        <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-5 py-4">
          <p className="text-base font-semibold text-gray-900">Editar caballo</p>
          <button onClick={onClose} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"><X className="h-5 w-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            {headerSection}
            {photoActions}
            {formFields}
          </div>
          <div className="border-t border-[var(--surface-card-border)] p-5 space-y-3">
            <button type="submit" disabled={isPending}
              className="w-full rounded-xl bg-clay-500 py-3.5 text-sm font-semibold text-white transition hover:bg-clay-600 disabled:opacity-50 cursor-pointer">
              {isPending ? 'Guardando...' : 'Guardar cambios'}
            </button>
            <button type="button" onClick={onClose}
              className="w-full rounded-xl border border-gray-200 py-3.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 cursor-pointer">
              Cancelar
            </button>
          </div>
        </form>
      </div>

      {/* ── DESKTOP: backdrop + modal ── */}
      <div className="fixed inset-0 z-[998] hidden sm:block bg-[var(--overlay)] backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-[999] hidden sm:flex items-center justify-center p-4">
        <div className="relative flex flex-col w-full max-w-lg rounded-2xl bg-[var(--surface-card)] shadow-2xl overflow-hidden" style={{ maxHeight: '88dvh' }}>
          <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-6 py-4">
            <p className="text-base font-semibold text-gray-900">Editar caballo</p>
            <button onClick={onClose} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"><X className="h-5 w-5" /></button>
          </div>
          <form onSubmit={handleSubmit} className="flex flex-col overflow-hidden">
            <div className="overflow-y-auto">
              {headerSection}
              {photoActions}
              {formFields}
            </div>
            <div className="flex gap-2 border-t border-[var(--surface-card-border)] p-4">
              <button type="button" onClick={onClose}
                className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" disabled={isPending}
                className="flex-1 rounded-xl bg-clay-500 py-2.5 text-sm font-semibold text-white transition hover:bg-clay-600 disabled:opacity-50 cursor-pointer">
                {isPending ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>,
    document.body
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

  const { data: propietarios } = usePropietarios();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [microchip, setMicrochip] = useState('');
  const [breedId, setBreedId] = useState('');
  const [activityId, setActivityId] = useState('');
  const [sex, setSex] = useState('');
  const [color, setColor] = useState('');

  const submitClaim = useSubmitClaim();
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
  const [recordMatches, setRecordMatches] = useState<{ matches: HorseRecord[]; microchip: string; birthDate: string } | null>(null);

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

    // Validación cliente: microchip debe ser exactamente 15 dígitos
    if (microchip && !/^\d{15}$/.test(microchip)) {
      setCreateError('El microchip debe tener exactamente 15 dígitos numéricos');
      return;
    }

    try {
      const result = await createHorse.mutateAsync({
        name,
        birth_date: birthDate || undefined,
        owner_id: ownerId || undefined,
        establishment_id: establishmentId || undefined,
        microchip: microchip || undefined,
        breed_id: breedId || undefined,
        activity_id: activityId || undefined,
        sex: sex || undefined,
        color: color || undefined,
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
      setMicrochip(''); setBreedId(''); setActivityId(''); setSex(''); setColor('');
      setShowForm(false);
      if (result.record_matches.length > 0) {
        setRecordMatches({ matches: result.record_matches, microchip, birthDate });
      }
    } catch (err) {
      setCreateError(getErrorMessage(err, 'No se pudo crear el caballo'));
    }
  };

  const closeCreateForm = () => {
    setShowForm(false);
    setCreateError(null);
  };

  const handleSaveEdit = async (data: {
    name: string;
    birth_date: string | null;
    establishment_id: string | null;
    microchip: string | null;
    breed_id: string | null;
    activity_id: string | null;
  }) => {
    if (!editingHorse) return;
    await updateHorse.mutateAsync({ id: editingHorse.id, ...data });
    setEditingHorse(null);
  };

  const handleDelete = (id: string, horseName: string) => {
    setConfirmDelete({ id, name: horseName });
  };

  const hayAtencion = (horses ?? []).some(necesitaAtencion);
  const haySinCargar = (horses ?? []).some(tieneSinCargar);

  if (isLoading) {
    return (
      <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[1,2,3,4,5,6].map((i) => <SkeletonCard key={i} />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-100 bg-red-50 dark:bg-red-500/10 p-4 text-sm text-red-600">
        Error al cargar los caballos. Intentá recargar la página.
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Confirmación eliminar caballo */}
      {confirmDelete && (
        <ConfirmDialog
          title={`¿Eliminar a ${confirmDelete.name}?`}
          message="Esta accion no se puede deshacer. Se eliminaran todos los eventos asociados."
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
          message="Se quitara la imagen del caballo."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={() => {
            removeImage.mutate(editingHorse.id);
            setConfirmRemoveImage(false);
          }}
          onCancel={() => setConfirmRemoveImage(false)}
        />
      )}

      {/* Modal coincidencias en padrón */}
      {recordMatches && createPortal(
        <>
          <div className="fixed inset-0 z-[998] bg-[var(--overlay)] backdrop-blur-sm" onClick={() => setRecordMatches(null)} />
          <div className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md bg-[var(--surface-card)] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
              <div className="flex items-start justify-between border-b border-[var(--surface-card-border)] px-5 py-4">
                <div>
                  <p className="text-base font-semibold text-gray-900">Posibles coincidencias</p>
                  <p className="text-xs text-gray-400 mt-0.5">Encontramos este caballo en el padrón oficial</p>
                </div>
                <button onClick={() => setRecordMatches(null)} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
              <div className="px-5 py-4 space-y-3 max-h-72 overflow-y-auto">
                {recordMatches.matches.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-gray-900 truncate">{r.name}</p>
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {r.birth_year && <span className="text-[10px] bg-gray-200 rounded px-1.5 py-0.5 text-gray-600">{r.birth_year}</span>}
                        {r.sex && <span className="text-[10px] bg-gray-200 rounded px-1.5 py-0.5 text-gray-600">{r.sex}</span>}
                        {r.breed && <span className="text-[10px] bg-gray-200 rounded px-1.5 py-0.5 text-gray-600">{r.breed}</span>}
                        {r.color && <span className="text-[10px] bg-gray-200 rounded px-1.5 py-0.5 text-gray-600">{r.color}</span>}
                      </div>
                      <p className="text-[10px] text-gray-400 mt-1">{r.registration_source ?? 'Padrón'}{r.ownership_status === 'pending_claim' ? ' · Reclamo pendiente' : ''}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await submitClaim.mutateAsync({
                          horse_record_id: r.id,
                          microchip: recordMatches.microchip || undefined,
                          claimed_birth_date: recordMatches.birthDate || undefined,
                        });
                        setRecordMatches(null);
                      }}
                      disabled={submitClaim.isPending}
                      className="shrink-0 rounded-lg bg-clay-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-clay-600 disabled:opacity-50 cursor-pointer"
                    >
                      {submitClaim.isPending ? '...' : 'Reclamar'}
                    </button>
                  </div>
                ))}
                {submitClaim.isError && <p className="text-xs text-red-500">No se pudo enviar el reclamo.</p>}
                {submitClaim.isSuccess && <p className="text-xs text-emerald-600">Reclamo enviado. Te notificamos cuando esté aprobado.</p>}
              </div>
              <div className="border-t border-[var(--surface-card-border)] px-5 py-4">
                <button onClick={() => setRecordMatches(null)} className="w-full rounded-xl border border-gray-200 py-2.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 cursor-pointer">
                  Omitir por ahora
                </button>
              </div>
            </div>
          </div>
        </>,
        document.body
      )}

      {/* Modal edición */}
      {editingHorse && (
        <EditModal
          horse={editingHorse}
          establishments={establishments}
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


      {/* FAB mobile: arriba del bottom-nav */}
      {can('horses', 'create') && (
        <button
          onClick={() => { setCreateError(null); setShowForm(!showForm); }}
          className="md:hidden fixed right-4 z-40 flex items-center gap-2 rounded-full py-2 pl-2 pr-4 text-xs font-semibold text-white shadow-xl cursor-pointer"
          style={{
            backgroundColor: 'var(--color-primary)',
            bottom: 'calc(env(safe-area-inset-bottom) + 4.5rem)',
          }}
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
          </span>
          Nuevo caballo
        </button>
      )}

      {/* Modal crear */}
      {showForm && createPortal(
        <>
          {/* Mobile */}
          <div className="fixed inset-0 z-[999] flex flex-col bg-[var(--surface-card)] sm:hidden">
            <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-5 py-4">
              <p className="text-base font-semibold text-gray-900">Nuevo caballo</p>
              <button onClick={closeCreateForm} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <Field label="Nombre">
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Nombre del caballo" />
                </Field>
                <Field label="Fecha de nacimiento (opcional)">
                  <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputClass} />
                </Field>
                {user?.role === 'admin' && propietarios && propietarios.length > 0 && (
                  <Field label="Propietario">
                    <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputClass} required>
                      <option value="">Seleccionar propietario</option>
                      {propietarios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </Field>
                )}
                {establishments && establishments.length > 0 && (
                  <Field label="Establecimiento (opcional)">
                    <select value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className={inputClass}>
                      <option value="">Sin establecimiento</option>
                      {establishments.map((est) => <option key={est.id} value={est.id}>{est.name}</option>)}
                    </select>
                  </Field>
                )}
                <Field label="Microchip (opcional)">
                  <input type="text" value={microchip} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 15); setMicrochip(v); }} inputMode="numeric" maxLength={15} placeholder="15 dígitos numéricos" className={inputClass} />
                </Field>
                {breeds && breeds.length > 0 && (
                  <Field label="Raza (opcional)">
                    <select value={breedId} onChange={(e) => setBreedId(e.target.value)} className={inputClass}>
                      <option value="">Sin raza</option>
                      {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  </Field>
                )}
                {activities && activities.length > 0 && (
                  <Field label="Actividad (opcional)">
                    <select value={activityId} onChange={(e) => setActivityId(e.target.value)} className={inputClass}>
                      <option value="">Sin actividad</option>
                      {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                    </select>
                  </Field>
                )}
                <ImagePicker files={imageFiles} onChange={setImageFiles} single label="Foto del caballo" />
                {createError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-sm text-red-700">
                    <svg className="mt-0.5 h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                    </svg>
                    <span className="leading-snug">{createError}</span>
                  </div>
                )}
              </div>
              <div className="border-t border-[var(--surface-card-border)] p-5 space-y-3">
                <button type="submit" disabled={createHorse.isPending || uploadImage.isPending}
                  className="w-full rounded-xl bg-clay-500 py-3.5 text-sm font-semibold text-white hover:bg-clay-600 disabled:opacity-50 cursor-pointer">
                  {createHorse.isPending || uploadImage.isPending ? 'Creando...' : 'Crear caballo'}
                </button>
                <button type="button" onClick={closeCreateForm}
                  className="w-full rounded-xl border border-gray-200 py-3.5 text-sm font-medium text-gray-600 cursor-pointer">
                  Cancelar
                </button>
              </div>
            </form>
          </div>

          {/* Desktop */}
          <div className="fixed inset-0 z-[998] hidden sm:block bg-[var(--overlay)] backdrop-blur-sm" onClick={closeCreateForm} />
          <div className="fixed inset-0 z-[999] hidden sm:flex items-center justify-center p-4">
            <div className="relative flex flex-col w-full max-w-2xl rounded-2xl bg-[var(--surface-card)] shadow-2xl overflow-hidden" style={{ maxHeight: '90dvh' }}>
              {/* Header */}
              <div className="flex items-start justify-between border-b border-[var(--surface-card-border)] px-6 py-4">
                <div>
                  <p className="text-base font-semibold text-gray-900">Nuevo caballo</p>
                  <p className="mt-0.5 text-sm text-gray-400">Cargá los datos de tu caballo. Solo el nombre es obligatorio.</p>
                </div>
                <button onClick={closeCreateForm} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
              <form onSubmit={handleCreate} className="flex flex-col overflow-hidden">
                <div className="overflow-y-auto p-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Field label="Nombre">
                        <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Nombre del caballo" />
                      </Field>
                    </div>
                    <Field label="Sexo">
                      <select value={sex} onChange={(e) => setSex(e.target.value)} className={inputClass}>
                        <option value="">Sin especificar</option>
                        <option value="macho">Macho</option>
                        <option value="hembra">Hembra</option>
                        <option value="castrado">Castrado</option>
                      </select>
                    </Field>
                    <Field label="Color / pelaje">
                      <input type="text" value={color} onChange={(e) => setColor(e.target.value)} placeholder="Ej: Zaino, Alazán, Tordillo" className={inputClass} />
                    </Field>
                    <Field label="Fecha de nacimiento">
                      <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={inputClass} />
                    </Field>
                    <Field label="Microchip">
                      <input type="text" value={microchip} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 15); setMicrochip(v); }} inputMode="numeric" maxLength={15} placeholder="15 dígitos numéricos" className={inputClass} />
                    </Field>
                    {breeds && breeds.length > 0 && (
                      <Field label="Raza">
                        <select value={breedId} onChange={(e) => setBreedId(e.target.value)} className={inputClass}>
                          <option value="">Sin raza</option>
                          {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      </Field>
                    )}
                    {activities && activities.length > 0 && (
                      <Field label="Actividad">
                        <select value={activityId} onChange={(e) => setActivityId(e.target.value)} className={inputClass}>
                          <option value="">Sin actividad</option>
                          {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                      </Field>
                    )}
                    {user?.role === 'admin' && propietarios && propietarios.length > 0 && (
                      <div className="sm:col-span-2">
                        <Field label="Propietario">
                          <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputClass} required>
                            <option value="">Seleccionar propietario</option>
                            {propietarios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                        </Field>
                      </div>
                    )}
                    {establishments && establishments.length > 0 && (
                      <div className="sm:col-span-2">
                        <Field label="Establecimiento">
                          <select value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className={inputClass}>
                            <option value="">Sin establecimiento</option>
                            {establishments.map((est) => <option key={est.id} value={est.id}>{est.name}</option>)}
                          </select>
                        </Field>
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <ImagePicker files={imageFiles} onChange={setImageFiles} single label="Foto del caballo" />
                  </div>

                  {createError && (
                    <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-sm text-red-700">
                      <svg className="mt-0.5 h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                      </svg>
                      <span className="leading-snug">{createError}</span>
                    </div>
                  )}
                </div>
                <div className="flex justify-end gap-2 border-t border-[var(--surface-card-border)] px-6 py-4">
                  <button type="button" onClick={closeCreateForm}
                    className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 cursor-pointer">
                    Cancelar
                  </button>
                  <button type="submit" disabled={createHorse.isPending || uploadImage.isPending}
                    className="rounded-xl bg-clay-500 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-clay-600 disabled:opacity-50 cursor-pointer">
                    {createHorse.isPending || uploadImage.isPending ? 'Creando...' : 'Crear caballo'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </>,
        document.body
      )}

      {/* Búsqueda + acción */}
      {horses && horses.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar"
              className="w-full rounded-xl bg-[var(--surface-card)] py-2.5 pl-9 pr-4 text-sm text-gray-700 shadow-[var(--shadow-card)] focus:outline-none focus:ring-2 focus:ring-clay-500/15"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer">
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          {hayAtencion && (
            <button
              type="button"
              onClick={() => cambiarFiltro(soloAtencion ? null : 'atencion')}
              aria-pressed={soloAtencion}
              className={`${chipClass} ${
                soloAtencion
                  ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20'
                  : chipIdleClass
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden />
              Necesitan atención
              {soloAtencion ? <X className="h-3.5 w-3.5" /> : <FilterIcon className="h-3.5 w-3.5 text-gray-400" />}
            </button>
          )}
          {haySinCargar && (
            <button
              type="button"
              onClick={() => cambiarFiltro(soloSinCargar ? null : 'sin_cargar')}
              aria-pressed={soloSinCargar}
              className={`${chipClass} ${
                soloSinCargar
                  ? 'border-gray-300 bg-gray-100 text-gray-800 hover:bg-gray-200 dark:border-white/15 dark:bg-white/10 dark:text-gray-200 dark:hover:bg-white/15'
                  : chipIdleClass
              }`}
            >
              {/* Gris a propósito: "sin cargar" es información que falta, no una alarma. */}
              <span className="h-2 w-2 rounded-full bg-gray-400 dark:bg-gray-500" aria-hidden />
              Sin cargar
              {soloSinCargar ? <X className="h-3.5 w-3.5" /> : <FilterIcon className="h-3.5 w-3.5 text-gray-400" />}
            </button>
          )}
          {can('horses', 'create') && (
            <Button
              className="hidden md:inline-flex shrink-0"
              iconLeft={<Plus className="h-4 w-4" />}
              onClick={() => { setCreateError(null); setShowForm(!showForm); }}
            >
              Nuevo caballo
            </Button>
          )}
        </div>
      )}

      {/* Lista vacía */}
      {(() => {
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
              h.owner?.name.toLowerCase().includes(q)
            )
          : base;

        return !filteredHorses.length ? (
        <EmptyState
          icon={search || filtro ? SearchIcon : HorseIllustration}
          illustration={!search && !filtro}
          title={
            search ? 'No encontramos caballos con esa búsqueda'
            : soloAtencion ? 'Está todo al día'
            : soloSinCargar ? 'Libreta completa'
            : 'Todavía no registraste caballos'
          }
          message={
            search
              ? `Probá con otro nombre o limpiá la búsqueda para ver todos.`
              : soloAtencion
              ? 'Ningún caballo tiene vacunas vencidas ni por vencer.'
              : soloSinCargar
              ? 'Todos los caballos tienen sus vacunas cargadas.'
              : 'Cargá tu primer caballo para empezar a registrar eventos, salud y entrenamientos.'
          }
          action={
            filtro
              ? { label: 'Ver todos', onClick: () => cambiarFiltro(null) }
              : !search && can('horses', 'create')
              ? { label: 'Registrar caballo', onClick: () => setShowForm(true) }
              : undefined
          }
        />
        ) : user?.role === 'propietario' ? (
        <div className="stagger-children grid gap-4 sm:gap-5 lg:gap-6 grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {filteredHorses.map((horse) => (
            <div key={horse.id}
              onClick={() => router.push(`/caballos/${horse.id}`)}
              className="group cursor-pointer overflow-hidden rounded-2xl bg-[var(--surface-card)] shadow-[var(--shadow-card)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lg)]">

              {/* Media: foto o placeholder cálido con inicial */}
              <div className="relative aspect-[4/3] overflow-hidden">
                {horse.image_url ? (
                  <img
                    src={cldTransform(horse.image_url, { width: 600, ar: '4:3' })}
                    alt={horse.name}
                    className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center" style={{ backgroundImage: avatarGradient(horse.name) }}>
                    <span className="text-5xl font-bold text-white/80">{horse.name.charAt(0).toUpperCase()}</span>
                  </div>
                )}

                {/* Verificado */}
                {horse.horse_record_id && (
                  <HorseVerifiedBadge
                    variant="solid"
                    size="sm"
                    label="Verificado"
                    className="absolute top-2.5 left-2.5"
                  />
                )}
                {/* Actividad */}
                {horse.activity && (
                  <span className="absolute top-2.5 right-2.5 rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-clay-700 shadow-sm backdrop-blur">
                    {horse.activity.name}
                  </span>
                )}
              </div>

              {/* Cuerpo */}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate text-[15px] font-bold leading-tight text-gray-900">{horse.name}</h2>
                  {(() => {
                    const myCo = horse.co_owners?.find((co) => co.user?.id === user?.id);
                    const myPct = myCo?.percentage != null
                      ? Number(myCo.percentage)
                      : (horse.owner?.id === user?.id && (!horse.co_owners || horse.co_owners.length === 0)) ? 100 : null;
                    if (myPct == null) return null;
                    return (
                      <span className="shrink-0 rounded-full bg-clay-50 dark:bg-clay-500/15 px-2 py-0.5 text-[10px] font-semibold text-clay-700 dark:text-clay-300 ring-1 ring-clay-200 dark:ring-clay-500/25">
                        {myPct}%
                      </span>
                    );
                  })()}
                </div>
                <p className="mt-1 truncate text-[13px] text-gray-500 capitalize">
                  {[
                    horse.sex,
                    horse.birth_date ? calcAge(horse.birth_date) : null,
                    horse.color,
                  ].filter(Boolean).join(' · ') || 'Sin datos cargados'}
                </p>
              </div>
            </div>
          ))}
        </div>
        ) : (
        <div className="stagger-children grid gap-4 sm:gap-5 lg:gap-6 grid-cols-[repeat(auto-fill,minmax(260px,1fr))]">
          {filteredHorses.map((horse) => (
            <div
              key={horse.id}
              onClick={() => router.push(`/caballos/${horse.id}`)}
              className="group relative aspect-[4/5] cursor-pointer overflow-hidden rounded-2xl bg-zinc-900 shadow-md ring-1 ring-black/5 transition duration-300 hover:-translate-y-1 hover:shadow-2xl hover:ring-[#c4922a]/25"
            >
              {/* Imagen */}
              {horse.image_url ? (
                <img
                  src={cldTransform(horse.image_url, { width: 500, ar: '4:5' })}
                  alt={horse.name}
                  className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ backgroundImage: avatarGradient(horse.name) }}>
                  <span className="text-5xl font-bold text-white/10 select-none">{horse.name[0]?.toUpperCase()}</span>
                </div>
              )}

              {/* Gradiente overlay */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/5" />

              {/* Badges superiores */}
              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3.5">
                <div className="flex flex-wrap items-start gap-1.5">
                  {horse.horse_record_id && (
                    <HorseVerifiedBadge variant="solid" size="sm" label="Verificado" />
                  )}
                  {horse.breed && (
                    <span className="rounded-full bg-white/12 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm ring-1 ring-white/20 backdrop-blur-md">
                      {horse.breed.name}
                    </span>
                  )}
                </div>
                {horse.activity && (
                  <span className="rounded-full bg-[#c4922a]/25 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-100 shadow-sm ring-1 ring-[#c4922a]/35 backdrop-blur-md">
                    {horse.activity.name}
                  </span>
                )}
              </div>

              {/* Info inferior */}
              <div className="absolute inset-x-0 bottom-0 p-4">
                <h2 className="truncate text-[17px] font-bold leading-tight text-white tracking-[-0.02em]">
                  {horse.name}
                </h2>
                <div className="mt-2 flex flex-col gap-0.5">
                  {horse.owner && (
                    <p className="text-[11px] text-white/55 font-medium truncate">
                      {horse.owner.name}
                    </p>
                  )}
                  {horse.establishment && (
                    <p className="text-[11px] text-white/40 truncate">
                      {horse.establishment.name}
                    </p>
                  )}
                  {horse.birth_date && !horse.owner && (
                    <p className="text-[11px] text-white/45">{calcAge(horse.birth_date)}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        );
      })()}
    </div>
  );
}
