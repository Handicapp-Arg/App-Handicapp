import { useMemo, useState, type ReactNode } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import {
  User, Phone, Crown, Users, Bell, Receipt, FilePen, ChartColumn, Shield, FileText,
  ClipboardCheck, Activity, Inbox, QrCode, KeyRound, BadgeCheck, Sprout,
  ChevronRight, IdCard, Wallet, type LucideIcon,
} from 'lucide-react-native';
import { formatearCuit } from '../../../../packages/shared/src/cuit';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { Avatar } from '../../../components/Avatar';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EliminarCuentaSheet } from '../../../components/EliminarCuentaSheet';
import { VetVerifiedBadge, isVetVerified } from '../../../components/VerifiedBadge';
import { Section, Row, IconTile, CountBadge, ios, ui } from '../../../components/ui';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { usePieConBarra } from '../../../lib/barra';
import { usePlanStatus } from '../../../hooks/use-plan';
import { useContracts } from '../../../hooks/use-contracts';
import { useNotifications } from '../../../lib/notifications';
import { puedeVer, type Seccion } from '../../../lib/menu-rol';
import { useAccesoReproduccion } from '../../../hooks/use-reproduccion';

/** Versión que muestra el pie: la del `app.json`, nunca una constante a mano. */
const APP_VERSION = Constants.expoConfig?.version ?? '';

/** Sangría del separador en filas con tile de 30 (16 + 30 + 12). */
const CON_TILE = 58;

const MATRICULA: Record<string, { titulo: string; sub: string; pie: string }> = {
  none: {
    titulo: 'Matrícula sin cargar',
    sub: 'Cargala para emitir certificados',
    pie: 'Cuando la cargues, la revisa a mano el equipo de HandicApp.',
  },
  pending: {
    titulo: 'Matrícula en revisión',
    sub: 'La revisa a mano el equipo de HandicApp',
    pie: 'Te avisamos cuando quede aprobada.',
  },
  approved: {
    titulo: 'Matrícula aprobada',
    sub: 'Validada a mano por HandicApp',
    pie: 'Te ven como veterinario verificado y podés emitir certificados. Si la cambiás, vuelve a revisión.',
  },
  rejected: {
    titulo: 'Matrícula rechazada',
    sub: 'Revisá los datos y volvé a enviarla',
    pie: 'Corregí el número, la provincia o la foto y enviala de nuevo.',
  },
};

type Fila = {
  seccion: Seccion;
  label: string;
  Icon: LucideIcon;
  color: (c: ThemeColors) => string;
  path: string;
};

/** Secciones del día a día (antes en "Más"). Qué ve cada rol lo decide `lib/menu-rol`. */
const DIA_A_DIA: Fila[] = [
  { seccion: 'supervision', label: 'Supervisión', Icon: ClipboardCheck, color: (c) => c.sys.teal, path: Routes.supervision },
  { seccion: 'eventos', label: 'Eventos', Icon: Activity, color: (c) => c.sys.green, path: Routes.tabsEventos },
  { seccion: 'avisos', label: 'Avisos', Icon: Inbox, color: (c) => c.sys.orange, path: Routes.notificaciones },
  { seccion: 'reproduccion', label: 'Reproducción', Icon: Sprout, color: (c) => c.brand, path: Routes.reproduccion },
  { seccion: 'escanear', label: 'Escanear QR', Icon: QrCode, color: (c) => c.sys.indigo, path: Routes.escanear },
];

/** Gestión (propietario/establecimiento) o Trabajo (veterinario). */
const GESTION: Fila[] = [
  { seccion: 'facturacion', label: 'Facturación', Icon: Receipt, color: (c) => c.sys.green, path: Routes.tabsFacturacion },
  { seccion: 'cuentaCorriente', label: 'Cuenta corriente', Icon: Wallet, color: (c) => c.sys.gray, path: Routes.cuentaCorriente() },
  { seccion: 'contratos', label: 'Contratos', Icon: FilePen, color: (c) => c.sys.orange, path: Routes.contratos },
  { seccion: 'reportes', label: 'Reportes', Icon: ChartColumn, color: (c) => c.sys.purple, path: Routes.reportes },
  { seccion: 'unirme', label: 'Unirme a una caballeriza', Icon: KeyRound, color: (c) => c.sys.orange, path: Routes.unirme },
];

function Tile({ Icon, color }: { Icon: LucideIcon; color: string }) {
  return (
    <IconTile color={color}>
      <Icon size={18} color="#FFFFFF" strokeWidth={2.2} />
    </IconTile>
  );
}

/**
 * Fila de Contratos con "N pendientes" a la derecha. Vive aparte para que la
 * consulta de contratos solo se haga cuando el rol ve la sección.
 */
function FilaContratos({ fila, onPress }: { fila: Fila; onPress: () => void }) {
  const { c } = useTheme();
  const { data } = useContracts();
  const pendientes = (data ?? []).filter((k) => k.status === 'pending').length;
  return (
    <Row
      title={fila.label}
      left={<Tile Icon={fila.Icon} color={fila.color(c)} />}
      value={pendientes ? `${pendientes} pendiente${pendientes === 1 ? '' : 's'}` : undefined}
      chevron
      onPress={onPress}
    />
  );
}

/**
 * Perfil: identidad, cuenta, todo lo que antes estaba en "Más" (con las mismas
 * reglas `puedeVer`), legal, y la salida. Peón y jinete no tienen
 * secciones de gestión en `menu-rol`, así que les queda un perfil simple.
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
    return (
      <Row
        key={f.seccion}
        title={f.label}
        left={<Tile Icon={f.Icon} color={f.color(c)} />}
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

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Perfil" large />

      {/* Identidad → datos personales */}
      <Pressable
        onPress={() => { haptic.selection(); irPerfil('cuenta'); }}
        style={({ pressed }) => [s.identidad, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
        accessibilityLabel={`${user.name}, ver tus datos`}
      >
        <Avatar name={user.name} avatarColor={user.avatar_color} size={60} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={s.nombreFila}>
            <Text style={[ios.title3, s.nombre, { color: c.text }]} numberOfLines={1}>{user.name}</Text>
            {isVetVerified(user) ? <VetVerifiedBadge size="md" /> : null}
          </View>
          <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]} numberOfLines={1}>{user.email}</Text>
        </View>
        <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
      </Pressable>

      {isVet ? (
        <Section header="Matrícula profesional" footer={mat.pie}>
          <Row
            title={mat.titulo}
            subtitle={mat.sub}
            titleStyle={{ fontWeight: '600' }}
            left={(
              <View style={[s.matTile, { backgroundColor: estado === 'approved' ? c.successSoft : estado === 'rejected' ? c.dangerSoft : estado === 'pending' ? c.warningSoft : c.surfaceAlt }]}>
                <BadgeCheck
                  size={24}
                  strokeWidth={2.2}
                  color={estado === 'approved' ? c.success : estado === 'rejected' ? c.danger : estado === 'pending' ? c.warning : c.textMuted}
                />
              </View>
            )}
            onPress={() => irPerfil('matricula')}
          />
          <Row title="Número" value={user.vet_license_number || 'Sin cargar'} chevron onPress={() => irPerfil('matricula')} />
          <Row title="Provincia" value={user.vet_province || 'Sin cargar'} chevron onPress={() => irPerfil('matricula')} />
          <Row title="Foto del carnet" value={user.vet_license_url ? 'Cargada' : 'Sin cargar'} chevron onPress={() => irPerfil('matricula')} />
          <Row title="CUIT" value={user.cuit ? formatearCuit(user.cuit) : 'Sin cargar'} chevron onPress={() => irPerfil('cuit')} />
        </Section>
      ) : null}

      <Section header="Tu cuenta" separatorIndent={CON_TILE}>
        {isVet ? (
          <Row title="Datos personales" left={<Tile Icon={User} color={c.sys.gray} />} chevron onPress={() => irPerfil('cuenta')} />
        ) : null}
        <Row
          title="Teléfono"
          left={<Tile Icon={Phone} color={c.sys.green} />}
          value={user.phone ?? 'Sin cargar'}
          chevron
          onPress={() => irPerfil('contacto')}
        />
        {role === 'propietario' || role === 'establecimiento' ? (
          <Row
            title="CUIT"
            left={<Tile Icon={IdCard} color={c.sys.indigo} />}
            value={user.cuit ? formatearCuit(user.cuit) : 'Sin cargar'}
            chevron
            onPress={() => irPerfil('cuit')}
          />
        ) : null}
        {ve('miPlan') ? (
          <Row title="Mi plan" left={<Tile Icon={Crown} color={c.brand} />} value={planValor} chevron onPress={() => ir(Routes.miPlan)} />
        ) : null}
        {ve('organizacion') ? (
          <Row title="Equipo" left={<Tile Icon={Users} color={c.sys.blue} />} chevron onPress={() => ir(Routes.organizacion)} />
        ) : null}
        <Row title="Notificaciones" left={<Tile Icon={Bell} color={c.sys.red} />} chevron onPress={() => ir(Routes.notificacionesConfig)} />
      </Section>

      {diaADia.length ? (
        <Section header="Día a día" separatorIndent={CON_TILE}>
          {diaADia.map(filaDe)}
        </Section>
      ) : null}

      {gestion.length ? (
        <Section header={isVet ? 'Trabajo' : 'Gestión'} separatorIndent={CON_TILE}>
          {gestion.map(filaDe)}
        </Section>
      ) : null}

      <Section header="Legal" separatorIndent={CON_TILE}>
        <Row
          title="Privacidad"
          left={<Tile Icon={Shield} color={c.sys.gray} />}
          chevron
          onPress={() => ir('/legal?doc=privacidad')}
        />
        <Row
          title="Términos y condiciones"
          left={<Tile Icon={FileText} color={c.sys.gray} />}
          chevron
          onPress={() => ir('/legal?doc=terminos')}
        />
      </Section>

      {/* Al final y sin peso: borrar la cuenta tiene que existir (App Store
          5.1.1), no es una acción que se invite a tocar. */}
      <Section footer="Se borran tus datos para siempre." style={{ marginTop: 32 }}>
        <Row title="Cerrar sesión" destructive onPress={cerrarSesion} />
        <Row title="Borrar cuenta" destructive onPress={() => { haptic.medium(); setEliminarSheet(true); }} />
      </Section>

      {APP_VERSION ? (
        <Text style={[ios.footnote, s.version, { color: c.textFaint }]}>HandicApp {APP_VERSION}</Text>
      ) : null}

      <EliminarCuentaSheet visible={eliminarSheet} onClose={() => setEliminarSheet(false)} />
    </ScrollView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  identidad: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    marginHorizontal: ui.inset, marginTop: 8,
    backgroundColor: c.surface, borderRadius: ui.groupRadius,
    paddingVertical: 14, paddingHorizontal: 16,
  },
  nombreFila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nombre: { fontWeight: '700', flexShrink: 1 },
  matTile: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  version: { textAlign: 'center', marginTop: 20, fontVariant: ['tabular-nums'] },
});
