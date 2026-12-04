'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { usePermissions, useUpdatePermissions } from '@/hooks/use-permissions';
import ConfirmDialog from '@/components/confirm-dialog';
import { useRoles, useCreateRole, useDeleteRole } from '@/hooks/use-roles';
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
import { PageHeader } from '@/components/ui/page-header';
import { GroupedList, ListRow, IconTile } from '@/components/nativo/list';
import { Segmented, Switch } from '@/components/nativo/controls';
import { cn } from '@/lib/cn';

const resources = ['horses', 'events'];
const actions = ['create', 'read', 'update', 'delete'];
const resourceLabels: Record<string, string> = { horses: 'Caballos', events: 'Eventos' };
const actionLabels: Record<string, string> = { create: 'Crear', read: 'Ver', update: 'Editar', delete: 'Eliminar' };
const ORDEN_ACCIONES = ['read', 'create', 'update', 'delete'];
const roleLabels: Record<string, string> = { admin: 'Administrador', propietario: 'Propietario', establecimiento: 'Establecimiento', encargado: 'Encargado', veterinario: 'Veterinario', jinete: 'Jinete', peon: 'Peón' };

const ROLE_META: Record<string, { color: string; sub: string }> = {
  admin: { color: 'var(--sys-gray)', sub: 'Acceso total · no se puede borrar' },
  propietario: { color: 'var(--sys-blue)', sub: 'Sus caballos y eventos' },
  establecimiento: { color: 'var(--sys-indigo)', sub: 'Gestiona el establecimiento' },
  encargado: { color: 'var(--sys-purple)', sub: 'Caballos y eventos' },
  veterinario: { color: 'var(--sys-pink)', sub: 'Ve caballos · carga salud' },
  jinete: { color: 'var(--sys-green)', sub: 'Asignados · entrenamientos' },
  peon: { color: 'var(--sys-orange)', sub: 'Asignados · tareas' },
};
const metaRol = (role: string) => ROLE_META[role] ?? { color: 'var(--sys-gray)', sub: '' };
const nombreRol = (role: string) => roleLabels[role] || role.charAt(0).toUpperCase() + role.slice(1);

function TileRol({ role }: { role: string }) {
  return (
    <IconTile color={metaRol(role).color}>
      <span className="text-[13px] font-bold">{nombreRol(role).charAt(0)}</span>
    </IconTile>
  );
}

function Flecha({ open }: { open: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"
      className={cn('shrink-0 transition-transform', open ? 'rotate-90 text-tint' : 'text-chevron')}>
      <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Fila de rol desplegable (Ajustes): al abrir muestra los interruptores y las acciones. */
function FilaRol({
  role, value, open, onToggle, children,
}: { role: string; value: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <li className="group/row">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="flex min-h-[52px] w-full items-center gap-3 pl-4 text-left transition-colors hover:bg-[rgba(118,118,128,0.06)] active:bg-fill">
        <span className="flex shrink-0 py-2.5"><TileRol role={role} /></span>
        <span className={cn('flex min-w-0 flex-1 items-center gap-3 self-stretch py-[9px] pr-4', !open && 'border-b border-separator group-last/row:border-b-0')}>
          <span className="min-w-0 flex-1">
            <span className={cn('block truncate text-[17px] leading-[22px] text-label', open && 'font-semibold')}>{nombreRol(role)}</span>
            {metaRol(role).sub && <span className="block truncate text-[13px] leading-[18px] text-label-2">{metaRol(role).sub}</span>}
          </span>
          <span className="shrink-0 text-[17px] tabular-nums text-label-2">{value}</span>
          <Flecha open={open} />
        </span>
      </button>
      {open && <div className="border-b border-separator pb-1 group-last/row:border-b-0">{children}</div>}
    </li>
  );
}

/** Interruptor con etiqueta, sangrado bajo el tile del rol. */
function FilaSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <div className="ml-[58px] flex min-h-[52px] items-center gap-3 border-b border-separator pr-4">
      <span className="min-w-0 flex-1 text-[17px] text-label">{label}</span>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function Acciones({
  dirty, saving, saved, onSave, onDelete,
}: { dirty: boolean; saving: boolean; saved: boolean; onSave: () => void; onDelete?: () => void }) {
  return (
    <div className="ml-[58px] flex flex-wrap items-center gap-x-5 gap-y-2 py-3 pr-4">
      <button type="button" onClick={onSave} disabled={saving || !dirty}
        className="text-[17px] font-semibold text-tint disabled:text-label-3">
        {saving ? 'Guardando…' : 'Guardar cambios'}
      </button>
      {saved && <span className="text-[15px] text-sys-green-text">Guardado</span>}
      {onDelete && (
        <button type="button" onClick={onDelete} className="ml-auto text-[17px] text-sys-red-text">Eliminar rol</button>
      )}
    </div>
  );
}

function RoleCard({
  role, permissions, onDelete, canDelete, open, onToggle,
}: {
  role: string;
  permissions: { resource: string; action: string }[];
  onDelete?: () => void;
  canDelete: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const updatePermissions = useUpdatePermissions();
  const [state, setState] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const map: Record<string, boolean> = {};
    for (const r of resources) for (const a of actions) map[`${r}:${a}`] = false;
    for (const p of permissions) map[`${p.resource}:${p.action}`] = true;
    setState(map);
    setDirty(false);
  }, [permissions]);

  const toggle = (key: string) => {
    setState((prev) => ({ ...prev, [key]: !prev[key] }));
    setDirty(true);
    setSaved(false);
  };

  const handleSave = async () => {
    const perms = resources.flatMap((r) =>
      actions.filter((a) => state[`${r}:${a}`]).map((a) => ({ resource: r, action: a }))
    );
    await updatePermissions.mutateAsync({ role, permissions: perms });
    setSaved(true);
    setDirty(false);
    setTimeout(() => setSaved(false), 2500);
  };

  const activos = Object.values(state).filter(Boolean).length;
  const total = resources.length * actions.length;

  return (
    <FilaRol role={role} value={`${activos} de ${total}`} open={open} onToggle={onToggle}>
      {resources.map((resource) => (
        <div key={resource}>
          <p className="ml-[58px] pb-1 pt-3 text-[13px] font-semibold text-label-2">{resourceLabels[resource]}</p>
          {ORDEN_ACCIONES.map((action) => {
            const key = `${resource}:${action}`;
            return <FilaSwitch key={key} label={actionLabels[action]} checked={state[key] || false} onChange={() => toggle(key)} />;
          })}
        </div>
      ))}
      <Acciones dirty={dirty} saving={updatePermissions.isPending} saved={saved} onSave={handleSave}
        onDelete={canDelete ? onDelete : undefined} />
    </FilaRol>
  );
}

function RoleNotifCard({
  role,
  enabledTypes,
  eventTypes,
  open,
  onToggle,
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
        <p className="ml-[58px] py-3 text-[15px] text-label-2">No hay tipos de evento.</p>
      ) : (
        eventTypes.map((et) => (
          <FilaSwitch key={et.value} label={et.label} checked={state[et.value] || false} onChange={() => toggle(et.value)} />
        ))
      )}
      <Acciones dirty={dirty} saving={updateSettings.isPending} saved={saved} onSave={handleSave} />
    </FilaRol>
  );
}

function CatalogList({
  title,
  type,
  items,
}: {
  title: string;
  type: string;
  items: { id: string; name: string }[];
}) {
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

type Tab = 'permisos' | 'notificaciones' | 'catalogos';
const TABS: readonly Tab[] = ['permisos', 'notificaciones', 'catalogos'];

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
  const { data: permissions, isLoading: loadingPerms } = usePermissions();
  const { data: roles, isLoading: loadingRoles } = useRoles();
  const { data: settings, isLoading: loadingSettings } = useNotificationSettings();
  const { data: eventTypes, isLoading: loadingTypes } = useEventTypes();
  const { data: breedItems } = useBreeds();
  const { data: activityItems } = useActivities();
  const createRole = useCreateRole();
  const deleteRole = useDeleteRole();
  const [newRoleName, setNewRoleName] = useState('');
  const [confirmDeleteRole, setConfirmDeleteRole] = useState<{ id: string; name: string } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);

  if (loadingPerms || loadingRoles || loadingSettings || loadingTypes) return (
    <div className="space-y-5">
      <PageHeader title="Permisos" />
      <div className="space-y-2" aria-label="Cargando">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton-shimmer h-[52px] rounded-[26px]" />)}
      </div>
    </div>
  );

  const roleNames = roles?.map((r) => r.name) || [];
  const types = eventTypes || [];

  const permsByRole: Record<string, { resource: string; action: string }[]> = {};
  for (const name of roleNames) permsByRole[name] = [];
  if (permissions) {
    for (const p of permissions) {
      if (permsByRole[p.role]) permsByRole[p.role].push({ resource: p.resource, action: p.action });
    }
  }

  const settingsByRole: Record<string, string[]> = {};
  for (const name of roleNames) settingsByRole[name] = [];
  if (settings) {
    for (const s of settings) {
      if (!settingsByRole[s.role]) settingsByRole[s.role] = [];
      settingsByRole[s.role].push(s.event_type);
    }
  }

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    await createRole.mutateAsync(newRoleName.trim().toLowerCase());
    setNewRoleName('');
  };

  const handleDeleteRole = (roleId: string, roleName: string) => {
    setConfirmDeleteRole({ id: roleId, name: roleName });
  };

  const tabs: { value: Tab; label: string }[] = [
    { value: 'permisos', label: 'Roles' },
    { value: 'notificaciones', label: 'Notificaciones' },
    { value: 'catalogos', label: 'Catálogos' },
  ];

  const toggleOpen = (key: string) => setAbierto((prev) => (prev === key ? null : key));

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-6">
      <PageHeader title="Permisos" subtitle="Valen para todas las organizaciones" />

      <Segmented<Tab> ariaLabel="Sección" value={tab} onChange={setTab} options={tabs} />

      {/* Roles y permisos */}
      {tab === 'permisos' && (
        <div className="space-y-6">
          {roleNames.length > 0 && <GroupedList header={`${roleNames.length} roles`}>
            {roleNames.map((roleName) => {
              const roleObj = roles!.find((r) => r.name === roleName)!;
              return (
                <RoleCard
                  key={roleName}
                  role={roleName}
                  permissions={permsByRole[roleName]}
                  canDelete={roleName !== 'admin'}
                  onDelete={() => handleDeleteRole(roleObj.id, roleObj.name)}
                  open={abierto === `perm:${roleName}`}
                  onToggle={() => toggleOpen(`perm:${roleName}`)}
                />
              );
            })}
          </GroupedList>}

          <GroupedList footer={createRole.isError ? <span className="text-sys-red-text">No se pudo crear el rol.</span> : undefined}>
            <li>
              <form onSubmit={handleCreateRole} className="flex min-h-[52px] items-center gap-3 pl-4">
                <span aria-hidden="true" className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full bg-tint-soft text-tint">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
                </span>
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Nuevo rol"
                  aria-label="Nombre del nuevo rol"
                  className="field-input min-w-0 flex-1 placeholder:text-tint"
                />
                {newRoleName.trim() && (
                  <button type="submit" disabled={createRole.isPending}
                    className="mr-4 shrink-0 text-[17px] font-semibold text-tint disabled:opacity-45">
                    {createRole.isPending ? 'Creando…' : 'Crear'}
                  </button>
                )}
              </form>
            </li>
          </GroupedList>
        </div>
      )}

      {/* Notificaciones */}
      {tab === 'notificaciones' && (
        roleNames.length === 0 ? <p className="py-10 text-center text-[15px] text-label-2">No hay roles.</p> :
        <GroupedList header="Quién recibe aviso de cada tipo de evento">
          {roleNames.map((roleName) => (
            <RoleNotifCard
              key={roleName}
              role={roleName}
              enabledTypes={settingsByRole[roleName] || []}
              eventTypes={types}
              open={abierto === `notif:${roleName}`}
              onToggle={() => toggleOpen(`notif:${roleName}`)}
            />
          ))}
        </GroupedList>
      )}

      {/* Catálogos */}
      {tab === 'catalogos' && (
        <div className="grid gap-6 md:grid-cols-2 md:items-start">
          <CatalogList title="Razas" type="breed" items={breedItems || []} />
          <CatalogList title="Actividades" type="activity" items={activityItems || []} />
        </div>
      )}

      {/* Confirmación eliminar rol */}
      {confirmDeleteRole && (
        <ConfirmDialog
          title={`¿Eliminar el rol "${confirmDeleteRole.name}"?`}
          message="Se borran todos sus permisos."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={async () => {
            await deleteRole.mutateAsync(confirmDeleteRole.id);
            setConfirmDeleteRole(null);
          }}
          onCancel={() => setConfirmDeleteRole(null)}
        />
      )}
    </div>
  );
}
