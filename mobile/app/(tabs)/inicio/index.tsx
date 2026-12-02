import { useMemo, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, FileText, Check, Syringe } from 'lucide-react-native';
import Animated from 'react-native-reanimated';

import { useAuth } from '../../../lib/auth';
import { useHoy } from '../../../hooks/use-dashboard';
import { APPOINTMENT_TYPES } from '../../../hooks/use-agenda';
import { useNotifications } from '../../../lib/notifications';
import { Routes, nav } from '../../../lib/routes';
import { haptic } from '../../../lib/haptics';
import { colors } from '../../../lib/colors';
import { diaLargo, hora, vence } from '../../../lib/fechas';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { space, text, radius, weight, shadow } from '../../../styles/tokens';
import { usePieConBarra } from '../../../lib/barra';
import { entradaFila } from '../../../styles/motion';
import { AppImage } from '../../../components/AppImage';
import { PressableScale } from '../../../components/PressableScale';
import { Skeleton } from '../../../components/Skeleton';
import { ErrorState } from '../../../components/ErrorState';
import { FilaSupervision, FILA_SUPERVISION_SANGRIA } from '../../../components/FilaSupervision';
import type {
  Hoy, HoyAtencion, HoyAtencionFila, HoyTurno,
  HoyBloqueSupervision, HoyBloqueVencimientos,
} from '../../../../packages/shared/src';

/**
 * HOY — la primera pantalla de la familia de gestión (docs/adr/0001).
 *
 * Responde "¿hay algo que atender con mis caballos?" en tres segundos. Es un
 * estado, no una lista: tres bloques como máximo —Atención, Hoy en agenda y
 * el bloque del rol— y nada más. El muro quedó fuera a propósito.
 *
 * Todo sale de `GET /dashboard/hoy`: el backend decide qué es urgente, qué
 * falta cargar y qué bloque le toca a cada rol, así móvil y web muestran
 * exactamente lo mismo. Acá no se calcula nada, solo se dibuja.
 *
 * La ruta sigue llamándose `inicio` (renombrarla tocaría todo lo que navega
 * ahí); lo que el usuario ve es "Hoy".
 */

/** Filas con nombre de Atención: hasta tres, el resto contado (regla del ADR). */
const MAX_FILAS_ATENCION = 3;
/** Filas del feed dentro del bloque de Supervisión; el resto vive en "Ver todo". */
const MAX_FEED_HOY = 5;

// ─── Cabecera de bloque ──────────────────────────────────────────────────────

/** Título de bloque con un link opcional a la derecha ("Ver agenda", "Ver todo"). */
function CabeceraBloque({ titulo, link, onLink, s }: {
  titulo: string; link?: string; onLink?: () => void; s: Styles;
}) {
  return (
    <View style={s.cabecera}>
      <Text style={s.cabeceraTitulo} accessibilityRole="header">{titulo}</Text>
      {link && onLink ? (
        <PressableScale
          onPress={() => { haptic.selection(); onLink(); }}
          hitSlop={8}
          accessibilityRole="link"
          accessibilityLabel={link}
        >
          <Text style={s.cabeceraLink}>{link}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

// ─── Atención ────────────────────────────────────────────────────────────────

/**
 * Chip sobre la tarjeta invertida. El "velado" no usa un rgba literal: apila un
 * velo del color del fondo con opacidad, así funciona igual en claro y oscuro
 * (donde la tarjeta invertida pasa a ser crema sobre negro).
 */
function ChipInverso({ label, solido, s }: { label: string; solido: boolean; s: Styles }) {
  return (
    <View style={[s.chipInv, solido && s.chipInvSolido]}>
      {!solido && <View style={[StyleSheet.absoluteFill, s.velo]} />}
      <Text style={[s.chipInvText, solido && s.chipInvTextSolido]}>{label}</Text>
    </View>
  );
}

function FilaAtencion({ fila, onPress, c, s }: {
  fila: HoyAtencionFila; onPress: () => void; c: ThemeColors; s: Styles;
}) {
  // La vacuna vencida es la urgencia real y lleva el chip sólido; la factura
  // es un pendiente administrativo y va con el chip velado.
  const esVacuna = fila.kind === 'vacuna';
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => { haptic.selection(); onPress(); }}
      style={s.pendienteFila}
      accessibilityRole="button"
      accessibilityLabel={`${fila.titulo}. ${fila.detalle}`}
    >
      {fila.photo_url ? (
        <AppImage source={{ uri: fila.photo_url }} style={s.pendienteThumb} contentFit="cover" />
      ) : (
        <View style={[s.pendienteThumb, s.pendienteThumbVacio]}>
          <View style={[StyleSheet.absoluteFill, s.velo]} />
          {esVacuna
            ? <Syringe size={20} color={c.bg} strokeWidth={1.9} />
            : <FileText size={20} color={c.bg} strokeWidth={1.9} />}
        </View>
      )}
      <View style={s.pendienteTexto}>
        <Text style={s.pendienteTitulo} numberOfLines={1}>{fila.titulo}</Text>
        {!!fila.detalle && <Text style={s.pendienteDetalle} numberOfLines={1}>{fila.detalle}</Text>}
      </View>
      <ChipInverso label={esVacuna ? 'Resolver' : 'Ver'} solido={esVacuna} s={s} />
    </PressableScale>
  );
}

function TarjetaAtencion({ atencion, c, s }: { atencion: HoyAtencion; c: ThemeColors; s: Styles }) {
  const router = useRouter();
  const filas = atencion.filas.slice(0, MAX_FILAS_ATENCION);
  const total = filas.length + atencion.mas;

  const abrir = (fila: HoyAtencionFila) => {
    if (fila.kind === 'factura' && fila.bill_id) nav.push(router, Routes.factura(fila.bill_id));
    else if (fila.horse_id) nav.push(router, Routes.caballoSanidad(fila.horse_id));
  };

  return (
    <View style={s.pendientes}>
      <View style={s.pendientesHead}>
        <View style={s.puntoAlerta} />
        <Text style={s.pendientesHeadText}>
          {total === 1 ? '1 cosa para resolver' : `${total} cosas para resolver`}
        </Text>
      </View>

      {filas.map((fila, i) => (
        <View key={fila.id}>
          {i > 0 && <View style={s.divisorInv} />}
          <FilaAtencion fila={fila} onPress={() => abrir(fila)} c={c} s={s} />
        </View>
      ))}

      {/* La fila contada: abre el listado ya filtrado por "necesita atención". */}
      {atencion.mas > 0 && (
        <>
          <View style={s.divisorInv} />
          <PressableScale
            scaleTo={0.98}
            onPress={() => { haptic.selection(); nav.push(router, Routes.caballosAtencion); }}
            style={s.masFila}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${atencion.mas} más en el listado de caballos`}
          >
            <Text style={s.masTexto}>y {atencion.mas} más</Text>
            <ChevronRight size={17} color={c.textFaint} strokeWidth={2.3} />
          </PressableScale>
        </>
      )}
    </View>
  );
}

/**
 * "Sin cargar" va aparte y en gris: es información que falta, no una alarma
 * (ADR 0001). Por eso no entra a la tarjeta invertida —que es la de lo que
 * está mal— y usa el ámbar apagado del chip `sin_datos` del listado.
 */
function LineaSinCargar({ cantidad, s, c }: { cantidad: number; s: Styles; c: ThemeColors }) {
  const router = useRouter();
  const texto = cantidad === 1
    ? 'Faltan vacunas por cargar en 1 caballo'
    : `Faltan vacunas por cargar en ${cantidad} caballos`;
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => { haptic.selection(); nav.push(router, Routes.caballosSinCargar); }}
      style={s.sinCargar}
      accessibilityRole="button"
      accessibilityLabel={texto}
    >
      <Text style={s.sinCargarTexto} numberOfLines={1}>{texto}</Text>
      <ChevronRight size={16} color={c.textFaint} strokeWidth={2.3} />
    </PressableScale>
  );
}

/**
 * Cuando no hay nada que atender NO va un estado vacío. Un vacío dice "acá
 * falta algo"; acá no falta nada: está todo al día, que es la mejor noticia
 * que puede dar la app. Por eso es una tarjeta afirmativa y no un ícono gris.
 */
function TarjetaAlDia({ c, s }: { c: ThemeColors; s: Styles }) {
  return (
    <View style={s.alDia}>
      <View style={s.alDiaIcono}>
        <Check size={22} color={c.brand} strokeWidth={2.4} />
      </View>
      <Text style={s.alDiaTitulo}>Está todo al día</Text>
      <Text style={s.alDiaTexto}>Sin vacunas vencidas ni facturas pendientes.</Text>
    </View>
  );
}

function BloqueAtencion({ atencion, c, s }: { atencion: HoyAtencion; c: ThemeColors; s: Styles }) {
  const hayFilas = atencion.filas.length > 0 || atencion.mas > 0;
  const haySinCargar = atencion.sin_cargar_caballos > 0;
  return (
    <View style={s.bloque}>
      {hayFilas ? (
        <TarjetaAtencion atencion={atencion} c={c} s={s} />
      ) : !haySinCargar ? (
        <TarjetaAlDia c={c} s={s} />
      ) : null}
      {haySinCargar && <LineaSinCargar cantidad={atencion.sin_cargar_caballos} s={s} c={c} />}
    </View>
  );
}

// ─── Hoy en agenda ───────────────────────────────────────────────────────────

function FilaTurno({ turno, esVeterinario, onPress, c, s }: {
  turno: HoyTurno; esVeterinario: boolean; onPress: () => void; c: ThemeColors; s: Styles;
}) {
  const tipo = (APPOINTMENT_TYPES[turno.type] ?? APPOINTMENT_TYPES.otro).label;
  // El título lo escribe el usuario; si está vacío, alcanza con el tipo.
  const titulo = turno.title?.trim() || tipo;
  const quien = [turno.horse_name, turno.professional].filter(Boolean).join(' · ');
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => { haptic.selection(); onPress(); }}
      style={[s.turno, turno.completed && s.turnoHecho]}
      accessibilityRole="button"
      accessibilityLabel={`${hora(turno.scheduled_at)}, ${titulo}, ${quien}${turno.completed ? ', completado' : ''}`}
    >
      <Text style={s.turnoHora}>{hora(turno.scheduled_at)}</Text>
      <View style={s.turnoTexto}>
        <Text style={[s.turnoTitulo, turno.completed && s.turnoTituloHecho]} numberOfLines={1}>{titulo}</Text>
        <View style={s.turnoMeta}>
          <Text style={s.turnoBajada} numberOfLines={1}>{quien}</Text>
          {/* El veterinario atiende en varias caballerizas: le decimos en cuál. */}
          {esVeterinario && turno.caballeriza ? (
            <View style={s.chipCaballeriza}>
              <Text style={s.chipCaballerizaTexto} numberOfLines={1}>{turno.caballeriza}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {turno.completed
        ? <Check size={18} color={c.brand} strokeWidth={2.4} />
        : <ChevronRight size={17} color={c.textFaint} strokeWidth={2.3} />}
    </PressableScale>
  );
}

function BloqueAgenda({ turnos, esVeterinario, c, s }: {
  turnos: HoyTurno[]; esVeterinario: boolean; c: ThemeColors; s: Styles;
}) {
  const router = useRouter();
  return (
    <View style={s.bloque}>
      <CabeceraBloque
        titulo="Hoy en agenda"
        link="Ver agenda"
        onLink={() => nav.push(router, Routes.tabsAgenda)}
        s={s}
      />
      {turnos.length === 0 ? (
        <View style={s.vacio}>
          <Text style={s.vacioTexto}>Sin turnos hoy</Text>
          <PressableScale
            onPress={() => { haptic.selection(); nav.push(router, Routes.agendaNuevo); }}
            hitSlop={8}
            accessibilityRole="link"
            accessibilityLabel="Agendar un turno"
          >
            <Text style={s.cabeceraLink}>Agendar</Text>
          </PressableScale>
        </View>
      ) : (
        turnos.map((turno, i) => (
          <View key={turno.id}>
            {i > 0 && <View style={s.divisor} />}
            <FilaTurno
              turno={turno}
              esVeterinario={esVeterinario}
              // Cada fila abre su turno (también los completados: se pueden
              // revisar o corregir), igual que desde la pestaña Agenda.
              onPress={() => nav.push(router, Routes.agendaEditar(turno.id))}
              c={c}
              s={s}
            />
          </View>
        ))
      )}
    </View>
  );
}

// ─── Bloques del rol ─────────────────────────────────────────────────────────

function BloqueSupervision({ bloque, s }: { bloque: HoyBloqueSupervision; s: Styles }) {
  const router = useRouter();
  const feed = bloque.feed.slice(0, MAX_FEED_HOY);
  const contadores = [
    bloque.activity_today === 1 ? '1 actividad hoy' : `${bloque.activity_today} actividades hoy`,
    bloque.alerts_count === 1 ? '1 aviso' : `${bloque.alerts_count} avisos`,
  ].join(' · ');
  return (
    <View style={s.bloque}>
      <CabeceraBloque
        titulo="Supervisión"
        link="Ver todo"
        onLink={() => nav.push(router, Routes.supervision)}
        s={s}
      />
      <Text style={[s.contadores, bloque.alerts_count > 0 && s.contadoresAlerta]}>{contadores}</Text>
      {feed.length === 0 ? (
        <View style={s.vacio}>
          <Text style={s.vacioTexto}>Sin actividad todavía</Text>
        </View>
      ) : (
        feed.map((item, i) => (
          <View key={`${item.horse_id}-${item.at}-${i}`}>
            {i > 0 && <View style={s.divisorFeed} />}
            <FilaSupervision item={item} onPress={() => { haptic.light(); nav.push(router, Routes.caballo(item.horse_id)); }} />
          </View>
        ))
      )}
    </View>
  );
}

function BloqueVencimientos({ bloque, c, s }: { bloque: HoyBloqueVencimientos; c: ThemeColors; s: Styles }) {
  const router = useRouter();
  return (
    <View style={s.bloque}>
      <CabeceraBloque titulo="Vencimientos próximos" s={s} />
      {bloque.items.length === 0 ? (
        <View style={s.vacio}>
          <Text style={s.vacioTexto}>Nada vence en los próximos 15 días</Text>
        </View>
      ) : (
        bloque.items.map((item, i) => (
          <View key={`${item.horse_id}-${item.name}-${item.next_due}`}>
            {i > 0 && <View style={s.divisor} />}
            <PressableScale
              scaleTo={0.98}
              onPress={() => { haptic.selection(); nav.push(router, Routes.caballoSanidad(item.horse_id)); }}
              style={s.vencimiento}
              accessibilityRole="button"
              accessibilityLabel={`${item.horse_name}, ${item.name}, ${vence(item.next_due)}`}
            >
              {item.photo_url ? (
                <AppImage source={{ uri: item.photo_url }} style={s.vencimientoThumb} contentFit="cover" />
              ) : (
                <View style={[s.vencimientoThumb, s.vencimientoThumbVacio]}>
                  <Syringe size={18} color={c.goldText} strokeWidth={1.9} />
                </View>
              )}
              <View style={s.turnoTexto}>
                <Text style={s.turnoTitulo} numberOfLines={1}>{item.horse_name}</Text>
                <Text style={s.turnoBajada} numberOfLines={1}>{item.name} · {vence(item.next_due).toLowerCase()}</Text>
              </View>
              <ChevronRight size={17} color={c.textFaint} strokeWidth={2.3} />
            </PressableScale>
          </View>
        ))
      )}
    </View>
  );
}

function BloqueRol({ bloque, c, s }: { bloque: Hoy['bloque']; c: ThemeColors; s: Styles }) {
  if (!bloque) return null;
  if (bloque.tipo === 'supervision') return <BloqueSupervision bloque={bloque} s={s} />;
  return <BloqueVencimientos bloque={bloque} c={c} s={s} />;
}

// ─── Esqueleto ───────────────────────────────────────────────────────────────

/**
 * Misma silueta que el contenido real (tarjeta oscura alta + cabecera y filas
 * de agenda): si el esqueleto tuviera otra forma, al llegar los datos saltaría
 * todo de lugar.
 */
function HoySkeleton({ s }: { s: Styles }) {
  return (
    <View>
      <View style={s.bloque}>
        <Skeleton height={168} borderRadius={radius.sheet} />
      </View>
      <View style={s.bloque}>
        <Skeleton width={140} height={20} borderRadius={radius.sm} style={s.skeletonCabecera} />
        <Skeleton height={56} borderRadius={radius.md} />
        <Skeleton height={56} borderRadius={radius.md} style={s.skeletonFila} />
      </View>
    </View>
  );
}

// ─── Pantalla ────────────────────────────────────────────────────────────────

export default function HoyTab() {
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const router = useRouter();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { user } = useAuth();
  const { unread } = useNotifications();
  const hoy = useHoy();

  const nombre = (user?.name ?? '').split(' ')[0] || 'Hola';
  const fecha = diaLargo(new Date().toISOString());

  const refrescar = useCallback(() => { void hoy.refetch(); }, [hoy.refetch]);

  const data = hoy.data;
  // El encargado abre la app para supervisar: su bloque va arriba de todo
  // (ADR 0001). Para el establecimiento es el tercero, después de la agenda.
  const rolArriba = data?.role === 'encargado';
  const esVeterinario = data?.role === 'veterinario';

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={hoy.isRefetching} onRefresh={refrescar} tintColor={c.brand} />
        }
      >
        {/* Encabezado propio de índice de pestaña: título grande + botón
            cuadrado negro al costado (regla de encabezados). */}
        <View style={s.saludo}>
          <View style={s.saludoTexto}>
            <Text style={s.saludoFecha}>{fecha}</Text>
            <Text style={s.saludoHola}>Hola, {nombre}</Text>
          </View>
          <PressableScale
            onPress={() => { haptic.selection(); nav.push(router, Routes.notificaciones); }}
            style={s.campana}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Avisos, ${unread} sin leer` : 'Avisos'}
          >
            <Bell size={21} color={c.text} strokeWidth={1.9} />
            {/* Número y no solo un punto: desde Hoy se sabe cuántos hay antes
                de entrar. Es el mismo total que el ícono de la app y Más. */}
            {unread > 0 && (
              <View style={s.campanaContador}>
                <Text style={s.campanaContadorTexto}>{unread > 9 ? '9+' : unread}</Text>
              </View>
            )}
          </PressableScale>
        </View>

        {hoy.isLoading ? (
          <HoySkeleton s={s} />
        ) : !data ? (
          <ErrorState onRetry={refrescar} />
        ) : (
          /* Bloques fijos (no es una lista virtualizada): `entradaFila` está
             permitido y son tres como máximo, así que no compite con la
             transición. Las filas de adentro van quietas, como en la ficha. */
          <>
            {rolArriba && (
              <Animated.View entering={entradaFila(0)}>
                <BloqueRol bloque={data.bloque} c={c} s={s} />
              </Animated.View>
            )}
            <Animated.View entering={entradaFila(rolArriba ? 1 : 0)}>
              <BloqueAtencion atencion={data.atencion} c={c} s={s} />
            </Animated.View>
            <Animated.View entering={entradaFila(rolArriba ? 2 : 1)}>
              <BloqueAgenda turnos={data.agenda_hoy} esVeterinario={esVeterinario} c={c} s={s} />
            </Animated.View>
            {!rolArriba && data.bloque && (
              <Animated.View entering={entradaFila(2)}>
                <BloqueRol bloque={data.bloque} c={c} s={s} />
              </Animated.View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  bloque: { paddingHorizontal: space[4], paddingTop: space[5] },

  // --- Cabecera de bloque ---------------------------------------------------
  cabecera: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    marginBottom: space[2],
  },
  cabeceraTitulo: { fontSize: text.lg, fontWeight: weight.bold, color: c.text, letterSpacing: -0.5 },
  cabeceraLink: { fontSize: text.sm, fontWeight: weight.semibold, color: c.brand },
  vacio: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  vacioTexto: { fontSize: text.base, color: c.textMuted },
  divisor: { height: 1, backgroundColor: c.border, marginLeft: space[12] + space[2] },
  divisorFeed: { height: 1, backgroundColor: c.border, marginLeft: FILA_SUPERVISION_SANGRIA },
  contadores: { fontSize: text.sm, color: c.textMuted, marginBottom: space[1] },
  contadoresAlerta: { color: c.danger },
  skeletonCabecera: { marginBottom: space[3] },
  skeletonFila: { marginTop: space[2] },

  // --- Todo al día ----------------------------------------------------------
  alDia: {
    backgroundColor: c.surface,
    borderRadius: radius.card,
    padding: space[5],
    alignItems: 'center',
    ...(c.isDark ? {} : shadow.md),
  },
  alDiaIcono: {
    width: 52, height: 52, borderRadius: radius.full,
    backgroundColor: c.brandSoft,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: space[3],
  },
  alDiaTitulo: { fontSize: text.md, fontWeight: weight.semibold, color: c.text },
  alDiaTexto: {
    fontSize: text.sm, color: c.textMuted, textAlign: 'center',
    lineHeight: 20, marginTop: space[1] + 2,
  },
  /** Velo del color del fondo: reemplaza cualquier rgba literal sobre la tarjeta invertida. */
  velo: { backgroundColor: c.bg, opacity: 0.13, borderRadius: radius.full },

  // --- Saludo ---------------------------------------------------------------
  saludo: {
    flexDirection: 'row', alignItems: 'flex-start', gap: space[3],
    paddingHorizontal: space[4], paddingTop: space[3],
  },
  saludoTexto: { flex: 1 },
  saludoFecha: { fontSize: text.sm, color: c.textMuted, textTransform: 'capitalize' },
  saludoHola: {
    fontSize: text['2xl'], fontWeight: weight.semibold, color: c.text,
    letterSpacing: -1.1, marginTop: space[1],
  },
  campana: {
    width: 46, height: 46, borderRadius: radius.thumb,
    backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center',
    ...(c.isDark ? {} : shadow.sm),
  },
  campanaContador: {
    position: 'absolute', top: -space[2], right: -space[2],
    minWidth: space[5] + 2, height: space[5] + 2, paddingHorizontal: space[1] + 2,
    borderRadius: radius.full, backgroundColor: c.danger,
    alignItems: 'center', justifyContent: 'center',
    // El anillo del color de la tarjeta despega la píldora del ícono.
    borderWidth: 2.5, borderColor: c.surface,
  },
  campanaContadorTexto: {
    color: colors.white, fontSize: text.xs, fontWeight: weight.bold,
    fontVariant: ['tabular-nums'],
  },

  // --- Atención (superficie invertida) --------------------------------------
  pendientes: { backgroundColor: c.text, borderRadius: radius.sheet, padding: space[4] + 2 },
  pendientesHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  puntoAlerta: { width: 7, height: 7, borderRadius: radius.full, backgroundColor: c.danger },
  pendientesHeadText: { fontSize: text.sm, color: c.textFaint },
  divisorInv: { height: 1, backgroundColor: c.bg, opacity: 0.1, marginVertical: space[3] + 2 },
  pendienteFila: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[3] + 2 },
  pendienteThumb: { width: 44, height: 44, borderRadius: radius.thumb - 1, overflow: 'hidden' },
  pendienteThumbVacio: { alignItems: 'center', justifyContent: 'center' },
  pendienteTexto: { flex: 1, minWidth: 0 },
  pendienteTitulo: { fontSize: text.base, fontWeight: weight.semibold, color: c.bg },
  pendienteDetalle: { fontSize: text.sm, color: c.textFaint, marginTop: 2 },
  chipInv: {
    height: 34, paddingHorizontal: space[3] + 1, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  chipInvSolido: { backgroundColor: c.bg },
  chipInvText: { fontSize: text.sm, fontWeight: weight.semibold, color: c.bg },
  chipInvTextSolido: { color: c.text },
  masFila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: space[8] },
  masTexto: { fontSize: text.sm, fontWeight: weight.semibold, color: c.textFaint },

  // Sin cargar: información que falta, en gris y sobre el ámbar apagado del
  // chip `sin_datos` del listado. Fuera de la tarjeta invertida a propósito.
  sinCargar: {
    flexDirection: 'row', alignItems: 'center', gap: space[2],
    marginTop: space[3], paddingHorizontal: space[4], minHeight: space[12],
    backgroundColor: c.goldSoft, borderRadius: radius.field,
  },
  sinCargarTexto: { flex: 1, fontSize: text.sm, fontWeight: weight.medium, color: c.goldText },

  // --- Hoy en agenda --------------------------------------------------------
  // Filas directo sobre el fondo, separadas por hairline: es una lista, no
  // una pila de tarjetas (ley del lienzo).
  turno: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    paddingVertical: space[3], minHeight: space[14],
  },
  turnoHecho: { opacity: 0.5 },
  turnoHora: {
    width: space[12], fontSize: text.base, fontWeight: weight.bold, color: c.text,
    fontVariant: ['tabular-nums'],
  },
  turnoTexto: { flex: 1, minWidth: 0 },
  turnoTitulo: { fontSize: text.base, fontWeight: weight.semibold, color: c.text },
  turnoTituloHecho: { textDecorationLine: 'line-through' },
  turnoMeta: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: 2 },
  turnoBajada: { flexShrink: 1, fontSize: text.sm, color: c.textMuted },
  chipCaballeriza: {
    paddingHorizontal: space[2], paddingVertical: 2, borderRadius: radius.full,
    backgroundColor: c.surfaceAlt, maxWidth: 140,
  },
  chipCaballerizaTexto: { fontSize: text.xs, fontWeight: weight.medium, color: c.textMuted },

  // --- Vencimientos próximos ------------------------------------------------
  vencimiento: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    paddingVertical: space[3], minHeight: space[14],
  },
  vencimientoThumb: { width: space[12], height: space[12], borderRadius: radius.thumb - 1, overflow: 'hidden' },
  vencimientoThumbVacio: { backgroundColor: c.goldSoft, alignItems: 'center', justifyContent: 'center' },
});
