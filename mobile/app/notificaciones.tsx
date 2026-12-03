import { useCallback, useMemo, memo } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import {
  FileText, Receipt, AlertCircle, CheckCircle2, XCircle, Home, Trophy,
  Award, Lock, Bell, Plus, UserPlus, CalendarDays, Camera, ListChecks,
  Users, ArrowUp, Check, Activity, Trash2, type LucideIcon,
} from 'lucide-react-native';
import { Skeleton } from '../components/Skeleton';
import { useNotifications, type NotificationItem } from '../lib/notifications';
import { hora, rotuloDia } from '../lib/fechas';
import { haptic } from '../lib/haptics';
import { Routes, nav } from '../lib/routes';
import { featureActiva } from '../lib/features';
import { useTheme, type ThemeColors } from '../lib/theme';
import { colors } from '../lib/colors';
import { usePieConBarra } from '../lib/barra';
import { ScreenHeader, HeaderButton } from '../components/ScreenHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { SwipeableRow } from '../components/SwipeableRow';
import { AppImage } from '../components/AppImage';
import { Avatar } from '../components/Avatar';
import { useToast } from '../components/Toast';
import { Section, Button, IconTile, ios, ui } from '../components/ui';
import { PressableScale } from '../components/PressableScale';
import { useAcceptInvitation } from '../hooks/use-organizations';
import { useAcceptBoardingRequest, useRejectBoardingRequest } from '../hooks/use-boarding-requests';

/** Foto del caballo / iniciales del actor. */
const AVATAR = 44;
/** Mini-tile con el ícono del tipo, abajo a la derecha del avatar. */
const MINI = 20;

/**
 * Tipo de aviso → ícono y color de categoría (los del sistema, como los tiles
 * de evento: Salud rosa, Turno rojo, Actividad verde, Gasto azul, Rutina
 * naranja, Fotos índigo). Lo que salió mal (rechazos, disputas) va en rojo.
 */
type ColorKey = 'pink' | 'red' | 'green' | 'blue' | 'orange' | 'indigo' | 'gray' | 'purple';

const TIPO: Record<string, { icon: LucideIcon; color: ColorKey }> = {
  event_created:       { icon: Activity,     color: 'green' },
  health_reminder:     { icon: Plus,         color: 'pink' },
  appointment_reminder:{ icon: CalendarDays, color: 'red' },
  billing:             { icon: Receipt,      color: 'blue' },
  bill_created:        { icon: Receipt,      color: 'blue' },
  bill_disputed:       { icon: AlertCircle,  color: 'red' },
  contract:            { icon: FileText,     color: 'orange' },
  contract_signed:     { icon: CheckCircle2, color: 'green' },
  contract_rejected:   { icon: XCircle,      color: 'red' },
  invitation_received: { icon: UserPlus,     color: 'blue' },
  invitation_accepted: { icon: Users,        color: 'blue' },
  boarding_request:    { icon: Home,         color: 'blue' },
  boarding_accepted:   { icon: CheckCircle2, color: 'green' },
  boarding_rejected:   { icon: XCircle,      color: 'red' },
  join_request:        { icon: UserPlus,     color: 'blue' },
  join_approved:       { icon: Users,        color: 'blue' },
  join_rejected:       { icon: XCircle,      color: 'red' },
  activity_photo:      { icon: Camera,       color: 'indigo' },
  routine_filled:      { icon: ListChecks,   color: 'orange' },
  bid_placed:          { icon: Trophy,       color: 'purple' },
  auction_won:         { icon: Award,        color: 'purple' },
  auction_closed:      { icon: Lock,         color: 'gray' },
  auction_outbid:      { icon: ArrowUp,      color: 'red' },
  default:             { icon: Bell,         color: 'gray' },
};

/** Lo que un aviso puede pedir desde la fila. */
type Accion = 'libreta' | 'agendar' | 'aceptar' | 'rechazar' | 'verSolicitud';
type Estilo = 'primary' | 'secondary' | 'gray';

/**
 * Qué botones lleva la fila. Solo los avisos que piden algo y solo mientras
 * están sin leer: una vez resuelto, los botones sobran.
 */
function accionesDe(n: NotificationItem): Array<{ accion: Accion; label: string; kind: Estilo }> {
  if (n.read) return [];
  if (n.type === 'health_reminder' && n.horse_id) {
    return [
      { accion: 'libreta', label: 'Ver libreta', kind: 'secondary' },
      { accion: 'agendar', label: 'Agendar turno', kind: 'gray' },
    ];
  }
  if ((n.type === 'invitation_received' || n.type === 'boarding_request') && n.ref_id) {
    return [
      { accion: 'aceptar', label: 'Aceptar', kind: 'primary' },
      { accion: 'rechazar', label: n.type === 'boarding_request' ? 'Rechazar' : 'Ahora no', kind: 'gray' },
    ];
  }
  // Aprobar un pedido de ingreso necesita la caballeriza y el rol a asignar,
  // y el aviso no trae ninguno de los dos: se resuelve en Organización.
  if (n.type === 'join_request' && n.ref_id) {
    return [{ accion: 'verSolicitud', label: 'Ver solicitud', kind: 'secondary' }];
  }
  return [];
}

/**
 * Un aviso por caballo y por tema (SPEC, decisión 4). El backend todavía
 * puede mandar el mismo recordatorio un día tras otro: en la UI se agrupan por
 * caballo + tipo + registro y se muestra solo el más nuevo. Los avisos sin
 * caballo, o de eventos distintos, no se tocan.
 */
type Aviso = { item: NotificationItem; ids: string[]; sinLeer: boolean };

function agrupar(lista: NotificationItem[]): Aviso[] {
  const ordenados = [...lista].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at));
  const porClave = new Map<string, Aviso>();
  const salida: Aviso[] = [];
  for (const n of ordenados) {
    const clave = n.horse_id
      ? `${n.horse_id}|${n.type}|${n.ref_id ?? ''}|${n.event_id ?? ''}`
      : `id|${n.id}`;
    const previo = porClave.get(clave);
    if (previo) {
      previo.ids.push(n.id);
      if (!n.read) previo.sinLeer = true;
      continue;
    }
    const aviso: Aviso = { item: n, ids: [n.id], sinLeer: !n.read };
    porClave.set(clave, aviso);
    salida.push(aviso);
  }
  return salida;
}

/** "8:00" si es de hoy; "Ayer", "Lunes" o "1 sep" si no. */
function momento(iso: string): string {
  const dia = rotuloDia(iso);
  return dia === 'Hoy' ? hora(iso) : dia;
}

/* ─── Avatar: foto del caballo o iniciales, con el mini-tile del tipo ─── */
function AvatarAviso({ item, c }: { item: NotificationItem; c: ThemeColors }) {
  const meta = TIPO[item.type] ?? TIPO.default;
  const Icono = meta.icon;
  const color = c.sys[meta.color];

  if (!item.horse?.image_url && !item.actor) {
    return (
      <IconTile color={color} size={AVATAR} radius={AVATAR / 2}>
        <Icono size={20} color={colors.white} strokeWidth={2.4} />
      </IconTile>
    );
  }
  return (
    <View style={{ width: AVATAR, height: AVATAR }}>
      {item.horse?.image_url ? (
        <AppImage
          source={{ uri: item.horse.image_url }}
          style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, backgroundColor: c.surfaceAlt }}
          accessibilityLabel={item.horse.name}
        />
      ) : (
        <Avatar name={item.actor?.name} size={AVATAR} />
      )}
      <View style={[st.mini, { backgroundColor: color, borderColor: c.surface }]}>
        <Icono size={11} color={colors.white} strokeWidth={3} />
      </View>
    </View>
  );
}

/** Fila de aviso dentro de la lista agrupada. */
const FilaAviso = memo(function FilaAviso({
  aviso, onPress, onMarkRead, onRemove, onAccion, c,
}: {
  aviso: Aviso;
  onPress: (a: Aviso) => void;
  onMarkRead: (a: Aviso) => void;
  onRemove: (a: Aviso) => void;
  onAccion: (a: Aviso, accion: Accion) => void;
  c: ThemeColors;
}) {
  const n = aviso.item;
  // Como en Mail: "Leído" solo mientras está sin leer; "Eliminar" siempre, al final.
  const swipe = useMemo(() => [
    ...(aviso.sinLeer ? [{
      label: 'Leído',
      Icon: Check,
      color: c.sys.blue,
      onPress: () => onMarkRead(aviso),
      accessibilityLabel: 'Marcar como leído',
    }] : []),
    {
      label: 'Eliminar',
      Icon: Trash2,
      color: c.sys.red,
      onPress: () => onRemove(aviso),
      accessibilityLabel: 'Eliminar el aviso',
    },
  ], [aviso, c.sys.blue, c.sys.red, onMarkRead, onRemove]);

  const acciones = accionesDe(aviso.sinLeer ? { ...n, read: false } : n);
  // Con caballo, el título es el caballo y el texto dice qué pasa
  // ("Malbec · AIE vencida desde el 30 jul."). Sin caballo, el título del aviso.
  const titulo = n.horse?.name ?? n.title;
  const texto = n.horse ? (n.message || n.title) : n.message;

  return (
    <SwipeableRow acciones={swipe}>
      <PressableScale
        scaleTo={0.99}
        onPress={() => { haptic.selection(); onPress(aviso); }}
        style={[st.fila, { backgroundColor: c.surface }]}
        accessibilityRole="button"
        accessibilityLabel={`${titulo}. ${texto ?? ''}${aviso.sinLeer ? ', sin leer' : ''}`}
      >
        <View style={st.puntoHueco}>
          {aviso.sinLeer ? <View style={[st.punto, { backgroundColor: c.brand }]} /> : null}
        </View>
        <AvatarAviso item={n} c={c} />
        <View style={st.cuerpo}>
          <View style={st.cabecera}>
            <Text style={[ios.headline, { color: c.text, flex: 1 }]} numberOfLines={1}>{titulo}</Text>
            <Text style={[ios.subhead, { color: c.textMuted, fontVariant: ['tabular-nums'] }]}>{momento(n.updated_at ?? n.created_at)}</Text>
          </View>
          {texto ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 1 }]} numberOfLines={3}>{texto}</Text> : null}
          {acciones.length > 0 ? (
            <View style={st.acciones}>
              {acciones.map((a) => (
                <Button
                  key={a.accion}
                  small
                  kind={a.kind}
                  title={a.label}
                  onPress={() => onAccion(aviso, a.accion)}
                  accessibilityLabel={`${a.label}: ${titulo}`}
                />
              ))}
            </View>
          ) : null}
        </View>
      </PressableScale>
    </SwipeableRow>
  );
});

/* ─── Pantalla ─── */
export default function NotificacionesScreen() {
  const router = useRouter();
  const pie = usePieConBarra();
  const toast = useToast();
  const { notifications, loading, isError, refresh, markAllRead, markOneRead, removeOne } = useNotifications();
  const { c } = useTheme();
  const aceptarInvitacion = useAcceptInvitation();
  const aceptarPension = useAcceptBoardingRequest();
  const rechazarPension = useRejectBoardingRequest();

  // El badge del ícono NO se limpia al abrir la pantalla: sigue al total sin
  // leer (efecto en `lib/notifications`) y baja solo cuando algo se marca leído.

  const avisos = useMemo(() => agrupar(notifications), [notifications]);
  const nuevos = useMemo(() => avisos.filter((a) => a.sinLeer), [avisos]);
  const anteriores = useMemo(() => avisos.filter((a) => !a.sinLeer), [avisos]);

  /** Marca leído el aviso visible y sus repeticiones escondidas. */
  const marcarAviso = useCallback((a: Aviso) => {
    const pendientes = notifications.filter((n) => a.ids.includes(n.id) && !n.read);
    for (const n of pendientes) void markOneRead(n.id);
  }, [notifications, markOneRead]);

  const handlePress = useCallback((a: Aviso) => {
    const n = a.item;
    if (a.sinLeer) marcarAviso(a);
    // Remates y solicitudes están "próximamente": con el flag apagado el
    // aviso no lleva a ninguna parte (se queda marcado como leído).
    if (['bid_placed', 'auction_won', 'auction_closed', 'auction_outbid'].includes(n.type)) {
      if (featureActiva('remates')) nav.push(router, Routes.remates);
    } else if (n.type === 'boarding_request') {
      if (featureActiva('solicitudes')) nav.push(router, Routes.solicitudes);
    } else if (n.type === 'appointment_reminder' && n.ref_id) {
      nav.push(router, Routes.agendaEditar(n.ref_id));
    } else if (['join_request', 'join_approved', 'join_rejected', 'invitation_accepted'].includes(n.type)) {
      nav.push(router, Routes.organizacion);
    } else if (n.type === 'invitation_received' && n.ref_id) {
      nav.push(router, Routes.invitacion(n.ref_id));
    } else if (n.type === 'contract_signed' || n.type === 'contract_rejected') {
      nav.push(router, n.ref_id ? Routes.contrato(n.ref_id) : Routes.contratos);
    } else if ((n.type === 'bill_created' || n.type === 'bill_disputed') && n.ref_id) {
      nav.push(router, Routes.factura(n.ref_id));
    } else if (n.horse_id) {
      nav.push(router, Routes.caballo(n.horse_id));
    } else if (n.event_id) {
      nav.push(router, Routes.tabsEventos);
    }
  }, [marcarAviso, router]);

  const borrarAviso = useCallback((a: Aviso) => {
    haptic.medium();
    for (const id of a.ids) void removeOne(id);
  }, [removeOne]);

  /**
   * Resolver el aviso desde la fila. Lo que navega (libreta, turno) se marca
   * leído y se va; lo que decide (aceptar/rechazar) pega al backend, y recién
   * si salió bien se marca leído y avisa con un toast. Si falla, el aviso
   * queda sin leer para poder volver a intentar.
   */
  const ejecutar = useCallback(async (a: Aviso, accion: Accion) => {
    const n = a.item;
    if (n.type === 'health_reminder' && n.horse_id) {
      marcarAviso(a);
      nav.push(router, accion === 'libreta' ? Routes.caballoSanidad(n.horse_id) : Routes.agendaNuevo);
      return;
    }
    if (accion === 'verSolicitud') {
      marcarAviso(a);
      nav.push(router, Routes.organizacion);
      return;
    }
    if (!n.ref_id) return;
    try {
      if (n.type === 'invitation_received') {
        // "Ahora no" no rechaza nada: la invitación sigue viva en su link.
        if (accion === 'aceptar') {
          await aceptarInvitacion.mutateAsync(n.ref_id);
          toast.success('Te sumaste a la caballeriza');
        }
      } else if (n.type === 'boarding_request') {
        if (accion === 'aceptar') {
          await aceptarPension.mutateAsync(n.ref_id);
          toast.success('Solicitud aceptada');
        } else {
          await rechazarPension.mutateAsync(n.ref_id);
          toast.info('Solicitud rechazada');
        }
      }
      haptic.success();
      marcarAviso(a);
    } catch {
      haptic.error();
      toast.error('No se pudo resolver el aviso. Probá de nuevo.');
    }
  }, [marcarAviso, router, toast, aceptarInvitacion, aceptarPension, rechazarPension]);

  const marcarTodos = useCallback(() => { haptic.success(); void markAllRead(); }, [markAllRead]);
  const derecha = useMemo(
    () => (nuevos.length > 0 ? <HeaderButton label="Marcar leídos" onPress={marcarTodos} /> : undefined),
    [nuevos.length, marcarTodos],
  );

  const subtitulo = nuevos.length > 0
    ? `${nuevos.length} sin leer`
    : avisos.length > 0 ? 'Todo leído' : undefined;

  const filas = (lista: Aviso[]) => lista.map((a) => (
    <FilaAviso
      key={a.item.id}
      aviso={a}
      onPress={handlePress}
      onMarkRead={marcarAviso}
      onRemove={borrarAviso}
      onAccion={ejecutar}
      c={c}
    />
  ));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie, flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={loading && notifications.length > 0} onRefresh={refresh} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader title="Avisos" large backTo={Routes.mas} subtitle={subtitulo} right={derecha} />

      {loading && notifications.length === 0 ? (
        <View style={[st.esqueleto, { backgroundColor: c.surface }]}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={st.fila}>
              <View style={st.puntoHueco} />
              <Skeleton width={AVATAR} height={AVATAR} borderRadius={AVATAR / 2} />
              <View style={[st.cuerpo, { gap: 6 }]}>
                <Skeleton width="45%" height={16} />
                <Skeleton width="85%" height={14} />
              </View>
            </View>
          ))}
        </View>
      ) : isError && notifications.length === 0 ? (
        <ErrorState onRetry={() => refresh()} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon="notifications-outline"
          title="Sin avisos"
          message="Cuando haya algo de tus caballos, aparece acá."
        />
      ) : (
        <>
          {nuevos.length > 0 ? (
            <Section header="Nuevos" separatorIndent={84}>{filas(nuevos)}</Section>
          ) : null}
          {anteriores.length > 0 ? (
            <Section
              header="Anteriores"
              separatorIndent={84}
              footer="Cada caballo tiene un aviso por tema, que se actualiza solo."
            >
              {filas(anteriores)}
            </Section>
          ) : (
            <Text style={[ios.footnote, st.pie, { color: c.textMuted }]}>
              Cada caballo tiene un aviso por tema, que se actualiza solo.
            </Text>
          )}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  fila: {
    flexDirection: 'row', alignItems: 'flex-start',
    paddingVertical: 11, paddingRight: 16, minHeight: ui.rowMinSub,
  },
  // Canaleta del punto de "sin leer": 28 px, el avatar arranca siempre igual.
  puntoHueco: { width: 28, alignItems: 'center', paddingTop: 18 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  cuerpo: { flex: 1, minWidth: 0, marginLeft: 12 },
  cabecera: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  mini: {
    position: 'absolute', right: -4, bottom: -4,
    width: MINI + 4, height: MINI + 4, borderRadius: 8, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  esqueleto: { marginHorizontal: ui.inset, marginTop: 20, borderRadius: ui.groupRadius, overflow: 'hidden' },
  pie: { paddingHorizontal: 20 + ui.inset, marginTop: 8 },
});
