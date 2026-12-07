'use client';

import { useDeferredValue, useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useConfirm } from '@/lib/confirm-context';
import ConfirmDialog from '@/components/confirm-dialog';
import {
  useNotificationSettings,
  useUpdateNotificationSettings,
  useEventTypes,
  type EventTypeMeta,
} from '@/hooks/use-notification-settings';
import {
  useBreeds,
  useActivities,
  useCreateCatalogItem,
  useDeleteCatalogItem,
} from '@/hooks/use-catalog-items';
import { useSuperAdminUsers, useSetUserRole, type UsuarioAdmin } from '@/hooks/use-superadmin';
import { ROLE_LABELS, type OrgRole } from '@/hooks/use-organizations';
import { PageHeader } from '@/components/ui/page-header';
import { Avatar } from '@/components/ui/avatar';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { Segmented, Switch } from '@/components/nativo/controls';
import { Sheet } from '@/components/nativo/sheet';
import { cn } from '@/lib/cn';
import {
  AREAS_PERMISOS,
  MATRIZ_PERMISOS,
  NOMBRE_NIVEL,
  NOMBRE_ROL,
  PERFILES_PERMISOS,
  ROLES_PLATAFORMA,
  esRolPlataforma,
  type NivelPermiso,
  type PerfilPermisos,
  type RolPlataforma,
} from '../../../../../packages/shared/src/permisos';

const nombreRol = (role: string) => (esRolPlataforma(role) ? NOMBRE_ROL[role] : role);

/* ─────────────── Matriz ─────────────── */

/**
 * Marca del nivel: punto + palabra. Color solo como apoyo (el texto ya lo
 * dice), en los colores del sistema y nunca en el del CTA.
 */
const COLOR_NIVEL: Record<NivelPermiso, string> = {
  total: 'var(--sys-indigo)',
  gestiona: 'var(--sys-green)',
  carga: 'var(--sys-blue)',
  lectura: 'var(--sys-gray)',
  no: 'transparent',
};

function NivelMarca({ nivel, compacto }: { nivel: NivelPermiso; compacto?: boolean }) {
  if (nivel === 'no') {
    return <span className="text-[15px] text-label-3" aria-label="Sin acceso">—</span>;
  }
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-label', compacto ? 'text-[13px]' : 'text-[15px]')}>
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: COLOR_NIVEL[nivel] }} />
      {NOMBRE_NIVEL[nivel]}
    </span>
  );
}

const LEYENDA: { nivel: NivelPermiso; texto: string }[] = [
  { nivel: 'total', texto: 'todo, en toda la plataforma' },
  { nivel: 'gestiona', texto: 'crea, edita y borra en su alcance' },
  { nivel: 'carga', texto: 'suma y edita lo suyo' },
  { nivel: 'lectura', texto: 'solo consulta' },
];

/** Tabla perfiles × áreas (computadora). Tocar una columna abre el detalle del perfil. */
function TablaMatriz({ perfil, onPerfil }: { perfil: PerfilPermisos; onPerfil: (p: PerfilPermisos) => void }) {
  return (
    <div className="overflow-x-auto rounded-[26px] bg-surface">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <caption className="sr-only">Qué puede hacer cada rol en cada área</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-[1] bg-surface py-3 pl-5 pr-3 text-[13px] font-semibold text-label-2">Área</th>
            {PERFILES_PERMISOS.map((p) => (
              <th key={p.perfil} scope="col" className="px-1 py-2">
                <button
                  type="button"
                  onClick={() => onPerfil(p.perfil)}
                  aria-pressed={perfil === p.perfil}
                  className={cn(
                    'w-full rounded-full px-2.5 py-1.5 text-left text-[13px] font-semibold transition-colors',
                    perfil === p.perfil ? 'bg-fill text-label' : 'text-label-2 hover:bg-[rgba(118,118,128,0.08)]',
                  )}
                >
                  {p.nombre}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {AREAS_PERMISOS.map(({ area, nombre }) => (
            <tr key={area} className="border-t border-separator">
              <th scope="row" className="sticky left-0 z-[1] bg-surface py-3 pl-5 pr-3 text-[15px] font-normal text-label">{nombre}</th>
              {PERFILES_PERMISOS.map((p) => {
                const c = MATRIZ_PERMISOS[p.perfil][area];
                return (
                  <td key={p.perfil} title={c.detalle}
                    className={cn('px-3.5 py-3 align-middle', perfil === p.perfil && 'bg-[rgba(118,118,128,0.06)]')}>
                    <NivelMarca nivel={c.nivel} compacto />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DetallePerfil({ perfil }: { perfil: PerfilPermisos }) {
  const p = PERFILES_PERMISOS.find((x) => x.perfil === perfil)!;
  return (
    <GroupedList header={p.nombre} headerAction={<span className="text-[13px] text-label-2">{p.descripcion}</span>}>
      {AREAS_PERMISOS.map(({ area, nombre }) => {
        const c = MATRIZ_PERMISOS[perfil][area];
        return (
          <li key={area} className="group/row">
            <div className="flex min-h-[52px] items-center gap-3 pl-4">
              <div className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] leading-[22px] text-label">{nombre}</p>
                  <p className="mt-0.5 text-[15px] leading-5 text-label-2">{c.detalle}</p>
                </div>
                <span className="shrink-0"><NivelMarca nivel={c.nivel} /></span>
              </div>
            </div>
          </li>
        );
      })}
    </GroupedList>
  );
}

function VistaMatriz() {
  const [perfil, setPerfil] = useState<PerfilPermisos>('propietario');
  return (
    <div className="space-y-6">
      {/* Celular y tablet: elegir el perfil y leer su detalle. */}
      <div className="-mx-4 overflow-x-auto px-4 lg:hidden" role="tablist" aria-label="Rol">
        <div className="flex w-max gap-2">
          {PERFILES_PERMISOS.map((p) => (
            <button key={p.perfil} type="button" role="tab" aria-selected={perfil === p.perfil}
              onClick={() => setPerfil(p.perfil)}
              className={cn(
                'h-9 rounded-full px-4 text-[15px] font-semibold transition-colors',
                perfil === p.perfil ? 'bg-label text-surface' : 'bg-fill text-label',
              )}>
              {p.nombre}
            </button>
          ))}
        </div>
      </div>

      <div className="hidden lg:block">
        <TablaMatriz perfil={perfil} onPerfil={setPerfil} />
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 px-5 text-[13px] text-label-2">
        {LEYENDA.map((l) => (
          <span key={l.nivel} className="inline-flex items-center gap-1.5">
            <NivelMarca nivel={l.nivel} compacto /> <span>{l.texto}</span>
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5"><span className="text-label-3">—</span> sin acceso</span>
      </div>

      <DetallePerfil perfil={perfil} />

      <p className="px-5 text-[13px] leading-[18px] text-label-2">
        Las reglas están en el código y se aplican igual en la web, el celular y la API: esta pantalla las muestra, no las edita.
        Haras es un establecimiento con caballeriza de cría. Dentro de una caballeriza manda además el rol que la persona tiene en ella.
      </p>
    </div>
  );
}

/* ─────────────── Usuarios ─────────────── */

const ROLES_FILTRO: { value: '' | RolPlataforma; label: string }[] = [
  { value: '', label: 'Todos' },
  ...ROLES_PLATAFORMA.map((r) => ({ value: r, label: NOMBRE_ROL[r] })),
];

const rolEnOrg = (r: string) => ROLE_LABELS[r as OrgRole] ?? r;

function resumenOrgs(u: UsuarioAdmin): string {
  if (u.organizaciones.length === 0) return 'Sin caballeriza';
  const [primera, ...resto] = u.organizaciones;
  return `${primera.name}${resto.length ? ` y ${resto.length} más` : ''}`;
}

function CambiarRolSheet({ usuario, onClose }: { usuario: UsuarioAdmin; onClose: () => void }) {
  const confirm = useConfirm();
  const setRole = useSetUserRole();
  const [rol, setRol] = useState<string>(usuario.role);
  const [error, setError] = useState('');

  const guardar = async () => {
    if (rol === usuario.role) return onClose();
    const ok = await confirm({
      title: `¿Pasar a ${usuario.name} a ${nombreRol(rol)}?`,
      message: `Hoy es ${nombreRol(usuario.role)}. Se cierran sus sesiones y queda registrado en la auditoría.`,
      confirmLabel: 'Cambiar rol',
      danger: rol === 'admin' || usuario.role === 'admin',
    });
    if (!ok) return;
    setError('');
    try {
      await setRole.mutateAsync({ userId: usuario.id, role: rol });
      onClose();
    } catch {
      setError('No se pudo cambiar el rol. Probá de nuevo.');
    }
  };

  return (
    <Sheet open onClose={onClose} title={usuario.name} description={`${usuario.email} · hoy es ${nombreRol(usuario.role)}`} size="sm"
      onConfirm={guardar} confirmLabel="Guardar" confirmDisabled={rol === usuario.role} confirmLoading={setRole.isPending}>
      <div className="space-y-5">
        <GroupedList footer={error ? <span className="text-sys-red-text">{error}</span> : 'Cierra sus sesiones: vuelve a entrar con el rol nuevo. No cambia su rol dentro de las caballerizas.'}>
          {ROLES_PLATAFORMA.map((r) => (
            <ListRow key={r} title={NOMBRE_ROL[r]} onClick={() => setRol(r)} chevron={false}
              trailing={rol === r ? <Check /> : undefined} />
          ))}
        </GroupedList>
        {usuario.organizaciones.length > 0 && (
          <GroupedList header="Caballerizas">
            {usuario.organizaciones.map((o) => (
              <ListRow key={o.id} title={o.name} subtitle={o.org_type === 'haras' ? 'Haras' : 'Caballeriza'} value={rolEnOrg(o.rol_en_org)} />
            ))}
          </GroupedList>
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

function VistaUsuarios() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<'' | RolPlataforma>('');
  const busqueda = useDeferredValue(search.trim());
  const { data, isLoading, isError } = useSuperAdminUsers({ search: busqueda || undefined, role: role || undefined });
  const [editando, setEditando] = useState<UsuarioAdmin | null>(null);
  const usuarios = data?.usuarios ?? [];

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <label className="flex h-10 items-center gap-2 rounded-full bg-fill px-3.5">
          <Search className="h-[18px] w-[18px] shrink-0 text-label-3" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o correo"
            aria-label="Buscar usuarios"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-label outline-none placeholder:text-label-3"
          />
        </label>
        <div className="-mx-4 overflow-x-auto px-4" role="radiogroup" aria-label="Filtrar por rol">
          <div className="flex w-max gap-2">
            {ROLES_FILTRO.map((r) => (
              <button key={r.value || 'todos'} type="button" role="radio" aria-checked={role === r.value}
                onClick={() => setRole(r.value)}
                className={cn(
                  'h-8 rounded-full px-3.5 text-[15px] transition-colors',
                  role === r.value ? 'bg-label font-semibold text-surface' : 'bg-fill text-label',
                )}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-label="Cargando">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton-shimmer h-[64px] rounded-[26px]" />)}
        </div>
      ) : isError ? (
        <p className="py-10 text-center text-[15px] text-label-2">No se pudieron cargar los usuarios.</p>
      ) : usuarios.length === 0 ? (
        <p className="py-10 text-center text-[15px] text-label-2">Nadie coincide con la búsqueda.</p>
      ) : (
        <GroupedList
          header={data && data.total > usuarios.length ? `${usuarios.length} de ${data.total}` : `${usuarios.length} ${usuarios.length === 1 ? 'usuario' : 'usuarios'}`}
          footer={data && data.total > usuarios.length ? 'Se muestran los más nuevos. Buscá por nombre o correo para encontrar al resto.' : undefined}
        >
          {usuarios.map((u) => {
            const soyYo = u.id === user?.id;
            return (
              <ListRow
                key={u.id}
                leading={<Avatar name={u.name} size="sm" />}
                title={u.name}
                subtitle={`${u.email} · ${resumenOrgs(u)}`}
                value={soyYo ? `${nombreRol(u.role)} · vos` : nombreRol(u.role)}
                onClick={soyYo ? undefined : () => setEditando(u)}
                chevron={!soyYo}
              />
            );
          })}
        </GroupedList>
      )}

      {editando && <CambiarRolSheet key={editando.id} usuario={editando} onClose={() => setEditando(null)} />}
    </div>
  );
}

/* ─────────────── Notificaciones por rol ─────────────── */

function FilaRol({
  role, value, open, onToggle, children,
}: { role: string; value: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <li className="group/row">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="flex min-h-[52px] w-full items-center gap-3 pl-4 text-left transition-colors hover:bg-[rgba(118,118,128,0.06)] active:bg-fill">
        <span className={cn('flex min-w-0 flex-1 items-center gap-3 self-stretch py-[9px] pr-4', !open && 'border-b border-separator group-last/row:border-b-0')}>
          <span className={cn('min-w-0 flex-1 truncate text-[17px] leading-[22px] text-label', open && 'font-semibold')}>{nombreRol(role)}</span>
          <span className="shrink-0 text-[17px] tabular-nums text-label-2">{value}</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"
            className={cn('shrink-0 transition-transform', open ? 'rotate-90 text-label-2' : 'text-chevron')}>
            <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      {open && <div className="border-b border-separator pb-1 group-last/row:border-b-0">{children}</div>}
    </li>
  );
}

function RoleNotifCard({
  role, enabledTypes, eventTypes, open, onToggle,
}: {
  role: string;
  enabledTypes: string[];
  eventTypes: EventTypeMeta[];
  open: boolean;
  onToggle: () => void;
}) {
  const updateSettings = useUpdateNotificationSettings();
  const [state, setState] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const map: Record<string, boolean> = {};
    for (const et of eventTypes) map[et.value] = false;
    for (const et of enabledTypes) map[et] = true;
    setState(map);
    setDirty(false);
  }, [enabledTypes, eventTypes]);

  const toggle = (key: string) => {
    setState((prev) => ({ ...prev, [key]: !prev[key] }));
    setDirty(true);
    setSaved(false);
  };

  const handleSave = async () => {
    const types = eventTypes.map((et) => et.value).filter((v) => state[v]);
    await updateSettings.mutateAsync({ role, eventTypes: types });
    setSaved(true);
    setDirty(false);
    setTimeout(() => setSaved(false), 2500);
  };

  const activos = eventTypes.filter((et) => state[et.value]).length;

  return (
    <FilaRol role={role} value={`${activos} de ${eventTypes.length}`} open={open} onToggle={onToggle}>
      {eventTypes.length === 0 ? (
        <p className="ml-4 py-3 text-[15px] text-label-2">No hay tipos de evento.</p>
      ) : (
        eventTypes.map((et) => (
          <div key={et.value} className="ml-4 flex min-h-[52px] items-center gap-3 border-b border-separator pr-4">
            <span className="min-w-0 flex-1 text-[17px] text-label">{et.label}</span>
            <Switch checked={state[et.value] || false} onChange={() => toggle(et.value)} label={et.label} />
          </div>
        ))
      )}
      <div className="ml-4 flex flex-wrap items-center gap-x-5 gap-y-2 py-3 pr-4">
        <button type="button" onClick={handleSave} disabled={updateSettings.isPending || !dirty}
          className="text-[17px] font-semibold text-tint disabled:text-label-3">
          {updateSettings.isPending ? 'Guardando…' : 'Guardar cambios'}
        </button>
        {saved && <span className="text-[15px] text-sys-green-text">Guardado</span>}
      </div>
    </FilaRol>
  );
}

function VistaNotificaciones() {
  const { data: settings, isLoading: l1 } = useNotificationSettings();
  const { data: eventTypes, isLoading: l2 } = useEventTypes();
  const [abierto, setAbierto] = useState<string | null>(null);
  if (l1 || l2) return <Cargando />;

  const settingsByRole: Record<string, string[]> = {};
  for (const s of settings ?? []) (settingsByRole[s.role] ??= []).push(s.event_type);

  return (
    <GroupedList header="Quién recibe aviso de cada tipo de evento">
      {ROLES_PLATAFORMA.map((role) => (
        <RoleNotifCard
          key={role}
          role={role}
          enabledTypes={settingsByRole[role] ?? []}
          eventTypes={eventTypes ?? []}
          open={abierto === role}
          onToggle={() => setAbierto((prev) => (prev === role ? null : role))}
        />
      ))}
    </GroupedList>
  );
}

/* ─────────────── Catálogos ─────────────── */

function CatalogList({ title, type, items }: { title: string; type: string; items: { id: string; name: string }[] }) {
  const createItem = useCreateCatalogItem();
  const deleteItem = useDeleteCatalogItem();
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createItem.mutateAsync({ type, name: name.trim() });
    setName('');
  };

  return (
    <GroupedList
      header={title}
      headerAction={<span className="text-[15px] text-label-2">{items.length}</span>}
      footer={createItem.isError ? <span className="text-sys-red-text">No se pudo agregar.</span> : undefined}
    >
      <li className="group/row">
        <form onSubmit={handleCreate} className="flex min-h-[52px] items-center gap-3 pl-4">
          <span aria-hidden="true" className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-[var(--sys-green)] text-white">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg>
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator pr-4 group-last/row:border-b-0">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Nueva ${title.toLowerCase().slice(0, -1)}`}
              aria-label={`Nueva ${title.toLowerCase().slice(0, -1)}`}
              className="field-input min-w-0"
            />
            {name.trim() && (
              <button type="submit" disabled={createItem.isPending}
                className="shrink-0 text-[17px] font-semibold text-tint disabled:opacity-45">
                {createItem.isPending ? '…' : 'Agregar'}
              </button>
            )}
          </span>
        </form>
      </li>
      {items.map((item) => (
        <ListRow
          key={item.id}
          title={item.name}
          trailing={
            <button type="button" onClick={() => setConfirmDelete({ id: item.id, name: item.name })}
              className="shrink-0 text-[15px] text-sys-red-text">
              Eliminar
            </button>
          }
        />
      ))}
      {confirmDelete && (
        <ConfirmDialog
          title={`¿Eliminar "${confirmDelete.name}"?`}
          message="Los caballos que lo tengan asignado quedan sin él."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={async () => {
            await deleteItem.mutateAsync(confirmDelete.id);
            setConfirmDelete(null);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </GroupedList>
  );
}

function VistaCatalogos() {
  const { data: breedItems } = useBreeds();
  const { data: activityItems } = useActivities();
  return (
    <div className="grid gap-6 md:grid-cols-2 md:items-start">
      <CatalogList title="Razas" type="breed" items={breedItems || []} />
      <CatalogList title="Actividades" type="activity" items={activityItems || []} />
    </div>
  );
}

function Cargando() {
  return (
    <div className="space-y-2" aria-label="Cargando">
      {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-shimmer h-[52px] rounded-[26px]" />)}
    </div>
  );
}

/* ─────────────── Página ─────────────── */

type Tab = 'permisos' | 'usuarios' | 'notificaciones' | 'catalogos';
const TABS: readonly Tab[] = ['permisos', 'usuarios', 'notificaciones', 'catalogos'];

// useSearchParams necesita un Suspense arriba para el prerender.
export default function PermisosRoute() {
  const { user } = useAuth();
  // El chequeo va antes de montar la página: así un no-admin que llega por
  // link (/catalogo, /notificaciones-config) no dispara pedidos que dan 403.
  if (user?.role !== 'admin') return (
    <div className="px-8 py-20 text-center">
      <h1 className="text-[20px] font-semibold text-label">Acceso restringido</h1>
      <p className="mt-1 text-[15px] text-label-2">Solo el administrador puede entrar acá.</p>
    </div>
  );
  return <Suspense><PermisosPage /></Suspense>;
}

function PermisosPage() {
  const router = useRouter();
  // La pestaña vive en la URL (?tab=catalogos): así /catalogo y /notificaciones-config redirigen acá.
  const tabParam = useSearchParams().get('tab');
  const tab: Tab = TABS.includes(tabParam as Tab) ? (tabParam as Tab) : 'permisos';
  const setTab = (t: Tab) => router.replace(t === 'permisos' ? '/permisos' : `/permisos?tab=${t}`, { scroll: false });

  return (
    <div className="space-y-5 pb-6">
      <PageHeader title="Permisos" subtitle="Qué puede hacer cada rol y quién tiene cada uno" />

      <Segmented<Tab> ariaLabel="Sección" value={tab} onChange={setTab} options={[
        { value: 'permisos', label: 'Roles' },
        { value: 'usuarios', label: 'Usuarios' },
        { value: 'notificaciones', label: 'Avisos' },
        { value: 'catalogos', label: 'Catálogos' },
      ]} />

      {tab === 'permisos' && <VistaMatriz />}
      {tab === 'usuarios' && <VistaUsuarios />}
      {tab === 'notificaciones' && <VistaNotificaciones />}
      {tab === 'catalogos' && <VistaCatalogos />}
    </div>
  );
}
