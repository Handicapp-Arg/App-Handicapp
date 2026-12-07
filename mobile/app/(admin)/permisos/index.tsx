import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Platform, Pressable, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Lock, Search, XCircle } from 'lucide-react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Skeleton } from '../../../components/Skeleton';
import { Avatar } from '../../../components/Avatar';
import { ActionSheet } from '../../../components/ActionSheet';
import { useToast } from '../../../components/Toast';
import { Section, Row, Segmented, ios, ui } from '../../../components/ui';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { useCatalogItems } from '../../../hooks/use-catalog';
import {
  useSuperAdminUsers, useSetUserRole, useCreateCatalogItem, useDeleteCatalogItem, type UsuarioAdmin,
} from '../../../hooks/use-superadmin';
import {
  AREAS_PERMISOS, MATRIZ_PERMISOS, NOMBRE_NIVEL, NOMBRE_ROL, PERFILES_PERMISOS, ROLES_PLATAFORMA,
  esRolPlataforma, type NivelPermiso, type PerfilPermisos, type RolPlataforma,
} from '../../../../packages/shared/src/permisos';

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

/** Confirmación: Alert del sistema en el iPhone, confirm del navegador en la vista web. */
function confirmar(titulo: string, mensaje: string, boton: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${titulo}\n${mensaje}`)) onOk();
    return;
  }
  Alert.alert(titulo, mensaje, [
    { text: 'Cancelar', style: 'cancel' },
    { text: boton, onPress: onOk },
  ]);
}

type Vista = 'roles' | 'usuarios' | 'notificaciones' | 'catalogos';

const nombreRol = (r: string) => (esRolPlataforma(r) ? NOMBRE_ROL[r] : r);

const ROL_EN_ORG: Record<string, string> = {
  admin: 'Administrador', staff: 'Staff', owner_role: 'Propietario', vet: 'Veterinario',
  encargado: 'Encargado', jinete: 'Jinete', peon: 'Peón',
};

/* ───────────── Matriz (misma fuente que la web y el backend) ───────────── */

const colorNivel = (c: ThemeColors, n: NivelPermiso) =>
  n === 'total' ? c.sys.indigo : n === 'gestiona' ? c.sys.green : n === 'carga' ? c.sys.blue : c.sys.gray;

function NivelMarca({ nivel }: { nivel: NivelPermiso }) {
  const { c } = useTheme();
  if (nivel === 'no') return <Text style={[ios.body, { color: c.textFaint }]} accessibilityLabel="Sin acceso">—</Text>;
  return (
    <View style={s.nivel}>
      <View style={[s.punto, { backgroundColor: colorNivel(c, nivel) }]} />
      <Text style={[ios.subhead, { color: c.text }]}>{NOMBRE_NIVEL[nivel]}</Text>
    </View>
  );
}

function Pildoras<T extends string>({ opciones, valor, onChange, etiqueta }: {
  opciones: { value: T; label: string }[]; valor: T; onChange: (v: T) => void; etiqueta: string;
}) {
  const { c } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pildoras} accessibilityLabel={etiqueta}>
      {opciones.map((o) => {
        const activa = o.value === valor;
        return (
          <Pressable
            key={o.value || 'todos'}
            onPress={() => { haptic.selection(); onChange(o.value); }}
            style={[s.pildora, { backgroundColor: activa ? c.text : c.surfaceAlt }]}
            accessibilityRole="button"
            accessibilityState={{ selected: activa }}
          >
            <Text style={[ios.subhead, { color: activa ? c.bg : c.text, fontWeight: activa ? '600' : '400' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function VistaRoles() {
  const { c } = useTheme();
  const [perfil, setPerfil] = useState<PerfilPermisos>('propietario');
  const p = PERFILES_PERMISOS.find((x) => x.perfil === perfil)!;
  return (
    <>
      <Pildoras
        etiqueta="Rol"
        opciones={PERFILES_PERMISOS.map((x) => ({ value: x.perfil, label: x.nombre }))}
        valor={perfil}
        onChange={setPerfil}
      />
      <Section
        header={p.nombre}
        footer="Las reglas están en el código y se aplican igual en el celular, la web y la API: acá se muestran, no se editan. Haras es un establecimiento con caballeriza de cría."
      >
        {AREAS_PERMISOS.map(({ area, nombre }) => {
          const celda = MATRIZ_PERMISOS[perfil][area];
          return (
            <Row
              key={area}
              title={nombre}
              subtitle={celda.detalle}
              right={<NivelMarca nivel={celda.nivel} />}
              accessibilityLabel={`${nombre}: ${NOMBRE_NIVEL[celda.nivel]}. ${celda.detalle}`}
            />
          );
        })}
      </Section>
      <Text style={[ios.footnote, s.pie, { color: c.textMuted }]}>{p.descripcion}.</Text>
    </>
  );
}

/* ───────────── Usuarios ───────────── */

const FILTRO_ROL: { value: '' | RolPlataforma; label: string }[] = [
  { value: '', label: 'Todos' },
  ...ROLES_PLATAFORMA.map((r) => ({ value: r, label: NOMBRE_ROL[r] })),
];

function resumenOrgs(u: UsuarioAdmin): string {
  if (u.organizaciones.length === 0) return 'Sin caballeriza';
  const [o, ...resto] = u.organizaciones;
  return `${o.name} · ${ROL_EN_ORG[o.rol_en_org] ?? o.rol_en_org}${resto.length ? ` y ${resto.length} más` : ''}`;
}

function VistaUsuarios({ habilitado }: { habilitado: boolean }) {
  const { c } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const [busqueda, setBusqueda] = useState('');
  const [debounced, setDebounced] = useState('');
  const [rol, setRol] = useState<'' | RolPlataforma>('');
  const [elegido, setElegido] = useState<UsuarioAdmin | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buscar = (v: string) => {
    setBusqueda(v);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setDebounced(v.trim()), 350);
  };
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);

  const { data, isLoading, isError, refetch } = useSuperAdminUsers(
    { search: debounced || undefined, role: rol || undefined },
    habilitado,
  );
  const setRole = useSetUserRole();
  const usuarios = data?.usuarios ?? [];

  const cambiar = (u: UsuarioAdmin, nuevo: RolPlataforma) => {
    confirmar(
      `¿Pasar a ${u.name} a ${NOMBRE_ROL[nuevo]}?`,
      `Hoy es ${nombreRol(u.role)}. Se cierran sus sesiones y queda registrado en la auditoría. No cambia su rol dentro de las caballerizas.`,
      'Cambiar rol',
      () => setRole.mutate({ userId: u.id, role: nuevo }, {
        onSuccess: () => { haptic.success(); toast.success('Rol cambiado'); },
        onError: () => { haptic.error(); toast.error('No se pudo cambiar el rol'); },
      }),
    );
  };

  return (
    <>
      <View style={[s.buscador, { backgroundColor: c.surfaceAlt }]}>
        <Search size={18} color={c.textMuted} strokeWidth={2.2} />
        <TextInput
          style={[ios.body, { flex: 1, color: c.text, height: '100%' }]}
          value={busqueda}
          onChangeText={buscar}
          placeholder="Buscar por nombre o correo"
          placeholderTextColor={c.textFaint}
          selectionColor={c.brand}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Buscar usuarios"
        />
        {busqueda ? (
          <Pressable onPress={() => { buscar(''); haptic.selection(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda">
            <XCircle size={17} color={c.textMuted} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>
      <Pildoras etiqueta="Filtrar por rol" opciones={FILTRO_ROL} valor={rol} onChange={setRol} />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, marginTop: 12 }}><Skeleton height={360} borderRadius={ui.groupRadius} /></View>
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : usuarios.length === 0 ? (
        <Text style={[ios.subhead, s.vacio, { color: c.textMuted }]}>Nadie coincide con la búsqueda.</Text>
      ) : (
        <Section
          header={data && data.total > usuarios.length ? `${usuarios.length} de ${data.total}` : usuarios.length === 1 ? '1 usuario' : `${usuarios.length} usuarios`}
          separatorIndent={64}
          footer="Tocá un usuario para cambiarle el rol."
        >
          {usuarios.map((u) => {
            const soyYo = u.id === user?.id;
            return (
              <Row
                key={u.id}
                left={<Avatar name={u.name} size="sm" />}
                title={u.name}
                subtitle={`${u.email}\n${resumenOrgs(u)}`}
                value={soyYo ? 'Vos' : nombreRol(u.role)}
                chevron={!soyYo}
                onPress={soyYo ? undefined : () => { haptic.light(); setElegido(u); }}
                accessibilityLabel={`${u.name}, ${nombreRol(u.role)}`}
              />
            );
          })}
        </Section>
      )}

      <ActionSheet
        visible={!!elegido}
        onClose={() => setElegido(null)}
        title={elegido ? `${elegido.name} · hoy es ${nombreRol(elegido.role)}` : undefined}
        acciones={ROLES_PLATAFORMA.filter((r) => r !== elegido?.role).map((r) => ({
          label: NOMBRE_ROL[r],
          destructiva: r === 'admin',
          onPress: () => { if (elegido) cambiar(elegido, r); },
        }))}
      />
    </>
  );
}

/* ───────────── Catálogos ───────────── */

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
  const esAdmin = user?.role === 'admin';
  const [vista, setVista] = useState<Vista>('roles');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 110 }}
      keyboardShouldPersistTaps="handled"
    >
      <ScreenHeader title="Permisos" large />

      {!esAdmin ? (
        <EmptyState icon={Lock} title="Acceso restringido" message="Solo el administrador de HandicApp." />
      ) : (
        <>
          <Segmented
            options={[
              { value: 'roles', label: 'Roles' },
              { value: 'usuarios', label: 'Usuarios' },
              { value: 'notificaciones', label: 'Avisos' },
              { value: 'catalogos', label: 'Catálogos' },
            ]}
            value={vista}
            onChange={setVista}
            style={s.seg}
          />

          {vista === 'roles' ? (
            <VistaRoles />
          ) : vista === 'usuarios' ? (
            <VistaUsuarios habilitado={esAdmin} />
          ) : vista === 'notificaciones' ? (
            <Section header="Qué roles reciben avisos" footer="Elegí, por rol, qué tipos de evento generan una notificación.">
              {ROLES_PLATAFORMA.map((r) => (
                <Row
                  key={r}
                  title={NOMBRE_ROL[r]}
                  chevron
                  onPress={() => nav.push(router, Routes.notificacionesConfigRol(r))}
                />
              ))}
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
  pie: { paddingHorizontal: 36, marginTop: 8 },
  pildoras: { gap: 8, paddingHorizontal: ui.inset, paddingTop: 14 },
  pildora: { height: 34, borderRadius: 999, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  nivel: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 40, paddingHorizontal: 12, borderRadius: 999,
    marginHorizontal: ui.inset, marginTop: 16,
  },
  vacio: { textAlign: 'center', marginTop: 40 },
});
