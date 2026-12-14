import { useState, useMemo, useRef, useCallback, type ReactNode } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, Alert, Pressable } from 'react-native';
import { useScrollToTop } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Check, Trash2, Plus, Pencil, CalendarDays, CalendarCheck, CalendarClock } from 'lucide-react-native';
import { useAgenda, useCompleteAppointment, useDeleteAppointment, APPOINTMENT_TYPES, type ServiceAppointment } from '../../../hooks/use-agenda';
import { useHorses } from '../../../hooks/use-horses';
import { MonthCalendar } from '../../../components/MonthCalendar';
import { ErrorState } from '../../../components/ErrorState';
import { EmptyState } from '../../../components/EmptyState';
import { Skeleton } from '../../../components/Skeleton';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { ActionSheet } from '../../../components/ActionSheet';
import { useToast } from '../../../components/Toast';
import { FilaTurno } from '../../../components/agenda/FilaTurno';
import { Section, Segmented, Card, ios, ui } from '../../../components/ui';
import { haptic } from '../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { usePieConBarra } from '../../../lib/barra';
import { diaLargo, diaISO } from '../../../lib/fechas';
import { esRolDeCampo } from '../../../lib/pestanas';
import { useAuth } from '../../../lib/auth';
import { AgendaCampo } from '../../../components/campo/AgendaCampo';
import { Routes, nav } from '../../../lib/routes';

type Grupo = { clave: string; titulo: string; turnos: ServiceAppointment[] };

const ymd = (iso: string) => diaISO(new Date(iso));
/**
 * Turno con fecha usable. Uno sin `scheduled_at` (o en la época 0, 1970) haría
 * tirar a `diaISO` o aparecería como "jueves 1 de enero": se deja afuera.
 */
const conFecha = (a: ServiceAppointment | null | undefined): a is ServiceAppointment =>
  !!a && !!a.scheduled_at && new Date(a.scheduled_at).getTime() > 86_400_000;
const capital = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/** Botón de ícono para la barra nativa (en iOS 26 la barra lo pone sobre vidrio). */
function BotonBarra({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress(); }}
      hitSlop={8}
      style={st.botonBarra}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {children}
    </Pressable>
  );
}

/**
 * Agenda (propietario, establecimiento, encargado, veterinario): título grande,
 * calendario semanal/mensual en tarjeta, el día elegido ("Hoy" por defecto) y
 * la lista de turnos agrupada por día con segmentado Próximos/Todos.
 * Deslizar una fila: "Hecho" (completar) y "Eliminar". Tocar: menú nativo.
 */
function AgendaScreen() {
  const router = useRouter();
  const pie = usePieConBarra();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const hoy = diaISO(new Date());

  const [upcoming, setUpcoming] = useState(true);
  const [modoCal, setModoCal] = useState<'week' | 'month'>('week');
  const [selectedDay, setSelectedDay] = useState<string>(hoy);
  const [cursor, setCursor] = useState(() => new Date());

  // Próximos y todos: el calendario y el día elegido necesitan también los
  // pasados; la lista muestra lo que pide el segmentado.
  const proximos = useAgenda(true);
  const todos = useAgenda(false);
  const lista = upcoming ? proximos : todos;
  const caballos = useHorses();
  const complete = useCompleteAppointment();
  const deleteAppt = useDeleteAppointment();
  const toast = useToast();
  const listRef = useRef<FlatList<Grupo>>(null);
  useScrollToTop(listRef);
  const [turnoAbierto, setTurnoAbierto] = useState<ServiceAppointment | null>(null);

  const grupos = useMemo<Grupo[]>(() => {
    const salida: Grupo[] = [];
    for (const a of lista.data ?? []) {
      if (!conFecha(a)) continue;
      const clave = ymd(a.scheduled_at);
      const ultimo = salida[salida.length - 1];
      if (ultimo?.clave === clave) { ultimo.turnos.push(a); continue; }
      salida.push({ clave, titulo: capital(diaLargo(a.scheduled_at)), turnos: [a] });
    }
    return salida;
  }, [lista.data]);

  const validos = useMemo(() => (todos.data ?? []).filter(conFecha), [todos.data]);
  const markedDays = useMemo(
    () => new Set(validos.map((a) => ymd(a.scheduled_at))),
    [validos],
  );
  const delDia = useMemo(
    () => validos
      .filter((a) => ymd(a.scheduled_at) === selectedDay)
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)),
    [validos, selectedDay],
  );
  const cantProximos = (proximos.data ?? []).filter((a) => conFecha(a) && !a.completed).length;
  // Turnos de hoy cuya hora ya pasó y nadie marcó como hechos: "Próximos" no
  // los trae, así que sin esto la Agenda diría "sin turnos" con uno pendiente.
  const sinMarcarHoy = validos.filter(
    (a) => !a.completed && ymd(a.scheduled_at) === hoy && new Date(a.scheduled_at).getTime() < Date.now(),
  ).length;
  const subtitulo = cantProximos > 0
    ? `${cantProximos} turno${cantProximos === 1 ? '' : 's'} próximo${cantProximos === 1 ? '' : 's'}`
    : sinMarcarHoy > 0
      ? (sinMarcarHoy === 1 ? '1 turno de hoy sin marcar hecho' : `${sinMarcarHoy} turnos de hoy sin marcar hechos`)
      : null;

  /**
   * La respuesta de agenda trae del caballo solo `{ id, name }`: la foto se
   * cruza contra el listado de caballos, que ya está cacheado.
   */
  const fotos = useMemo(() => {
    const m: Record<string, string | null> = {};
    for (const h of caballos.data ?? []) m[h.id] = h.image_url;
    return m;
  }, [caballos.data]);

  // Las dos acciones avisan si el servidor no las tomó (antes fallaban callando).
  const handleDelete = useCallback((id: string) => {
    Alert.alert('Eliminar turno', '¿Querés eliminar este turno?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          haptic.medium();
          deleteAppt.mutate(id, {
            onError: () => { haptic.error(); toast.error('No se pudo eliminar el turno. Probá de nuevo.'); },
          });
        },
      },
    ]);
  }, [deleteAppt.mutate, toast]);
  const handleComplete = useCallback((id: string) => {
    complete.mutate(id, {
      onError: () => { haptic.error(); toast.error('No se pudo marcar como hecho. Probá de nuevo.'); },
    });
  }, [complete.mutate, toast]);
  const abrirMenu = useCallback((appt: ServiceAppointment) => setTurnoAbierto(appt), []);

  const irANuevo = () => { haptic.medium(); nav.push(router, Routes.agendaNuevo); };
  const irAEditar = useCallback((appt: ServiceAppointment) => nav.push(router, Routes.agendaEditar(appt.id)), [router]);

  // El spinner solo cuando lo pidió quien tiró para abajo: con `isRefetching`
  // aparecía solo cada vez que se marcaba o borraba un turno (invalidación).
  const [refrescando, setRefrescando] = useState(false);
  const refrescar = () => {
    setRefrescando(true);
    Promise.allSettled([proximos.refetch(), todos.refetch()]).finally(() => setRefrescando(false));
  };

  const elegirDia = (dia: string) => {
    setSelectedDay(dia);
    setCursor(new Date(`${dia}T12:00:00`));
  };

  const fila = (appt: ServiceAppointment) => (
    <FilaTurno
      key={appt.id}
      appt={appt}
      foto={appt.horse ? fotos[appt.horse.id] : null}
      onPress={abrirMenu}
      onComplete={handleComplete}
      onDelete={handleDelete}
    />
  );

  // Memorizado: ScreenHeader vuelve a configurar la barra cuando cambia `right`.
  const botonesBarra = useMemo(() => (
    <View style={st.barraDerecha}>
      <BotonBarra
        onPress={() => setModoCal((m) => (m === 'week' ? 'month' : 'week'))}
        label={modoCal === 'week' ? 'Ver el mes' : 'Ver la semana'}
      >
        <CalendarDays size={22} color={c.text} strokeWidth={2} />
      </BotonBarra>
      <BotonBarra onPress={irANuevo} label="Nuevo turno">
        <Plus size={24} color={c.brand} strokeWidth={2.4} />
      </BotonBarra>
    </View>
  ), [modoCal, c.text, c.brand]);

  const tituloDia = selectedDay === hoy ? 'Hoy' : capital(diaLargo(selectedDay));

  const encabezado = (
    <View>
      <ScreenHeader
        title="Agenda"
        large
        right={botonesBarra}
      />
      {proximos.data && subtitulo ? (
        <Text style={[ios.subhead, s.sub]}>{subtitulo}</Text>
      ) : null}

      <View style={{ marginTop: 10 }}>
        <MonthCalendar
          monthCursor={cursor}
          onMonthChange={setCursor}
          selectedDay={selectedDay}
          onSelectDay={elegirDia}
          markedDays={markedDays}
          mode={modoCal}
          onToggleMode={() => setModoCal((m) => (m === 'week' ? 'month' : 'week'))}
        />
      </View>

      {/* El día elegido (por defecto, hoy). */}
      {todos.isLoading ? (
        // Lugar reservado mientras carga: el día no aparece de golpe empujando la lista.
        <View style={{ marginTop: 20, paddingHorizontal: ui.inset, gap: 8 }}>
          <Skeleton width={60} height={15} style={{ marginLeft: 16 }} />
          <Skeleton height={66} borderRadius={ui.groupRadius} />
        </View>
      ) : delDia.length ? (
        <Section header={tituloDia}>
          {delDia.map(fila)}
        </Section>
      ) : (
        <View style={{ marginTop: 20 }}>
          <Text style={[ios.subhead, s.encabezadoGrupo]} accessibilityRole="header">{tituloDia}</Text>
          <Card style={s.libre}>
            <EmptyState
              compact
              icon={CalendarCheck}
              title="Día libre"
              message={selectedDay === hoy ? 'No hay turnos para hoy.' : 'No hay turnos para este día.'}
              actionLabel="Agendar"
              actionIcon={<Plus size={16} color={c.brand} strokeWidth={2.6} />}
              onAction={() => {
                // Trae el día elegido; uno pasado no se agenda, arranca sin día.
                haptic.medium();
                nav.push(router, selectedDay >= hoy ? `${Routes.agendaNuevo}?fecha=${selectedDay}` : Routes.agendaNuevo);
              }}
            />
          </Card>
        </View>
      )}

      <View style={s.turnosHead}>
        <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">Turnos</Text>
        <Segmented
          options={[{ value: 'proximos', label: 'Próximos' }, { value: 'todos', label: 'Todos' }] as const}
          value={upcoming ? 'proximos' : 'todos'}
          onChange={(v) => setUpcoming(v === 'proximos')}
          style={{ width: 164 }}
          height={32}
        />
      </View>

      {lista.isLoading ? (
        <Section>
          {[1, 2, 3].map((i) => (
            <View key={i} style={s.esqueleto}>
              <Skeleton width={44} height={17} />
              <Skeleton width={4} height={38} borderRadius={2} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton height={16} width="60%" />
                <Skeleton height={12} width="40%" />
              </View>
            </View>
          ))}
        </Section>
      ) : lista.isError ? (
        <ErrorState onRetry={refrescar} />
      ) : !grupos.length ? (
        <EmptyState
          compact
          icon={CalendarClock}
          title={upcoming ? 'Sin turnos próximos' : 'Todavía no hay turnos'}
          message={upcoming && sinMarcarHoy > 0
            ? 'Hoy quedó uno sin marcar hecho: lo ves arriba.'
            : 'Vacunas, herraje o visitas del veterinario: agendalos y te avisamos.'}
        />
      ) : null}
    </View>
  );

  return (
    <>
      <FlatList
        ref={listRef}
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={encabezado}
        data={lista.isLoading || lista.isError ? [] : grupos}
        keyExtractor={(g) => g.clave}
        renderItem={({ item }) => (
          <Section header={item.titulo} style={{ marginTop: 14 }}>
            {item.turnos.map(fila)}
          </Section>
        )}
        contentContainerStyle={{ paddingBottom: pie }}
        refreshControl={(
          <RefreshControl
            refreshing={refrescando}
            onRefresh={refrescar}
            tintColor={c.brand}
            colors={[c.brand]}
          />
        )}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={5}
        windowSize={7}
      />

      {/* Un solo menú de acciones para toda la agenda (nativo en iOS). */}
      <ActionSheet
        visible={!!turnoAbierto}
        onClose={() => setTurnoAbierto(null)}
        title={turnoAbierto
          ? `${turnoAbierto.horse?.name ? `${turnoAbierto.horse.name} · ` : ''}${APPOINTMENT_TYPES[turnoAbierto.type]?.label ?? 'Turno'}`
          : undefined}
        acciones={turnoAbierto ? [
          ...(turnoAbierto.completed ? [] : [{
            label: 'Marcar como hecho',
            Icon: Check,
            onPress: () => { haptic.success(); handleComplete(turnoAbierto.id); },
          }]),
          { label: 'Editar turno', Icon: Pencil, onPress: () => irAEditar(turnoAbierto) },
          { label: 'Eliminar turno', Icon: Trash2, destructiva: true, onPress: () => handleDelete(turnoAbierto.id) },
        ] : []}
      />
    </>
  );
}

const st = StyleSheet.create({
  barraDerecha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  botonBarra: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  sub: { color: c.textMuted, paddingHorizontal: 20, marginTop: 2 },
  encabezadoGrupo: { color: c.text, fontWeight: '600', paddingHorizontal: 20, marginBottom: 8 },
  libre: { marginHorizontal: ui.inset },
  turnosHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingLeft: 20, paddingRight: ui.inset, marginTop: 28, marginBottom: 0,
  },
  esqueleto: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 66 },
});

/**
 * Peón y jinete tienen su propia versión (modo de campo, components/campo).
 */
export default function AgendaScreenRol() {
  const { user } = useAuth();
  const { c } = useTheme();
  // Sin el usuario todavía no se sabe qué versión va: elegir una de más dejaría
  // configurada la barra de la otra (en el jinete aparecía la de la Agenda común).
  if (!user) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return esRolDeCampo(user.role) ? <AgendaCampo /> : <AgendaScreen />;
}
