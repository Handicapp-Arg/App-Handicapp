import { useCallback, useMemo, memo } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  FileText, Receipt, AlertCircle, File, CheckCircle2, XCircle, Home, Trophy,
  Award, Lock, Bell, Stethoscope, UserPlus, CalendarClock, Camera, ClipboardCheck,
  Users, ArrowUp, Check, type LucideIcon,
  Trash2,
} from 'lucide-react-native';
import { Skeleton } from '../../components/Skeleton';
import { useNotifications, type NotificationItem } from '../../lib/notifications';
import { diaISO, hora, rotuloDia } from '../../lib/fechas';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { featureActiva } from '../../lib/features';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { colors } from '../../lib/colors';
import { initialsOf } from '../../lib/avatar-color';
import { space, text, radius, weight, touch } from '../../styles/tokens';
import { usePieConBarra } from '../../lib/barra';
import { entradaLista } from '../../styles/motion';
import { ScreenHeader } from '../../components/ScreenHeader';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { PressableScale } from '../../components/PressableScale';
import { SwipeableRow } from '../../components/SwipeableRow';
import { AppImage } from '../../components/AppImage';
import { useToast } from '../../components/Toast';
import { useAcceptInvitation } from '../../hooks/use-organizations';
import { useAcceptBoardingRequest, useRejectBoardingRequest } from '../../hooks/use-boarding-requests';

/* ─── Medidas propias de la fila (las del mockup aprobado) ─── */
/** Foto o iniciales: la misma medida que el botón cuadrado de los encabezados. */
const AVATAR = 46;
/** Insignia con el ícono del tipo, abajo a la derecha del avatar. */
const INSIGNIA = 22;
/** Anillo que despega la insignia de la foto: del color del fondo de la fila. */
const ANILLO = 2.5;

/**
 * Tono de la insignia según lo que el aviso significa: rojo para lo que está
 * mal (sanidad vencida, disputa, rechazo), verde para lo que se confirma o
 * pide una decisión, dorado para plata. Una fila leída va gris siempre: ya
 * no pide nada.
 */
type Tono = 'danger' | 'brand' | 'gold' | 'neutral';

const TIPO: Record<string, { icon: LucideIcon; tono: Tono }> = {
  event_created:       { icon: FileText,     tono: 'neutral' },
  health_reminder:     { icon: Stethoscope,  tono: 'danger' },
  appointment_reminder:{ icon: CalendarClock, tono: 'brand' },
  billing:             { icon: Receipt,      tono: 'gold' },
  bill_created:        { icon: Receipt,      tono: 'gold' },
  bill_disputed:       { icon: AlertCircle,  tono: 'danger' },
  contract:            { icon: File,         tono: 'neutral' },
  contract_signed:     { icon: CheckCircle2, tono: 'brand' },
  contract_rejected:   { icon: XCircle,      tono: 'danger' },
  invitation_received: { icon: UserPlus,     tono: 'brand' },
  invitation_accepted: { icon: Users,        tono: 'brand' },
  boarding_request:    { icon: Home,         tono: 'brand' },
  boarding_accepted:   { icon: CheckCircle2, tono: 'brand' },
  boarding_rejected:   { icon: XCircle,      tono: 'danger' },
  join_request:        { icon: UserPlus,     tono: 'brand' },
  join_approved:       { icon: Users,        tono: 'brand' },
  join_rejected:       { icon: XCircle,      tono: 'danger' },
  activity_photo:      { icon: Camera,       tono: 'neutral' },
  routine_filled:      { icon: ClipboardCheck, tono: 'neutral' },
  bid_placed:          { icon: Trophy,       tono: 'neutral' },
  auction_won:         { icon: Award,        tono: 'brand' },
  auction_closed:      { icon: Lock,         tono: 'neutral' },
  auction_outbid:      { icon: ArrowUp,      tono: 'danger' },
  default:             { icon: Bell,         tono: 'neutral' },
};

const colorTono = (c: ThemeColors, tono: Tono): string => ({
  danger: c.danger,
  brand: c.brand,
  gold: c.goldText,
  neutral: c.textFaint,
}[tono]);

/** Lo que un aviso puede pedir desde la fila. */
type Accion = 'libreta' | 'agendar' | 'aceptar' | 'rechazar' | 'verSolicitud';

/**
 * Qué botones lleva la fila. Solo los avisos que piden algo y solo mientras
 * están sin leer: una vez resuelto, la fila se apaga y los botones sobran.
 */
function accionesDe(n: NotificationItem): Array<{ accion: Accion; label: string; estilo: 'primario' | 'aceptar' | 'secundario' | 'suave' }> {
  if (n.read) return [];
  if (n.type === 'health_reminder' && n.horse_id) {
    return [
      { accion: 'libreta', label: 'Ver libreta', estilo: 'primario' },
      { accion: 'agendar', label: 'Agendar turno', estilo: 'secundario' },
    ];
  }
  if ((n.type === 'invitation_received' || n.type === 'boarding_request') && n.ref_id) {
    return [
      { accion: 'aceptar', label: 'Aceptar', estilo: 'aceptar' },
      { accion: 'rechazar', label: n.type === 'boarding_request' ? 'Rechazar' : 'Ahora no', estilo: 'suave' },
    ];
  }
  // Aprobar un pedido de ingreso necesita la caballeriza y el rol a asignar,
  // y el aviso no trae ninguno de los dos: se resuelve en Organización.
  if (n.type === 'join_request' && n.ref_id) {
    return [{ accion: 'verSolicitud', label: 'Ver solicitud', estilo: 'primario' }];
  }
  return [];
}

/* ─── Avatar: foto del caballo, iniciales del actor o la cajita del tipo ─── */
function AvatarAviso({ item, c, s }: { item: NotificationItem; c: ThemeColors; s: Styles }) {
  const meta = TIPO[item.type] ?? TIPO.default;
  const Icono = meta.icon;
  // Leída: la insignia se apaga y el anillo toma el fondo plano de la pantalla.
  const insigniaColor = item.read ? c.borderStrong : colorTono(c, meta.tono);
  const anillo = item.read ? c.bg : c.brandSoft;

  if (item.horse?.image_url) {
    return (
      <View style={s.avatarWrap}>
        <AppImage
          source={{ uri: item.horse.image_url }}
          style={[s.avatarFoto, item.read && s.avatarLeido]}
          accessibilityLabel={item.horse.name}
        />
        <View style={[s.insignia, { backgroundColor: insigniaColor, borderColor: anillo }]}>
          <Icono size={12} color={colors.white} strokeWidth={2.4} />
        </View>
      </View>
    );
  }

  if (item.actor) {
    return (
      <View style={s.avatarWrap}>
        <View style={[s.avatarIniciales, item.read && s.avatarInicialesLeido]}>
          <Text style={[s.avatarInicialesTexto, item.read && s.avatarInicialesTextoLeido]}>
            {initialsOf(item.actor.name)}
          </Text>
        </View>
        {!item.read && (
          <View style={[s.insignia, { backgroundColor: insigniaColor, borderColor: anillo }]}>
            <Icono size={12} color={colors.white} strokeWidth={2.4} />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[s.avatarCajita, item.read && s.avatarLeido]}>
      <Icono size={20} color={item.read ? c.textFaint : insigniaColor} strokeWidth={1.9} />
    </View>
  );
}

/**
 * Fila de aviso. La no leída se apoya en un fondo verde suave, lleva el
 * mensaje completo, la hora y —si el aviso pide algo— sus botones. La leída
 * se aplana y se apaga: título y momento, nada más.
 */
const NotifRow = memo(function NotifRow({
  item,
  divisor,
  onPress,
  onMarkRead,
  onRemove,
  onAccion,
  c,
  s,
}: {
  item: NotificationItem;
  /** Hairline arriba: solo entre dos leídas seguidas, como en Mail. */
  divisor: boolean;
  onPress: (n: NotificationItem) => void;
  onMarkRead: (id: string) => void;
  onRemove: (id: string) => void;
  onAccion: (n: NotificationItem, accion: Accion) => void;
  c: ThemeColors;
  s: Styles;
}) {
  // Array estable para el swipe (ver SwipeableRow). Como en Mail: "Leída"
  // solo mientras esté sin leer, y "Borrar" siempre, en rojo y al final.
  const swipe = useMemo(() => [
    ...(item.read ? [] : [{
      label: 'Leída',
      Icon: Check,
      color: c.info,
      onPress: () => onMarkRead(item.id),
      accessibilityLabel: 'Marcar como leída',
    }]),
    {
      label: 'Borrar',
      Icon: Trash2,
      color: c.danger,
      onPress: () => onRemove(item.id),
      accessibilityLabel: 'Borrar el aviso',
    },
  ], [item.read, item.id, c.info, c.danger, onMarkRead, onRemove]);

  const acciones = accionesDe(item);
  const momento = hora(item.updated_at ?? item.created_at);
  // En la leída el momento lleva a quién lo hizo cuando la foto es del caballo
  // (si no, la persona no aparece en ningún lado).
  const momentoLeida = item.read && item.actor && item.horse?.image_url
    ? `${item.actor.name} · ${momento}`
    : momento;

  // Sin `entering` por fila: la FlatList recicla celdas y la animación se
  // volvía a disparar sobre vistas ya vistas. Entra la lista, no cada aviso.
  return (
    <SwipeableRow acciones={swipe}>
      {divisor && <View style={s.divisor} />}
      <PressableScale
        scaleTo={0.98}
        style={[s.fila, item.read ? s.filaLeida : s.filaSinLeer]}
        onPress={() => { haptic.light(); onPress(item); }}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}${item.read ? '' : ', sin leer'}`}
      >
        <AvatarAviso item={item} c={c} s={s} />

        <View style={s.cuerpo}>
          {item.read ? (
            // Leída: mismo contenido, otra cara. Antes se resumía a título y
            // hora y el mensaje "desaparecía" al tocar; en cualquier app la
            // fila leída conserva todo y solo pierde el tinte y el punto.
            <>
              <View style={s.cabecera}>
                <Text style={s.tituloLeido} numberOfLines={2}>{item.title}</Text>
                <Text style={s.momentoLeido}>{momentoLeida}</Text>
              </View>
              {!!item.message && <Text style={s.mensajeLeido}>{item.message}</Text>}
            </>
          ) : (
            <>
              <View style={s.cabecera}>
                <Text style={s.titulo} numberOfLines={2}>{item.title}</Text>
                <Text style={s.momento}>{momento}</Text>
              </View>
              {!!item.message && <Text style={s.mensaje}>{item.message}</Text>}
              {acciones.length > 0 && (
                <View style={s.acciones}>
                  {acciones.map((a) => (
                    <PressableScale
                      key={a.accion}
                      style={[s.boton, s[`boton_${a.estilo}`]]}
                      onPress={() => onAccion(item, a.accion)}
                      accessibilityRole="button"
                      accessibilityLabel={`${a.label}: ${item.title}`}
                    >
                      <Text style={[s.botonTexto, s[`botonTexto_${a.estilo}`]]}>{a.label}</Text>
                    </PressableScale>
                  ))}
                </View>
              )}
            </>
          )}
        </View>

        {!item.read && <View style={s.punto} />}
      </PressableScale>
    </SwipeableRow>
  );
});

/** Fila de la lista: rótulo de día o aviso. */
type ListRow =
  | { kind: 'section'; key: string; label: string }
  | { kind: 'item';    key: string; item: NotificationItem; divisor: boolean };

/* ─── Main ─── */
export default function NotificacionesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const toast = useToast();
  const { notifications, loading, isError, refresh, markAllRead, markOneRead, removeOne } = useNotifications();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const aceptarInvitacion = useAcceptInvitation();
  const aceptarPension = useAcceptBoardingRequest();
  const rechazarPension = useRejectBoardingRequest();

  // El badge del ícono NO se limpia al abrir la pantalla: sigue al total sin
  // leer (efecto en `lib/notifications`) y baja solo cuando algo se marca leído.

  const sinLeer = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const handlePress = useCallback((n: NotificationItem) => {
    if (!n.read) void markOneRead(n.id);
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
  }, [markOneRead, router]);

  const marcarUna = useCallback((id: string) => { void markOneRead(id); }, [markOneRead]);
  const borrarUna = useCallback((id: string) => { haptic.medium(); void removeOne(id); }, [removeOne]);

  /**
   * Resolver el aviso desde la fila. Lo que navega (libreta, turno) se marca
   * leído y se va; lo que decide (aceptar/rechazar) pega al backend, y recién
   * si salió bien se marca leído y avisa con un toast. Si falla, el aviso
   * queda sin leer para poder volver a intentar.
   */
  const ejecutar = useCallback(async (n: NotificationItem, accion: Accion) => {
    haptic.light();
    if (n.type === 'health_reminder' && n.horse_id) {
      void markOneRead(n.id);
      nav.push(router, accion === 'libreta' ? Routes.caballoSanidad(n.horse_id) : Routes.agendaNuevo);
      return;
    }
    if (accion === 'verSolicitud') {
      void markOneRead(n.id);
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
      void markOneRead(n.id);
    } catch {
      haptic.error();
      toast.error('No se pudo resolver el aviso. Probá de nuevo.');
    }
  }, [markOneRead, router, toast, aceptarInvitacion, aceptarPension, rechazarPension]);

  // `rows` se rearmaba en cada render y `data` nuevo obliga a la FlatList a
  // recorrer todas sus celdas: se memoriza contra la lista de avisos.
  // Se agrupa por día (más nuevo primero) en orden cronológico PURO. No se
  // suben las no leídas: al tocar una, se marcaba leída y saltaba más abajo,
  // como si hubiera desaparecido. En cualquier app la fila se queda donde
  // está y solo cambia de cara (de tintada a plana).
  const rows = useMemo<ListRow[]>(() => {
    const ordenados = [...notifications].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at));
    const porDia = new Map<string, NotificationItem[]>();
    for (const n of ordenados) {
      const d = new Date(n.updated_at ?? n.created_at);
      const clave = isNaN(d.getTime()) ? '' : diaISO(d);
      const grupo = porDia.get(clave);
      if (grupo) grupo.push(n); else porDia.set(clave, [n]);
    }
    const out: ListRow[] = [];
    for (const [clave, grupo] of porDia) {
      out.push({ kind: 'section', key: `sec-${clave}`, label: rotuloDia(clave) || 'Antes' });
      grupo.forEach((n, i) => {
        const anterior = grupo[i - 1];
        out.push({ kind: 'item', key: n.id, item: n, divisor: n.read && !!anterior?.read });
      });
    }
    return out;
  }, [notifications]);

  const renderRow = useCallback(({ item: row }: { item: ListRow }) => {
    if (row.kind === 'section') return <Text style={s.rotulo}>{row.label}</Text>;
    return (
      <NotifRow
        item={row.item}
        divisor={row.divisor}
        onPress={handlePress}
        onMarkRead={marcarUna}
        onRemove={borrarUna}
        onAccion={ejecutar}
        c={c}
        s={s}
      />
    );
  }, [s, c, handlePress, marcarUna, borrarUna, ejecutar]);

  // Una sola acción no merece un menú de tres puntos: va como texto en el header.
  const header = (
    <ScreenHeader
      scrollable
      showBack
      backTo={Routes.mas}
      title="Avisos"
      right={sinLeer > 0 ? (
        <PressableScale
          onPress={() => { haptic.medium(); void markAllRead(); }}
          style={s.marcarBtn}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Marcar todos los avisos como leídos"
        >
          <Text style={s.marcarBtnText}>Marcar leídos</Text>
        </PressableScale>
      ) : undefined}
    />
  );

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      {loading && notifications.length === 0 ? (
        <View>
          {header}
          {/* Misma silueta que la lista real: rótulo, dos filas sin leer con
              fondo y tres leídas planas. */}
          <View style={s.lista}>
            <Skeleton width={40} height={12} style={s.rotuloSkeleton} />
            {Array.from({ length: 2 }).map((_, i) => (
              <View key={`u${i}`} style={[s.fila, s.filaSinLeer]}>
                <Skeleton width={AVATAR} height={AVATAR} borderRadius={radius.thumb} />
                <View style={s.cuerpoSkeleton}>
                  <Skeleton width="60%" height={15} />
                  <Skeleton width="90%" height={13} />
                  <Skeleton width="45%" height={13} />
                </View>
              </View>
            ))}
            <Skeleton width={40} height={12} style={s.rotuloSkeleton} />
            {Array.from({ length: 3 }).map((_, i) => (
              <View key={`r${i}`} style={[s.fila, s.filaLeida]}>
                <Skeleton width={AVATAR} height={AVATAR} borderRadius={radius.thumb} />
                <View style={s.cuerpoSkeleton}>
                  <Skeleton width="65%" height={14} />
                  <Skeleton width="25%" height={12} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : isError && notifications.length === 0 ? (
        <View>{header}<ErrorState onRetry={() => refresh()} /></View>
      ) : notifications.length === 0 ? (
        <View>
          {header}
          <EmptyState
            icon="notifications-outline"
            title="Sin avisos"
            message="Cuando haya actividad en tus caballos, aparece acá."
          />
        </View>
      ) : (
        // Entra la lista entera, una vez.
        <Animated.View entering={entradaLista()} style={s.flex}>
          <FlatList
            data={rows}
            keyExtractor={(r) => r.key}
            contentContainerStyle={[s.lista, { paddingBottom: pie }]}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={header}
            refreshControl={
              <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={c.brand} colors={[c.brand]} />
            }
            renderItem={renderRow}
            initialNumToRender={10}
            maxToRenderPerBatch={8}
            windowSize={9}
          />
        </Animated.View>
      )}
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },

  marcarBtn: { minHeight: touch.min, justifyContent: 'center', paddingHorizontal: space[1] },
  marcarBtnText: { fontSize: text.base, fontWeight: weight.semibold, color: c.brand },

  // La lista respira menos que la pantalla (space[2]) porque la fila sin leer
  // ya lleva su propio relleno y así el fondo verde no queda como un chicle
  // angosto en el medio.
  lista: { paddingHorizontal: space[2] },

  rotulo: {
    fontSize: text.xs,
    fontWeight: weight.semibold,
    color: c.textFaint,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingHorizontal: space[2],
    paddingTop: space[5],
    paddingBottom: space[2],
  },
  rotuloSkeleton: { marginHorizontal: space[2], marginTop: space[5], marginBottom: space[2] },

  /* La fila vive directo sobre c.bg; solo la sin leer lleva fondo */
  fila: {
    flexDirection: 'row',
    gap: space[3],
    paddingHorizontal: space[2] + 2,
    borderRadius: radius.lg,
  },
  filaSinLeer: {
    alignItems: 'flex-start',
    paddingVertical: space[3],
    backgroundColor: c.brandSoft,
    marginTop: space[1] + 2,
  },
  filaLeida: {
    alignItems: 'flex-start',
    paddingVertical: space[3],
  },
  divisor: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: c.border,
    // Arranca donde arranca el texto, como los separadores de Mail.
    marginLeft: space[2] + 2 + AVATAR + space[3],
    marginRight: space[2],
  },

  cuerpo: { flex: 1, minWidth: 0 },
  cuerpoSkeleton: { flex: 1, gap: space[1] + 2, paddingTop: space[1] },
  cabecera: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  titulo: {
    flex: 1,
    fontSize: text.base,
    fontWeight: weight.bold,
    color: c.text,
    letterSpacing: -0.2,
  },
  momento: { fontSize: text.xs, color: c.textMuted, flexShrink: 0, fontVariant: ['tabular-nums'] },
  mensaje: {
    fontSize: text.sm,
    color: c.textMuted,
    lineHeight: 20,
    marginTop: space[1] / 2,
  },
  tituloLeido: {
    flex: 1,
    fontSize: text.base,
    fontWeight: weight.medium,
    color: c.textMuted,
    letterSpacing: -0.2,
  },
  momentoLeido: { fontSize: text.xs, color: c.textFaint, flexShrink: 0, fontVariant: ['tabular-nums'] },
  mensajeLeido: {
    fontSize: text.sm,
    color: c.textFaint,
    lineHeight: 20,
    marginTop: space[1] / 2,
  },

  /* Botones de la fila: píldoras bajas, solo donde el aviso pide algo */
  acciones: { flexDirection: 'row', gap: space[2], marginTop: space[2] + 2 },
  boton: {
    height: space[8],
    paddingHorizontal: space[3] + 1,
    borderRadius: radius.full,
    justifyContent: 'center',
  },
  boton_primario: { backgroundColor: c.text },
  boton_aceptar: { backgroundColor: c.brand },
  boton_secundario: { backgroundColor: c.surface },
  boton_suave: { backgroundColor: c.surface },
  botonTexto: { fontSize: text.sm, fontWeight: weight.semibold },
  botonTexto_primario: { color: c.bg },
  botonTexto_aceptar: { color: colors.white },
  botonTexto_secundario: { color: c.text },
  botonTexto_suave: { color: c.textMuted },

  /* Avatar */
  avatarWrap: { width: AVATAR, height: AVATAR, flexShrink: 0 },
  avatarFoto: { width: AVATAR, height: AVATAR, borderRadius: radius.thumb },
  avatarLeido: { opacity: 0.75 },
  avatarIniciales: {
    width: AVATAR, height: AVATAR, borderRadius: radius.thumb,
    backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center',
  },
  avatarInicialesLeido: { backgroundColor: c.surfaceAlt },
  avatarInicialesTexto: { fontSize: text.base, fontWeight: weight.bold, color: c.brand },
  avatarInicialesTextoLeido: { fontSize: text.sm, color: c.textFaint },
  avatarCajita: {
    width: AVATAR, height: AVATAR, borderRadius: radius.thumb,
    backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  insignia: {
    position: 'absolute', right: -(INSIGNIA / 4), bottom: -(INSIGNIA / 4),
    width: INSIGNIA, height: INSIGNIA, borderRadius: radius.full,
    borderWidth: ANILLO,
    alignItems: 'center', justifyContent: 'center',
  },

  punto: {
    width: space[2], height: space[2], borderRadius: radius.full,
    backgroundColor: c.brand, marginTop: space[1] + 2, flexShrink: 0,
  },
});
