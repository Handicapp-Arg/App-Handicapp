'use client';

import { useRoutine, GRUPOS_RUTINA, type TareaDelDia } from '@/hooks/use-routines';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { Progress, EstadoChip } from '@/components/nativo/controls';
import { IconTilde } from '@/components/nativo/icons';
import { fechaCorta, hoyLargo } from '@/components/nativo/caballo';
import { cn } from '@/lib/cn';

/**
 * Rutina de hoy: filas grandes con tildes redondas (se usan con guantes, al sol,
 * con una mano). Cada toque se guarda solo, sin botón Guardar. Toda la lógica
 * de datos vive en `useRoutine` (hooks/use-routines.ts).
 */

function FilaTarea({ tarea, puede, onTildar }: { tarea: TareaDelDia; puede: boolean; onTildar: () => void }) {
  return (
    <li className="group/row">
      <button
        type="button"
        role="checkbox"
        aria-checked={tarea.hecha}
        disabled={!puede}
        onClick={onTildar}
        className="flex min-h-[72px] w-full items-center gap-4 pl-4 text-left transition-colors active:bg-fill disabled:cursor-default"
      >
        <span
          aria-hidden="true"
          className={cn(
            'flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full transition-all duration-200',
            tarea.hecha ? 'bg-tint text-white' : 'border-[2.5px] border-chevron bg-transparent text-transparent',
            puede && !tarea.hecha && 'group-hover/row:border-label-3',
          )}
        >
          <IconTilde size={22} />
        </span>
        <span className="flex min-h-[72px] flex-1 flex-col justify-center border-b border-separator py-2 pr-4 group-last/row:border-b-0">
          <span className="text-[20px] font-medium leading-6 text-label">{tarea.label}</span>
          {tarea.hecha && tarea.autor && (
            <span className="mt-0.5 text-[15px] leading-5 text-label-2">
              {tarea.autor}{tarea.hora ? ` · ${tarea.hora}` : ''}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

export function RutinaDeHoy({ horseId, puedeTildar, tareasPermitidas, motivoSoloLectura, conHistorial = true }: {
  horseId: string;
  puedeTildar: boolean;
  /** Tareas que este usuario puede tildar (el jinete, solo Entrenamiento). Sin lista = todas. */
  tareasPermitidas?: readonly string[];
  /** Por qué no puede tildar (p. ej. el caballo está en un establecimiento). */
  motivoSoloLectura?: string;
  conHistorial?: boolean;
}) {
  const r = useRoutine(horseId);
  const puede = (key: string) => puedeTildar && (!tareasPermitidas || tareasPermitidas.includes(key));
  const algunas = puedeTildar && !!tareasPermitidas && r.tareas.some((t) => !tareasPermitidas.includes(t.key));

  if (r.isLoading) {
    return <div className="h-40 animate-pulse rounded-[26px] bg-surface" aria-busy="true" />;
  }

  const faltan = r.total - r.hechas;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 px-1">
        <div>
          <h2 className="title-2 !text-[28px] !leading-[34px]">Rutina de hoy</h2>
          <p className="text-[15px] text-label-2">{hoyLargo()}</p>
        </div>
        <div aria-live="polite" className="pt-1">
          {r.errorAlGuardar ? (
            <EstadoChip tono="alerta">No se guardó</EstadoChip>
          ) : r.guardando ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-label-2">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-label-3/40 border-t-label-2" /> Guardando
            </span>
          ) : r.guardadoA ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[13px] font-semibold text-sys-green-text">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--sys-green)] text-white"><IconTilde size={10} /></span>
              Guardado
            </span>
          ) : null}
        </div>
      </div>

      {/* Avance */}
      <div className="rounded-[26px] bg-surface px-5 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-label">
            <span className="big-number">{r.hechas}</span>
            <span className="text-[22px] font-semibold text-label-2"> de {r.total} hechas</span>
          </p>
          <p className="text-[17px] font-semibold text-label-2">{faltan ? `Faltan ${faltan}` : 'Completa'}</p>
        </div>
        <Progress value={r.hechas} max={r.total} className="mt-3 !h-2.5" />
      </div>

      {GRUPOS_RUTINA.map((g) => {
        const tareas = r.tareas.filter((t) => t.grupo === g.key);
        return (
          <section key={g.key}>
            <h3 className="mb-2 pl-5 text-[17px] font-semibold text-label">{g.label}</h3>
            <ul className="overflow-hidden rounded-[26px] bg-surface">
              {tareas.map((t) => (
                <FilaTarea key={t.key} tarea={t} puede={puede(t.key)} onTildar={() => r.tildar(t.key)} />
              ))}
            </ul>
          </section>
        );
      })}
      <p className="-mt-3 px-5 text-[13px] leading-[18px] text-label-2">
        {!puedeTildar
          ? (motivoSoloLectura ?? 'Cada tilde muestra quién la hizo y a qué hora.')
          : algunas
            ? `Vos tildás ${r.tareas.filter((t) => puede(t.key)).map((t) => t.label.toLowerCase()).join(', ')}. El resto lo carga el equipo.`
            : 'Tocá para tildar. Cada tilde se guarda sola, con tu nombre y la hora.'}
      </p>

      {conHistorial && r.historial.length > 0 && (
        <GroupedList header="Últimos días">
          {r.historial.map((d) => {
            const dia = new Date(`${d.fecha}T12:00:00`);
            return (
              <ListRow
                key={d.id}
                leading={
                  <span aria-hidden="true" className="flex h-11 w-11 flex-col items-center justify-center rounded-[10px] border border-separator">
                    <span className="text-[9px] font-bold uppercase leading-none text-sys-red-text">
                      {dia.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')}
                    </span>
                    <span className="mt-0.5 text-[18px] font-semibold leading-none text-label">{dia.getDate()}</span>
                  </span>
                }
                title={fechaCorta(d.fecha)}
                subtitle={[d.hechas.length ? `${d.hechas.length} de ${r.total}: ${d.hechas.join(', ').toLowerCase()}` : 'Sin registros', d.autor].filter(Boolean).join(' · ')}
                value={d.hora}
              />
            );
          })}
        </GroupedList>
      )}
    </div>
  );
}

/** Resumen corto para listas (peón / jinete): avance y la próxima tarea. */
export function useResumenRutina(horseId: string) {
  const r = useRoutine(horseId);
  return { hechas: r.hechas, total: r.total, siguiente: r.siguiente, isLoading: r.isLoading };
}
