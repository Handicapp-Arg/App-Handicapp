import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { nav } from '../../lib/routes';
import { addDays, addWeeks, format, isSameDay, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { Activity, CalendarCheck, CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useHorses } from '../../hooks/use-horses';
import { useAgenda, APPOINTMENT_TYPES, type ServiceAppointment } from '../../hooks/use-agenda';
import { useCampoEntrenamientos } from '../../hooks/use-campo-entrenamientos';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { diaISO } from '../../lib/fechas';
import { HoraTurno } from '../agenda/HoraTurno';
import { colorDeTurno } from '../agenda/colores';
import { ErrorState } from '../ErrorState';
import { EmptyState } from '../EmptyState';
import { Skeleton } from '../Skeleton';
import { Button, Card, GlassButton, IconTile, LargeTitle, Row, Section, SectionTitle, ios, ui } from '../ui';
import { BarraCampo } from './piezas';
import { SinCaballos } from '../SelectorCaballo';
import { capitalizar, horaCorta, km, respuestaDe, resumenMonta } from './campo-util';
import type { Horse } from '../../../packages/shared/src';

const INICIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/**
 * Agenda de los roles de campo (render nativo-jinete-agenda). Semana con
 * puntitos, entrenamientos del día por caballo (jinete) y los turnos de sus
 * caballos (solo lectura, mismo `useAgenda` que la agenda general).
 */
export function AgendaCampo() {
  const { c } = useTheme();
  const router = useRouter();
  const pie = usePieConBarra();
  const { user } = useAuth();
  const esJinete = user?.role === 'jinete';

  const hoyD = new Date();
  const hoy = diaISO(hoyD);
  const [semana, setSemana] = useState(() => startOfWeek(hoyD, { weekStartsOn: 1 }));
  const [dia, setDia] = useState(hoy);

  const { data: horses, isLoading: cargandoCaballos, refetch: refetchCaballos } = useHorses();
  const ids = useMemo(() => (horses ?? []).map((h) => h.id), [horses]);
  const ent = useCampoEntrenamientos(esJinete ? ids : []);
  const { data: turnos, isLoading: cargandoTurnos, isError, refetch } = useAgenda();
  // Spinner solo cuando se tiró para abajo (no en cada invalidación de fondo).
  const [refrescando, setRefrescando] = useState(false);
  const refrescar = () => {
    setRefrescando(true);
    Promise.allSettled([refetch(), refetchCaballos(), ent.refetch()]).finally(() => setRefrescando(false));
  };

  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(semana, i)), [semana]);
  const isoSemana = dias.map(diaISO);
  const esEstaSemana = isoSemana.includes(hoy);

  // Turnos de SUS caballos (el backend ya filtra por acceso; acá se asegura).
  const misTurnos = useMemo(() => {
    const set = new Set(ids);
    return (turnos ?? [])
      // Sin fecha usable (nula o época 0) `diaISO` tiraría: afuera.
      .filter((t) => !!t?.scheduled_at && new Date(t.scheduled_at).getTime() > 86_400_000)
      .filter((t) => !ids.length || set.has(t.horse_id))
      // El jinete solo ve los turnos de entrenamiento (ni veterinario ni herrero).
      .filter((t) => !esJinete || t.type === 'entrenamiento')
      .sort((a, b) => (a.scheduled_at < b.scheduled_at ? -1 : 1));
  }, [turnos, ids, esJinete]);
  const diasConTurno = useMemo(() => new Set(misTurnos.map((t) => diaISO(new Date(t.scheduled_at)))), [misTurnos]);
  const diasConMonta = useMemo(() => {
    const s = new Set<string>();
    Object.values(ent.porCaballo).forEach((l) => l.forEach((it) => it.date && s.add(it.date.slice(0, 10))));
    return s;
  }, [ent.porCaballo]);

  // Turnos de la semana visible (desde hoy si es la actual), agrupados por día.
  const desde = esEstaSemana ? hoy : isoSemana[0];
  const grupos = useMemo(() => {
    const out: { dia: string; turnos: ServiceAppointment[] }[] = [];
    for (const t of misTurnos) {
      const d = diaISO(new Date(t.scheduled_at));
      if (d < desde || d > isoSemana[6]) continue;
      const g = out[out.length - 1];
      if (g?.dia === d) g.turnos.push(t); else out.push({ dia: d, turnos: [t] });
    }
    return out;
  }, [misTurnos, desde, isoSemana]);

  // Entrenamientos del día elegido, por caballo.
  const filasDia = (horses ?? []).map((h) => ({ horse: h, montas: ent.delDia(h.id, dia) }));
  const hechosDia = filasDia.filter((f) => f.montas.length).length;
  const pendientesHoy = (horses ?? []).filter((h) => !ent.delDia(h.id, hoy).length).length;

  // Resumen de la semana visible.
  const semanaStats = useMemo(() => {
    let n = 0; let k = 0;
    Object.values(ent.porCaballo).forEach((l) => l.forEach((it) => {
      const d = it.date?.slice(0, 10);
      if (d && d >= isoSemana[0] && d <= isoSemana[6]) { n += 1; k += Number(it.distance_km) || 0; }
    }));
    return { n, k };
  }, [ent.porCaballo, isoSemana]);

  const caballoDe = (id: string): Horse | undefined => horses?.find((h) => h.id === id);
  const abrirCaballo = (id: string) => nav.push(router, (esJinete ? `/(tabs)/caballos/${id}/historial` : `/(tabs)/caballos/${id}/rutina`));
  const registrar = (id: string) => nav.push(router, `/nuevo-entrenamiento?horse_id=${id}`);

  const irAHoy = () => { haptic.selection(); setSemana(startOfWeek(new Date(), { weekStartsOn: 1 })); setDia(hoy); };
  const mover = (n: number) => { haptic.selection(); setSemana((s) => addWeeks(s, n)); };

  const sinCaballos = !!horses && horses.length === 0;
  const subtitulo = sinCaballos
    ? 'Todavía no tenés caballos asignados'
    : esJinete
    ? (pendientesHoy === 0 ? 'Entrenaste a todos hoy' : `${pendientesHoy} ${pendientesHoy === 1 ? 'entrenamiento pendiente' : 'entrenamientos pendientes'} hoy`)
    : 'Turnos de tus caballos';

  const mesLabel = capitalizar(format(addDays(semana, 3), 'LLLL yyyy', { locale: es }));
  const cargando = cargandoCaballos || cargandoTurnos;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={c.brand} />}
    >
      <BarraCampo>
        <GlassButton onPress={irAHoy} accessibilityLabel="Ir a hoy">
          <CalendarDays size={20} color={c.text} strokeWidth={2.2} />
        </GlassButton>
      </BarraCampo>
      <LargeTitle title="Agenda" subtitle={cargando ? undefined : subtitulo} />

      {/* ─── Semana ─── */}
      <Card style={st.semana}>
        <View style={st.semanaTop}>
          <Text style={[ios.headline, { color: c.text }]}>{mesLabel}</Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <Pressable onPress={() => mover(-1)} hitSlop={8} style={st.flecha} accessibilityRole="button" accessibilityLabel="Semana anterior">
              <ChevronLeft size={22} color={c.brand} strokeWidth={2.6} />
            </Pressable>
            <Pressable onPress={() => mover(1)} hitSlop={8} style={st.flecha} accessibilityRole="button" accessibilityLabel="Semana siguiente">
              <ChevronRight size={22} color={c.brand} strokeWidth={2.6} />
            </Pressable>
          </View>
        </View>
        <View style={st.dias}>
          {dias.map((d, i) => {
            const iso = isoSemana[i];
            const esHoy = isSameDay(d, hoyD);
            const sel = esJinete && iso === dia;
            const pasado = iso < hoy;
            return (
              <Pressable
                key={iso}
                disabled={!esJinete}
                onPress={() => { haptic.selection(); setDia(iso); }}
                accessibilityRole={esJinete ? 'button' : undefined}
                accessibilityState={{ selected: sel }}
                accessibilityLabel={format(d, "EEEE d 'de' MMMM", { locale: es })}
                style={st.dia}
              >
                <Text style={[ios.caption, { fontWeight: '600', color: esHoy ? c.selText : c.textMuted }]}>{INICIALES[i]}</Text>
                <View style={[st.num, sel || (!esJinete && esHoy) ? { backgroundColor: c.sel } : null]}>
                  <Text style={[st.numTxt, { color: sel || (!esJinete && esHoy) ? c.onSel : pasado ? c.textMuted : c.text, fontWeight: esHoy ? '700' : '500' }]}>
                    {format(d, 'd')}
                  </Text>
                </View>
                <View style={st.puntos}>
                  {esJinete && diasConMonta.has(iso) ? <View style={[st.punto, { backgroundColor: c.sys.green }]} /> : null}
                  {diasConTurno.has(iso) ? <View style={[st.punto, { backgroundColor: c.textFaint }]} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={st.leyenda}>
          {esJinete ? (
            <View style={st.leyendaItem}><View style={[st.punto, { backgroundColor: c.sys.green }]} /><Text style={[ios.caption, { color: c.textMuted }]}>Entrenamientos</Text></View>
          ) : null}
          <View style={st.leyendaItem}><View style={[st.punto, { backgroundColor: c.textFaint }]} /><Text style={[ios.caption, { color: c.textMuted }]}>Turnos</Text></View>
        </View>
      </Card>

      {cargando ? (
        <View style={{ paddingHorizontal: ui.inset, marginTop: 20, gap: 12 }}>
          <Skeleton height={180} borderRadius={ui.groupRadius} />
          <Skeleton height={120} borderRadius={ui.groupRadius} />
        </View>
      ) : (
        <>
          {/* ─── Entrenamientos del día (jinete) ─── */}
          {esJinete && sinCaballos ? <View style={{ marginTop: 20 }}><SinCaballos /></View> : null}
          {esJinete && filasDia.length ? (
            <Section
              header={dia === hoy ? 'Hoy' : capitalizar(format(new Date(`${dia}T12:00:00`), "EEEE d 'de' MMMM", { locale: es }))}
              headerRight={<Text style={[ios.subhead, { color: c.textMuted }]}>{hechosDia} de {filasDia.length} {hechosDia === 1 ? 'hecho' : 'hechos'}</Text>}
              separatorIndent={88}
            >
              {filasDia.map(({ horse, montas }) => {
                const m = montas[0];
                const resp = m ? respuestaDe(m.description) : null;
                return (
                  <Row
                    key={horse.id}
                    minHeight={64}
                    onPress={() => abrirCaballo(horse.id)}
                    left={(
                      <View style={st.horaCol}>
                        <Text style={[ios.subhead, { color: m ? c.text : c.textMuted, fontWeight: '600' }]}>{m ? (horaCorta(m.event_time) || 'Hecho') : '—'}</Text>
                        <View style={[st.barrita, { backgroundColor: m ? c.sys.green : c.border }]} />
                      </View>
                    )}
                    title={m ? resumenMonta(m) : 'Entrenamiento'}
                    subtitle={`${horse.name} · ${m ? (resp ? `Respondió: ${resp}` : (montas.length > 1 ? `${montas.length} montas` : 'Hecho')) : 'Pendiente'}`}
                    right={m ? (
                      <View style={[st.tilde, { backgroundColor: c.sys.green }]}><Check size={14} color="#fff" strokeWidth={3.4} /></View>
                    ) : dia === hoy ? (
                      <Button title="Registrar" kind="secondary" small onPress={() => registrar(horse.id)} />
                    ) : undefined}
                    accessibilityLabel={`${horse.name}: ${m ? resumenMonta(m) : 'pendiente'}`}
                  />
                );
              })}
            </Section>
          ) : null}

          {/* ─── Turnos ─── */}
          <SectionTitle title="Turnos" style={{ marginBottom: 0 }} />
          <Text style={[ios.subhead, { color: c.textMuted, paddingHorizontal: 20, marginTop: -4 }]}>
            {esEstaSemana ? 'De tus caballos, esta semana' : 'De tus caballos, esa semana'}
          </Text>
          {isError && !turnos ? (
            <ErrorState onRetry={refetch} />
          ) : grupos.length === 0 ? (
            <Card style={{ marginHorizontal: ui.inset, marginTop: 12 }}>
              <EmptyState
                compact
                icon={CalendarCheck}
                title="Sin turnos"
                message={esEstaSemana ? 'No hay turnos en lo que queda de la semana.' : 'No hay turnos esa semana.'}
              />
            </Card>
          ) : (
            grupos.map((g) => (
              <Section key={g.dia} header={capitalizar(format(new Date(`${g.dia}T12:00:00`), "EEEE d 'de' MMMM", { locale: es }))} separatorIndent={88}>
                {g.turnos.map((t) => {
                  const h = caballoDe(t.horse_id);
                  const tipo = APPOINTMENT_TYPES[t.type]?.label ?? 'Turno';
                  return (
                    <Row
                      key={t.id}
                      minHeight={64}
                      onPress={() => abrirCaballo(t.horse_id)}
                      chevron
                      left={(
                        <View style={st.horaCol}>
                          <HoraTurno iso={t.scheduled_at} apagada={t.completed} />
                          <View style={[st.barrita, { backgroundColor: colorDeTurno(t.type, c), opacity: t.completed ? 0.4 : 1 }]} />
                        </View>
                      )}
                      title={t.title || tipo}
                      subtitle={[h?.name ?? t.horse?.name, t.professional || tipo, t.completed ? 'Hecho' : null].filter(Boolean).join(' · ')}
                    />
                  );
                })}
              </Section>
            ))
          )}

          {/* ─── Semana del jinete ─── */}
          {esJinete ? (
            <Section header={esEstaSemana ? 'Esta semana' : 'Esa semana'} separatorIndent={58}>
              <Row
                title="Entrenamientos"
                left={<IconTile color={c.sys.green}><Activity size={17} color="#fff" strokeWidth={2.4} /></IconTile>}
                value={`${semanaStats.n}${semanaStats.k > 0 ? ` · ${km(semanaStats.k)} km` : ''}`}
              />
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  semana: { marginHorizontal: ui.inset, marginTop: 16, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 },
  semanaTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, marginBottom: 8 },
  flecha: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  dias: { flexDirection: 'row' },
  dia: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 4 },
  num: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  numTxt: { fontSize: 20, lineHeight: 24 },
  puntos: { flexDirection: 'row', gap: 3, height: 6 },
  punto: { width: 6, height: 6, borderRadius: 3 },
  leyenda: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 8 },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  horaCol: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barrita: { width: 4, height: 36, borderRadius: 2 },
  tilde: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
