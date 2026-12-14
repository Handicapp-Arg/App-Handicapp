import { useMemo, useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import {
  User, Phone, Crown, Users, Bell, Receipt, FilePen, ChartColumn, Shield, FileText,
  ClipboardCheck, Activity, Inbox, QrCode, KeyRound, BadgeCheck, Sprout,
  ChevronLeft, IdCard, Wallet, LogOut, Trash2, type LucideIcon,
} from 'lucide-react-native';
import { formatearCuit } from '../../../../packages/shared/src/cuit';
import { etiquetaRol } from '../../../../packages/shared/src/rutina';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { Avatar } from '../../../components/Avatar';
import { PressableScale } from '../../../components/PressableScale';
import { tieneAtras, useVolver } from '../../../lib/volver';
import { EliminarCuentaSheet } from '../../../components/EliminarCuentaSheet';
import { VetVerifiedBadge, isVetVerified } from '../../../components/VerifiedBadge';
import { Section, Row, TileNeutro, IconTile, CountBadge, GlassButton, ios } from '../../../components/ui';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { usePieConBarra } from '../../../lib/barra';
import { usePlanStatus } from '../../../hooks/use-plan';
import { useContracts } from '../../../hooks/use-contracts';
import { useMyOrganizations } from '../../../hooks/use-organizations';
import { useNotifications } from '../../../lib/notifications';
import { puedeVer, type Seccion } from '../../../lib/menu-rol';
import { useAccesoReproduccion } from '../../../hooks/use-reproduccion';

/** Versión que muestra el pie: la del `app.json`, nunca una constante a mano. */
const APP_VERSION = Constants.expoConfig?.version ?? '';

/** Sangría del separador en filas con tile de 30 (16 + 30 + 12). */
const CON_TILE = 58;

const MATRICULA: Record<string, { titulo: string; pie: string }> = {
  none: { titulo: 'Matrícula sin cargar', pie: 'Cargala para emitir certificados. La revisa el equipo de HandicApp.' },
  pending: { titulo: 'Matrícula en revisión', pie: 'Te avisamos cuando quede aprobada.' },
  approved: { titulo: 'Matrícula aprobada', pie: 'Si la cambiás, vuelve a revisión.' },
  rejected: { titulo: 'Matrícula rechazada', pie: 'Corregí los datos o la foto y enviala de nuevo.' },
};

/** Tamaño del avatar del encabezado. */
const AVATAR = 88;

type Fila = {
  seccion: Seccion;
  label: string;
  Icon: LucideIcon;
  path: string;
};

/**
 * Secciones del día a día (antes en "Más"). Qué ve cada rol lo decide
 * `lib/menu-rol`; acá solo el orden: primero lo que se abre todos los días
 * (Supervisión para quien la tiene, después Avisos).
 */
const DIA_A_DIA: Fila[] = [
  { seccion: 'supervision', label: 'Supervisión', Icon: ClipboardCheck, path: Routes.supervision },
  { seccion: 'avisos', label: 'Avisos', Icon: Inbox, path: Routes.notificaciones },
  { seccion: 'eventos', label: 'Eventos', Icon: Activity, path: Routes.tabsEventos },
  { seccion: 'reproduccion', label: 'Reproducción', Icon: Sprout, path: Routes.reproduccion },
  { seccion: 'escanear', label: 'Escanear QR', Icon: QrCode, path: Routes.escanear },
];

/** Gestión (propietario/establecimiento) o Trabajo (veterinario). */
const GESTION: Fila[] = [
  { seccion: 'facturacion', label: 'Facturación', Icon: Receipt, path: Routes.tabsFacturacion },
  { seccion: 'cuentaCorriente', label: 'Cuenta corriente', Icon: Wallet, path: Routes.cuentaCorriente() },
  { seccion: 'contratos', label: 'Contratos', Icon: FilePen, path: Routes.contratos },
  // El rótulo real ("Caballeriza" o "Haras") lo pone `FilaOrganizacion`.
  { seccion: 'organizacion', label: 'Caballeriza', Icon: Users, path: Routes.organizacion },
  { seccion: 'reportes', label: 'Reportes', Icon: ChartColumn, path: Routes.reportes },
  { seccion: 'unirme', label: 'Unirme a una caballeriza', Icon: KeyRound, path: Routes.unirme },
];

/** Tile neutro del kit (gris del sistema, ícono del color del texto). Un solo color en todo el Perfil. */
const Tile = TileNeutro;

/**
 * Fila de Contratos con "N pendientes" a la derecha. Vive aparte para que la
 * consulta de contratos solo se haga cuando el rol ve la sección.
 */
function FilaContratos({ fila, onPress }: { fila: Fila; onPress: () => void }) {
  const { data } = useContracts();
  const pendientes = (data ?? []).filter((k) => k.status === 'pending').length;
  return (
    <Row
      title={fila.label}
      left={<Tile Icon={fila.Icon} />}
      value={pendientes ? `${pendientes} pendiente${pendientes === 1 ? '' : 's'}` : undefined}
      chevron
      onPress={onPress}
    />
  );
}

/**
 * Fila del establecimiento: se llama como la pantalla que abre ("Caballeriza"
 * o "Haras"). Aparte para que la consulta solo se haga si el rol la ve.
 */
function FilaOrganizacion({ fila, onPress }: { fila: Fila; onPress: () => void }) {
  const { data } = useMyOrganizations();
  const titulo = data?.[0]?.org_type === 'haras' ? 'Haras' : 'Caballeriza';
  return <Row title={titulo} left={<Tile Icon={fila.Icon} />} chevron onPress={onPress} />;
}

/**
 * Perfil: la identidad arriba (avatar, nombre en Archivo, rol y mail) y debajo
 * las secciones en listas limpias, en el orden en que se usan: el día a día,
 * la matrícula (veterinario), la gestión y recién después los datos de la
 * cuenta. Qué ve cada rol lo decide `puedeVer`. Peón y jinete no tienen
 * secciones en `menu-rol`, así que les queda un perfil simple. Al pie, cerrar
 * sesión y borrar la cuenta, cada uno en su propio grupo.
 */
export default function PerfilScreen() {
  const { user, logout } = useAuth();
  const pie = usePieConBarra();
  const router = useRouter();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { data: plan } = usePlanStatus();
  const { unread } = useNotifications();
  const { acceso } = useAccesoReproduccion();
  const [eliminarSheet, setEliminarSheet] = useState(false);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const route = useRoute();
  const volver = useVolver();

  if (!user) return null;

  const role = user.role;
  const isVet = role === 'veterinario';
  const ve = (sec: Seccion) => puedeVer(role, sec, plan, acceso);
  const ir = (path: string) => nav.push(router, path);
  const irPerfil = (sub: string) => nav.push(router, `/(tabs)/perfil/${sub}`);

  const planValor = plan
    ? plan.horse_limit != null
      ? `${plan.label} · ${plan.horse_count} de ${plan.horse_limit}`
      : plan.label
    : undefined;

  const diaADia = DIA_A_DIA.filter((f) => ve(f.seccion));
  const gestion = GESTION.filter((f) => ve(f.seccion));
  const estado = user.vet_license_status ?? 'none';
  const mat = MATRICULA[estado] ?? MATRICULA.none;

  const filaDe = (f: Fila): ReactNode => {
    if (f.seccion === 'contratos') return <FilaContratos key={f.seccion} fila={f} onPress={() => ir(f.path)} />;
    if (f.seccion === 'organizacion') return <FilaOrganizacion key={f.seccion} fila={f} onPress={() => ir(f.path)} />;
    return (
      <Row
        key={f.seccion}
        title={f.label}
        left={<Tile Icon={f.Icon} />}
        right={f.seccion === 'avisos' && unread > 0 ? <CountBadge count={unread} /> : undefined}
        chevron
        // Avisos no se apila sobre sí misma (también se abre desde la campana).
        onPress={() => (f.seccion === 'avisos' ? nav.abrir(router, f.path) : ir(f.path))}
      />
    );
  };

  const cerrarSesion = () => {
    haptic.medium();
    Alert.alert('Cerrar sesión', '¿Salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => { void logout(); } },
    ]);
  };

  // Raíz de pestaña: sin atrás, salvo que la barra entera esté apilada sobre otra pantalla.
  const conAtras = tieneAtras(navigation, route.key);
  const rol = etiquetaRol(role);
  const puntoMatricula = estado === 'approved' ? c.success : estado === 'rejected' ? c.danger : estado === 'pending' ? c.warning : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingTop: insets.top, paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
    >
      {conAtras ? (
        <View style={s.barra}>
          <GlassButton onPress={volver} accessibilityLabel="Volver">
            <ChevronLeft size={24} color={c.text} strokeWidth={2.4} style={{ marginLeft: -2 }} />
          </GlassButton>
        </View>
      ) : null}

      {/* Identidad → datos personales */}
      <PressableScale
        scaleTo={0.98}
        onPress={() => { haptic.selection(); irPerfil('cuenta'); }}
        style={s.identidad}
        accessibilityRole="button"
        accessibilityLabel={`${user.name}, ver tus datos`}
      >
        <View style={s.identidadArriba}>
          <Avatar name={user.name} avatarColor={user.avatar_color} size={AVATAR} />
          <View style={[s.editar, { backgroundColor: c.surfaceAlt }]}>
            <Text style={[ios.subhead, s.editarTexto, { color: c.text }]}>Editar</Text>
          </View>
        </View>
        <View style={s.nombreFila}>
          <Text
            style={[ios.largeTitle, s.nombre, { color: c.text }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            accessibilityRole="header"
          >
            {user.name}
          </Text>
          {isVetVerified(user) ? <VetVerifiedBadge size="md" /> : null}
        </View>
        <Text style={[ios.subhead, { color: c.textMuted, marginTop: 4 }]} numberOfLines={1} ellipsizeMode="middle">
          {rol ? <Text style={{ color: c.text, fontWeight: '600' }}>{rol}</Text> : null}
          {rol ? '  ·  ' : ''}{user.email}
        </Text>
      </PressableScale>

      {diaADia.length ? (
        <Section header="Día a día" separatorIndent={CON_TILE} style={s.primera}>
          {diaADia.map(filaDe)}
        </Section>
      ) : null}

      {isVet ? (
        <Section header="Matrícula" footer={mat.pie} separatorIndent={CON_TILE} style={diaADia.length ? undefined : s.primera}>
          <Row
            title={mat.titulo}
            titleStyle={{ fontWeight: '600' }}
            left={<Tile Icon={BadgeCheck} />}
            right={puntoMatricula ? <View style={[s.punto, { backgroundColor: puntoMatricula }]} /> : undefined}
            chevron
            onPress={() => irPerfil('matricula')}
          />
          <Row title="Número" value={user.vet_license_number || 'Sin cargar'} valueStyle={user.vet_license_number ? undefined : s.sinCargar} chevron onPress={() => irPerfil('matricula')} style={s.sinTile} />
          <Row title="Provincia" value={user.vet_province || 'Sin cargar'} valueStyle={user.vet_province ? undefined : s.sinCargar} chevron onPress={() => irPerfil('matricula')} style={s.sinTile} />
          <Row title="Foto del carnet" value={user.vet_license_url ? 'Cargada' : 'Sin cargar'} valueStyle={user.vet_license_url ? undefined : s.sinCargar} chevron onPress={() => irPerfil('matricula')} style={s.sinTile} />
          <Row title="CUIT" value={user.cuit ? formatearCuit(user.cuit) : 'Sin cargar'} valueStyle={user.cuit ? undefined : s.sinCargar} chevron onPress={() => irPerfil('cuit')} style={s.sinTile} />
        </Section>
      ) : null}

      {gestion.length ? (
        <Section header={isVet ? 'Trabajo' : 'Gestión'} separatorIndent={CON_TILE}>
          {gestion.map(filaDe)}
        </Section>
      ) : null}

      <Section header="Cuenta" separatorIndent={CON_TILE} style={diaADia.length || isVet || gestion.length ? undefined : s.primera}>
        {isVet ? (
          <Row title="Datos personales" left={<Tile Icon={User} />} chevron onPress={() => irPerfil('cuenta')} />
        ) : null}
        <Row
          title="Teléfono"
          left={<Tile Icon={Phone} />}
          value={user.phone || 'Sin cargar'}
          valueStyle={user.phone ? undefined : s.sinCargar}
          chevron
          onPress={() => irPerfil('contacto')}
        />
        {role === 'propietario' || role === 'establecimiento' ? (
          <Row
            title="CUIT"
            left={<Tile Icon={IdCard} />}
            value={user.cuit ? formatearCuit(user.cuit) : 'Sin cargar'}
            valueStyle={user.cuit ? undefined : s.sinCargar}
            chevron
            onPress={() => irPerfil('cuit')}
          />
        ) : null}
        {ve('miPlan') ? (
          <Row title="Mi plan" left={<Tile Icon={Crown} />} value={planValor} chevron onPress={() => ir(Routes.miPlan)} />
        ) : null}
        <Row title="Notificaciones" left={<Tile Icon={Bell} />} chevron onPress={() => ir(Routes.notificacionesConfig)} />
      </Section>

      <Section header="Legal" separatorIndent={CON_TILE}>
        <Row title="Privacidad" left={<Tile Icon={Shield} />} chevron onPress={() => ir('/legal?doc=privacidad')} />
        <Row title="Términos" left={<Tile Icon={FileText} />} chevron onPress={() => ir('/legal?doc=terminos')} />
      </Section>

      {/* Salir y borrar, cada uno en su grupo (como Ajustes de iOS): cerrar
          sesión es neutro; borrar la cuenta (App Store 5.1.1) va aparte, en
          rojo y con su explicación, para que nunca se confundan. */}
      <Section separatorIndent={CON_TILE} style={s.grupoSalida}>
        <Row title="Cerrar sesión" left={<Tile Icon={LogOut} />} onPress={cerrarSesion} />
      </Section>

      <Section
        separatorIndent={CON_TILE}
        footer="Se borran tus datos personales y los caballos a tu nombre. No se puede deshacer."
      >
        <Row
          title="Borrar cuenta"
          destructive
          left={(
            <IconTile color={c.dangerSoft}>
              <Trash2 size={18} color={c.danger} strokeWidth={2.2} />
            </IconTile>
          )}
          onPress={() => setEliminarSheet(true)}
        />
      </Section>

      {APP_VERSION ? (
        <Text style={[ios.caption, s.version, { color: c.textFaint }]}>HandicApp {APP_VERSION}</Text>
      ) : null}

      <EliminarCuentaSheet visible={eliminarSheet} onClose={() => setEliminarSheet(false)} />
    </ScrollView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  barra: { height: 52, justifyContent: 'center', paddingHorizontal: 16 },
  identidad: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  identidadArriba: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  editar: { height: 34, borderRadius: 17, paddingHorizontal: 16, justifyContent: 'center' },
  editarTexto: { fontWeight: '600' },
  nombreFila: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  nombre: { flexShrink: 1 },
  primera: { marginTop: 28 },
  // Filas sin tile dentro de una lista con tiles: el texto se alinea con las demás.
  sinTile: { paddingLeft: CON_TILE },
  punto: { width: 8, height: 8, borderRadius: 4, marginLeft: 8 },
  sinCargar: { color: c.textFaint },
  grupoSalida: { marginTop: 32 },
  version: { marginTop: 24, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
