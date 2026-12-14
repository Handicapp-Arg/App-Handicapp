import { useCallback, useEffect, useMemo, useRef, useState, memo, startTransition } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, Pressable } from 'react-native';
import { useRouter, useFocusEffect, useNavigation } from 'expo-router';
import {
  FileText, Receipt, AlertCircle, CheckCircle2, XCircle,
  Bell, Stethoscope, UserPlus, CalendarDays, Camera, ListChecks,
  Users, Check, Activity, Trash2, Sprout, type LucideIcon, Inbox } from 'lucide-react-native';
import { Skeleton } from '../components/Skeleton';
import { useNotifications, limpiarTitulo, type Aviso, type NotificationItem } from '../lib/notifications';
import { hora, rotuloDia } from '../lib/fechas';
import { haptic } from '../lib/haptics';
import { Routes, nav } from '../lib/routes';
import { useTheme, type ThemeColors } from '../lib/theme';
import { colors } from '../lib/colors';
import { usePieConBarra } from '../lib/barra';
import { ScreenHeader } from '../components/ScreenHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { SwipeableRow } from '../components/SwipeableRow';
import { useToast } from '../components/Toast';
import { Section, Button, IconTile, ios, ui } from '../components/ui';
import { useAcceptInvitation } from '../hooks/use-organizations';
import { useAuth } from '../lib/auth';
import { pestanasDelRol } from '../lib/pestanas';

/** Tile del tipo de aviso: el mismo de las listas de Hoy y Eventos. */
const TILE = 36;
/** Sangría del separador: hasta el texto (16 + tile + 12). */
const SANGRIA = 16 + TILE + 12;
/**
 * Filas que se dibujan antes de que la pantalla entre (algo más de una
 * pantalla). El resto se monta al terminar la transición: cada fila lleva su
 * deslizable y su ícono, y montar las 50 de una frenaba el toque de la campana.
 */
const PRIMERAS = 12;
/** Dos toques seguidos sobre una fila abren una sola pantalla. */
const ANTIRREBOTE_MS = 700;

/**
 * Tipo de aviso → ícono y color de categoría (los del sistema, como los tiles
 * de evento: Salud rosa, Turno rojo, Actividad verde, Gasto azul, Rutina
 * naranja, Fotos índigo). Lo que salió mal (rechazos, disputas) va en rojo.
 */
type ColorKey = 'pink' | 'red' | 'green' | 'blue' | 'orange' | 'indigo' | 'gray';

const TIPO: Record<string, { icon: LucideIcon; color: ColorKey }> = {
  event_created:       { icon: Activity,     color: 'green' },
  health_reminder:     { icon: Stethoscope,  color: 'pink' },
  appointment_reminder:{ icon: CalendarDays, color: 'red' },
  billing:             { icon: Receipt,      color: 'blue' },
  bill_created:        { icon: Receipt,      color: 'blue' },
  bill_disputed:       { icon: AlertCircle,  color: 'red' },
  contract:            { icon: FileText,     color: 'orange' },
  contract_signed:     { icon: CheckCircle2, color: 'green' },
  contract_rejected:   { icon: XCircle,      color: 'red' },
  invitation_received: { icon: UserPlus,     color: 'blue' },
  invitation_accepted: { icon: Users,        color: 'blue' },
  join_request:        { icon: UserPlus,     color: 'blue' },
  join_approved:       { icon: Users,        color: 'blue' },
  join_rejected:       { icon: XCircle,      color: 'red' },
  activity_photo:      { icon: Camera,       color: 'indigo' },
  routine_filled:      { icon: ListChecks,   color: 'orange' },
  reproduccion:        { icon: Sprout,       color: 'green' },
  default:             { icon: Bell,         color: 'gray' },
};

/**
 * Avisos de funciones apagadas en la v1 (remates y pensión): pueden quedar
 * avisos viejos en el servidor, pero no se muestran.
 */
const TIPOS_OCULTOS = new Set([
  'bid_placed', 'auction_won', 'auction_closed', 'auction_outbid',
  'boarding_request', 'boarding_accepted', 'boarding_rejected',
]);

/** Lo que un aviso puede pedir desde la fila. */
type Accion = 'libreta' | 'agendar' | 'aceptar' | 'rechazar' | 'verSolicitud';
type Estilo = 'primary' | 'secondary' | 'gray';

/**
 * Qué botones lleva la fila. Solo los avisos que piden algo y solo mientras
 * están sin leer: una vez resuelto, los botones sobran.
 */
function accionesDe(n: NotificationItem, tieneAgenda: boolean): Array<{ accion: Accion; label: string; kind: Estilo }> {
  if (n.read) return [];
  if (n.type === 'health_reminder' && n.horse_id) {
    // El peón no tiene Agenda: solo la libreta.
    return [
      { accion: 'libreta', label: 'Ver libreta', kind: 'secondary' },
      ...(tieneAgenda ? [{ accion: 'agendar' as const, label: 'Agendar turno', kind: 'gray' as const }] : []),
    ];
  }
  if (n.type === 'invitation_received' && n.ref_id) {
    return [
      { accion: 'aceptar', label: 'Aceptar', kind: 'primary' },
      { accion: 'rechazar', label: 'Ahora no', kind: 'gray' },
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
 * Texto del aviso sin repetir el caballo (que ya es el título: "Malbec:
 * turno mañana…") y sin el punto doble que deja el "a. m." del backend.
 */
function limpiarTexto(texto: string, caballo?: string | null): string {
  let t = texto.trim();
  if (caballo && t.toLowerCase().startsWith(`${caballo.toLowerCase()}:`)) t = t.slice(caballo.length + 1).trim();
  t = t.replace(/\.{2,}$/, '.');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** "Ahora", "Hace 5 min", "8:00" si es de hoy; "Ayer", "Lunes" o "1 sep" si no. */
function momento(iso: string): string {
  const minutos = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutos < 1) return 'Ahora';
  if (minutos < 60) return `Hace ${minutos} min`;
  const dia = rotuloDia(iso);
  return dia === 'Hoy' ? hora(iso) : dia;
}

/** Cuadrado redondeado de color con el ícono del tipo (como Ajustes de iOS). */
function TileAviso({ tipo, c }: { tipo: string; c: ThemeColors }) {
  const meta = TIPO[tipo] ?? TIPO.default;
  const Icono = meta.icon;
  return (
    <IconTile color={c.sys[meta.color]} size={TILE} radius={Math.round(TILE * 0.28)}>
      <Icono size={19} color={colors.white} strokeWidth={2.4} />
    </IconTile>
  );
}

/** Fila de aviso dentro de la lista agrupada. */
const FilaAviso = memo(function FilaAviso({
  aviso, onPress, onMarkRead, onRemove, onAccion, c, tieneAgenda,
}: {
  aviso: Aviso;
  tieneAgenda: boolean;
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

  const acciones = accionesDe(aviso.sinLeer ? { ...n, read: false } : n, tieneAgenda);
  // Con caballo, el título es el caballo y el texto dice qué pasa
  // ("Malbec · AIE vencida desde el 30 jul."). Sin caballo, el título del aviso.
  const titulo = n.horse?.name ?? limpiarTitulo(n.title);
  const crudo = n.horse ? (n.message || limpiarTitulo(n.title)) : n.message;
  const texto = crudo ? limpiarTexto(crudo, n.horse?.name) : crudo;
  const cuando = momento(n.updated_at ?? n.created_at);

  return (
    <SwipeableRow acciones={swipe}>
      <Pressable
        onPress={() => { haptic.selection(); onPress(aviso); }}
        style={({ pressed }) => [st.fila, { backgroundColor: pressed ? (c.isDark ? c.elevated : c.surfaceAlt) : c.surface }]}
        accessibilityRole="button"
        accessibilityLabel={[aviso.sinLeer ? 'Sin leer' : '', titulo, texto, cuando]
          .filter(Boolean).map((t) => t!.replace(/\.+$/, '')).join('. ')}
      >
        <TileAviso tipo={n.type} c={c} />
        <View style={st.cuerpo}>
          <View style={st.cabecera}>
            <Text
              style={[aviso.sinLeer ? ios.headline : ios.body, { color: c.text, flex: 1 }]}
              numberOfLines={2}
            >
              {titulo}
            </Text>
            <Text style={[ios.subhead, st.cuando, { color: aviso.sinLeer ? c.sys.blue : c.textMuted }]}>{cuando}</Text>
            {aviso.sinLeer ? <View style={[st.punto, { backgroundColor: c.sys.blue }]} /> : null}
          </View>
          {texto ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 1 }]} numberOfLines={2}>{texto}</Text> : null}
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
      </Pressable>
    </SwipeableRow>
  );
}, (a, b) => (
  // `agrupar` arma objetos nuevos en cada cambio de la lista: la fila solo se
  // vuelve a dibujar si cambió SU aviso (no las 50 al marcar una leída).
  a.aviso.item === b.aviso.item && a.aviso.sinLeer === b.aviso.sinLeer
  && a.aviso.ids.length === b.aviso.ids.length && a.c === b.c && a.tieneAgenda === b.tieneAgenda
  && a.onPress === b.onPress && a.onMarkRead === b.onMarkRead
  && a.onRemove === b.onRemove && a.onAccion === b.onAccion
));

/* ─── Pantalla ─── */
export default function NotificacionesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const pie = usePieConBarra();
  const toast = useToast();
  const { avisos: todos, loading, isError, refresh, refreshIfStale, markAllRead, markRead, removeMany } = useNotifications();
  // Sin los avisos de funciones apagadas (remates, pensión).
  const avisos = useMemo(() => todos.filter((a) => !TIPOS_OCULTOS.has(a.item.type)), [todos]);
  // El peón no tiene Agenda: ni "Agendar turno" ni el turno del aviso.
  const tieneAgenda = pestanasDelRol(user?.role).includes('agenda');
  const { c } = useTheme();
  const navigation = useNavigation();
  const aceptarInvitacion = useAcceptInvitation();

  // El badge del ícono NO se limpia al abrir la pantalla: sigue al total sin
  // leer (efecto en `lib/notifications`) y baja solo cuando algo se marca leído.

  // Al abrir (y al volver de un aviso) se muestra lo que ya hay y se pide la
  // lista en segundo plano: nunca se espera a la red para dibujar.
  useFocusEffect(useCallback(() => { refreshIfStale(); }, [refreshIfStale]));

  // Primero lo que entra en pantalla; el resto al terminar de entrar.
  const [completo, setCompleto] = useState(false);
  useEffect(() => {
    const mostrarTodo = () => startTransition(() => setCompleto(true));
    const sub = (navigation as unknown as {
      addListener: (evento: string, cb: (e: { data?: { closing?: boolean } }) => void) => () => void;
    }).addListener('transitionEnd', (e) => { if (!e.data?.closing) mostrarTodo(); });
    // Por si la pantalla se abrió sin transición (link directo, push).
    const t = setTimeout(mostrarTodo, 500);
    return () => { sub(); clearTimeout(t); };
  }, [navigation]);

  const nuevos = useMemo(() => avisos.filter((a) => a.sinLeer), [avisos]);
  const anteriores = useMemo(() => avisos.filter((a) => !a.sinLeer), [avisos]);
  const nuevosVisibles = completo ? nuevos : nuevos.slice(0, PRIMERAS);
  const anterioresVisibles = completo ? anteriores : anteriores.slice(0, Math.max(0, PRIMERAS - nuevos.length));

  /** Marca leído el aviso visible y sus repeticiones escondidas, en un solo pedido. */
  const marcarAviso = useCallback((a: Aviso) => { void markRead(a.ids); }, [markRead]);

  // Un toque doble (o tocar de nuevo porque la pantalla tarda en entrar)
  // apilaba dos veces el destino, y "atrás" mostraba lo mismo.
  const ultimoIr = useRef(0);
  const ir = useCallback((path: string) => {
    const ahora = Date.now();
    if (ahora - ultimoIr.current < ANTIRREBOTE_MS) return;
    ultimoIr.current = ahora;
    nav.push(router, path);
  }, [router]);

  const handlePress = useCallback((a: Aviso) => {
    const n = a.item;
    if (a.sinLeer) marcarAviso(a);
    if (n.type === 'reproduccion' && n.horse_id) {
      // Servicio, control, parto o recordatorio del ciclo: la ficha reproductiva de la yegua.
      ir(Routes.reproduccionCaballo(n.horse_id));
    } else if (n.type === 'appointment_reminder' && n.ref_id && tieneAgenda) {
      ir(Routes.agendaEditar(n.ref_id));
    } else if (['join_request', 'join_approved', 'join_rejected', 'invitation_accepted'].includes(n.type)) {
      ir(Routes.organizacion);
    } else if (n.type === 'invitation_received' && n.ref_id) {
      ir(Routes.invitacion(n.ref_id));
    } else if (n.type === 'contract_signed' || n.type === 'contract_rejected') {
      ir(n.ref_id ? Routes.contrato(n.ref_id) : Routes.contratos);
    } else if ((n.type === 'bill_created' || n.type === 'bill_disputed') && n.ref_id) {
      ir(Routes.factura(n.ref_id));
    } else if (n.horse_id) {
      // Sin pantalla propia (o un turno para quien no tiene Agenda): la ficha del caballo.
      ir(Routes.caballo(n.horse_id));
    } else if (n.event_id) {
      ir(Routes.tabsEventos);
    }
  }, [marcarAviso, ir, tieneAgenda]);

  const borrarAviso = useCallback((a: Aviso) => {
    haptic.medium();
    void removeMany(a.ids);
  }, [removeMany]);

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
      ir(accion === 'agendar' && tieneAgenda ? Routes.agendaNuevoPara(n.horse_id) : Routes.caballoSanidad(n.horse_id));
      return;
    }
    if (accion === 'verSolicitud') {
      marcarAviso(a);
      ir(Routes.organizacion);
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
      }
      haptic.success();
      marcarAviso(a);
    } catch {
      haptic.error();
      toast.error('No se pudo resolver el aviso. Probá de nuevo.');
    }
  }, [marcarAviso, ir, toast, aceptarInvitacion, tieneAgenda]);

  const marcarTodos = useCallback(() => { haptic.success(); void markAllRead(); }, [markAllRead]);

  // El indicador de "tirar para actualizar" solo cuando lo pidió el usuario:
  // los refrescos en segundo plano no mueven la lista.
  const [tirando, setTirando] = useState(false);
  const alTirar = useCallback(() => {
    setTirando(true);
    void refresh().finally(() => setTirando(false));
  }, [refresh]);

  const subtitulo = nuevos.length > 0
    ? (nuevos.length === 1 ? '1 sin leer' : `${nuevos.length} sin leer`)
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
      tieneAgenda={tieneAgenda}
    />
  ));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie, flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={tirando} onRefresh={alTirar} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader title="Avisos" large subtitle={subtitulo} />

      {loading && avisos.length === 0 ? (
        <Section>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={st.fila}>
              <Skeleton width={TILE} height={TILE} borderRadius={Math.round(TILE * 0.28)} />
              <View style={[st.cuerpo, { gap: 6 }]}>
                <Skeleton width="45%" height={16} />
                <Skeleton width="85%" height={14} />
              </View>
            </View>
          ))}
        </Section>
      ) : isError && avisos.length === 0 ? (
        <ErrorState onRetry={() => refresh()} />
      ) : avisos.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Estás al día"
          message={user?.role === 'admin' || user?.role === 'superadmin'
            ? 'Las novedades de tu cuenta aparecen acá.'
            : user?.role === 'peon' || user?.role === 'jinete'
              ? 'Los avisos de tus caballos aparecen acá.'
              : 'Vacunas, turnos y facturas de tus caballos aparecen acá.'}
        />
      ) : (
        <>
          {nuevos.length > 0 ? (
            <Section
              header="Nuevos"
              separatorIndent={SANGRIA}
              headerRight={(
                <Pressable onPress={marcarTodos} hitSlop={10} accessibilityRole="button" accessibilityLabel="Marcar todos como leídos">
                  <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>Marcar leídos</Text>
                </Pressable>
              )}
              footer={anteriores.length === 0 ? PIE : undefined}
            >
              {filas(nuevosVisibles)}
            </Section>
          ) : null}
          {anterioresVisibles.length > 0 ? (
            <Section header="Anteriores" separatorIndent={SANGRIA} footer={PIE}>
              {filas(anterioresVisibles)}
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const PIE = 'Cada caballo tiene un aviso por tema, que se actualiza solo. Deslizá un aviso para marcarlo o borrarlo.';

const st = StyleSheet.create({
  fila: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingVertical: 11, paddingHorizontal: 16, minHeight: ui.rowMinSub,
  },
  cuerpo: { flex: 1, minWidth: 0 },
  cabecera: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  cuando: { fontVariant: ['tabular-nums'], marginTop: 1 },
  punto: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  acciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
