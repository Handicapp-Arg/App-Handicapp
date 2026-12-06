import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, RefreshControl, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronDown, ChevronRight, Plus, ShieldCheck, User, Building2, Users, Stethoscope, Activity, ClipboardList, KeyRound,
  CalendarDays, type LucideIcon, Lock } from 'lucide-react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Skeleton } from '../../../components/Skeleton';
import { useToast } from '../../../components/Toast';
import { Section, Row, Separator, Segmented, Toggle, IconTile, HorseGlyph, ios, ui } from '../../../components/ui';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { useCatalogItems } from '../../../hooks/use-catalog';
import {
  useAdminPermissions, useUpdateRolePermissions, useAdminRoles, useCreateRole, useDeleteRole,
  useCreateCatalogItem, useDeleteCatalogItem, type AppRole,
} from '../../../hooks/use-superadmin';

/**
 * Pide un texto corto. En iPhone es el Alert.prompt del sistema; en la vista
 * web (pruebas, demo) Alert.prompt no existe y tiraba la pantalla (QA I8), así
 * que se usa el prompt del navegador.
 */
function pedirTexto(titulo: string, mensaje: string | undefined, boton: string, onOk: (v: string) => void) {
  if (Platform.OS === 'web') {
    const v = typeof window !== 'undefined' ? window.prompt(mensaje ? `${titulo}\n${mensaje}` : titulo) : null;
    if (v != null) onOk(v);
    return;
  }
  if (typeof Alert.prompt !== 'function') return;
  Alert.prompt(titulo, mensaje, [
    { text: 'Cancelar', style: 'cancel' },
    { text: boton, onPress: (v?: string) => onOk(v ?? '') },
  ], 'plain-text');
}


type Vista = 'roles' | 'notificaciones' | 'catalogos';

// Mismos recursos y acciones que la web (frontend/(dashboard)/permisos).
const RECURSOS = ['horses', 'events'] as const;
const ACCIONES = ['read', 'create', 'update', 'delete'] as const;
const RECURSO_LABEL: Record<string, string> = { horses: 'Caballos', events: 'Eventos' };
const ACCION_LABEL: Record<string, string> = { read: 'Ver', create: 'Crear', update: 'Editar', delete: 'Eliminar' };
const TOTAL = RECURSOS.length * ACCIONES.length;

/** Presentación de los roles conocidos; los nuevos caen en gris con su nombre. */
const ROL_META: Record<string, { label: string; desc: string; Icon: LucideIcon; color: (c: ThemeColors) => string }> = {
  admin:           { label: 'Administrador',   desc: 'Acceso total · no se puede borrar', Icon: ShieldCheck,   color: (c) => c.sys.gray },
  propietario:     { label: 'Propietario',     desc: 'Sus caballos y eventos',           Icon: User,          color: (c) => c.sys.blue },
  establecimiento: { label: 'Establecimiento', desc: 'Gestiona la caballeriza',          Icon: Building2,     color: (c) => c.sys.indigo },
  encargado:       { label: 'Encargado',       desc: 'Caballos y eventos',               Icon: Users,         color: (c) => c.sys.purple },
  veterinario:     { label: 'Veterinario',     desc: 'Ve caballos · carga salud',        Icon: Stethoscope,   color: (c) => c.sys.pink },
  jinete:          { label: 'Jinete',          desc: 'Asignados · entrenamientos',       Icon: Activity,      color: (c) => c.sys.green },
  peon:            { label: 'Peón',            desc: 'Asignados · tareas',               Icon: ClipboardList, color: (c) => c.sys.orange },
};
const metaRol = (name: string) => ROL_META[name] ?? {
  label: name.charAt(0).toUpperCase() + name.slice(1), desc: 'Rol personalizado', Icon: KeyRound, color: (c: ThemeColors) => c.sys.gray,
};

function RolExpandible({ rol, permisos, abierto, onToggle }: {
  rol: AppRole; permisos: Set<string>; abierto: boolean; onToggle: () => void;
}) {
  const { c } = useTheme();
  const toast = useToast();
  const update = useUpdateRolePermissions();
  const borrar = useDeleteRole();
  const meta = metaRol(rol.name);
  const esAdmin = rol.name === 'admin';

  // Se guarda al instante: cada interruptor manda el set completo del rol.
  const cambiar = (clave: string, v: boolean) => {
    const next = new Set(permisos);
    if (v) next.add(clave); else next.delete(clave);
    update.mutate(
      {
        role: rol.name,
        permissions: [...next].map((k) => { const [resource, action] = k.split(':'); return { resource, action }; }),
      },
      { onError: () => { haptic.error(); toast.error('No se pudo guardar el permiso'); } },
    );
  };

  return (
    <View>
      <Row
        title={meta.label}
        subtitle={meta.desc}
        titleStyle={abierto ? { fontWeight: '600' } : undefined}
        left={<IconTile color={meta.color(c)}><meta.Icon size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
        value={`${permisos.size} de ${TOTAL}`}
        right={abierto
          ? <ChevronDown size={18} color={c.brand} strokeWidth={2.6} style={{ marginLeft: 6 }} />
          : <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} style={{ marginLeft: 6 }} />}
        onPress={onToggle}
        accessibilityLabel={`${meta.label}, ${permisos.size} de ${TOTAL} permisos`}
      />
      {abierto ? (
        <View style={s.detalle}>
          {RECURSOS.map((r) => (
            <View key={r}>
              <Separator indent={58} />
              <View style={s.recurso}>
                {r === 'horses'
                  ? <HorseGlyph size={14} color={c.textMuted} />
                  : <CalendarDays size={14} color={c.textMuted} strokeWidth={2.4} />}
                <Text style={[ios.footnote, { color: c.textMuted, fontWeight: '600' }]}>{RECURSO_LABEL[r]}</Text>
              </View>
              {ACCIONES.map((a, i) => {
                const clave = `${r}:${a}`;
                return (
                  <View key={a}>
                    {i > 0 ? <Separator indent={58} /> : null}
                    <Row
                      title={ACCION_LABEL[a]}
                      style={{ paddingLeft: 58 }}
                      right={<Toggle value={permisos.has(clave)} disabled={update.isPending} onValueChange={(v) => cambiar(clave, v)} />}
                      accessibilityLabel={`${RECURSO_LABEL[r]}: ${ACCION_LABEL[a]}`}
                    />
                  </View>
                );
              })}
            </View>
          ))}
          {!esAdmin ? (
            <>
              <Separator indent={58} />
              <Row
                title="Eliminar rol"
                destructive
                style={{ paddingLeft: 58 }}
                onPress={() => Alert.alert(`¿Eliminar el rol ${meta.label}?`, 'Se borran también sus permisos.', [
                  { text: 'Cancelar', style: 'cancel' },
                  {
                    text: 'Eliminar', style: 'destructive', onPress: () => borrar.mutate(rol.id, {
                      onSuccess: () => { haptic.success(); toast.success('Rol eliminado'); },
                      onError: () => { haptic.error(); toast.error('No se pudo eliminar el rol'); },
                    }),
                  },
                ])}
              />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Catalogo({ tipo, titulo }: { tipo: 'breed' | 'activity'; titulo: string }) {
  const { c } = useTheme();
  const toast = useToast();
  const { data, isLoading } = useCatalogItems(tipo);
  const crear = useCreateCatalogItem();
  const borrar = useDeleteCatalogItem();

  const agregar = () => {
    pedirTexto(`Nueva opción en ${titulo}`, undefined, 'Agregar', (v) => {
      const name = v.trim();
      if (!name) return;
      crear.mutate({ type: tipo, name }, {
        onSuccess: () => haptic.success(),
        onError: () => { haptic.error(); toast.error('No se pudo agregar'); },
      });
    });
  };

  return (
    <Section header={titulo} headerRight={<Text style={[ios.subhead, { color: c.textMuted }]}>{data?.length ?? 0}</Text>}>
      {[
        ...(isLoading ? [<Row key="cargando" title="Cargando…" titleStyle={{ color: c.textMuted }} />] : []),
        ...(data ?? []).map((it) => (
          <Row
            key={it.id}
            title={it.name}
            onLongPress={() => Alert.alert(`¿Quitar ${it.name}?`, 'Deja de aparecer en los formularios.', [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Quitar', style: 'destructive', onPress: () => borrar.mutate(it.id, {
                  onSuccess: () => haptic.success(),
                  onError: () => { haptic.error(); toast.error('No se pudo quitar'); },
                }),
              },
            ])}
          />
        )),
        <Row key="__nuevo" title="Agregar opción" tinted onPress={agregar} />,
      ]}
    </Section>
  );
}

export default function AdminPermisos() {
  const { c } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const esAdmin = user?.role === 'admin';
  const [vista, setVista] = useState<Vista>('roles');
  const [abierto, setAbierto] = useState<string | null>(null);

  const roles = useAdminRoles(esAdmin);
  const permisos = useAdminPermissions(esAdmin);
  const crearRol = useCreateRole();

  const porRol = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const p of permisos.data ?? []) {
      const set = m.get(p.role) ?? new Set<string>();
      set.add(`${p.resource}:${p.action}`);
      m.set(p.role, set);
    }
    return m;
  }, [permisos.data]);

  const nuevoRol = () => {
    pedirTexto('Nuevo rol', 'Nombre en minúsculas, por ejemplo: herrero.', 'Crear', (v) => {
      const name = v.trim().toLowerCase();
      if (!name) return;
      crearRol.mutate(name, {
        onSuccess: () => { haptic.success(); toast.success('Rol creado'); },
        onError: () => { haptic.error(); toast.error('No se pudo crear el rol'); },
      });
    });
  };

  const lista = roles.data ?? [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 110 }}
      refreshControl={<RefreshControl refreshing={roles.isRefetching} onRefresh={() => { roles.refetch(); permisos.refetch(); }} tintColor={c.brand} />}
    >
      <ScreenHeader title="Permisos" large />

      {!esAdmin ? (
        <EmptyState icon={Lock} title="Acceso restringido" message="Solo el administrador de HandicApp." />
      ) : (
        <>
          <Segmented
            options={[
              { value: 'roles', label: 'Roles' },
              { value: 'notificaciones', label: 'Notificaciones' },
              { value: 'catalogos', label: 'Catálogos' },
            ]}
            value={vista}
            onChange={setVista}
            style={s.seg}
          />

          {vista === 'roles' ? (
            roles.isLoading || permisos.isLoading ? (
              <View style={{ paddingHorizontal: ui.inset, marginTop: 20 }}><Skeleton height={420} borderRadius={ui.groupRadius} /></View>
            ) : roles.isError || permisos.isError ? (
              <ErrorState onRetry={() => { roles.refetch(); permisos.refetch(); }} />
            ) : (
              <>
                <Section
                  header={lista.length === 1 ? '1 rol' : `${lista.length} roles`}
                  separatorIndent={58}
                  footer="Los cambios se guardan al instante y valen para todas las organizaciones."
                >
                  {lista.map((r) => (
                    <RolExpandible
                      key={r.id}
                      rol={r}
                      permisos={porRol.get(r.name) ?? new Set()}
                      abierto={abierto === r.id}
                      onToggle={() => setAbierto((a) => (a === r.id ? null : r.id))}
                    />
                  ))}
                </Section>
                <Section>
                  <Row
                    title="Nuevo rol"
                    tinted
                    left={<View style={[s.circulo, { backgroundColor: c.brandSoft }]}><Plus size={18} color={c.brand} strokeWidth={2.6} /></View>}
                    onPress={nuevoRol}
                  />
                </Section>
              </>
            )
          ) : vista === 'notificaciones' ? (
            <Section
              header="Qué roles reciben avisos"
              separatorIndent={58}
              footer="Elegí, por rol, qué tipos de evento generan una notificación."
            >
              {lista.map((r) => {
                const meta = metaRol(r.name);
                return (
                  <Row
                    key={r.id}
                    title={meta.label}
                    left={<IconTile color={meta.color(c)}><meta.Icon size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
                    chevron
                    onPress={() => nav.push(router, Routes.notificacionesConfigRol(r.name))}
                  />
                );
              })}
            </Section>
          ) : (
            <>
              <Catalogo tipo="breed" titulo="Razas" />
              <Catalogo tipo="activity" titulo="Actividades" />
              <Text style={[ios.footnote, s.pie, { color: c.textMuted }]}>
                Son las opciones de los formularios de caballos. Mantené presionada una para quitarla.
              </Text>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  seg: { marginHorizontal: ui.inset, marginTop: 4 },
  detalle: {},
  recurso: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 58, paddingTop: 14, paddingBottom: 4 },
  circulo: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pie: { paddingHorizontal: 36, marginTop: 8 },
});
