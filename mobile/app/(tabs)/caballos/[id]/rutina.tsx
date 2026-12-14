import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Check, ClipboardList } from 'lucide-react-native';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

import { useCaballoFicha } from '../../../../components/caballo/useCaballoFicha';
import {
  CATEGORIAS, useRutinaDelDia, useRutinaUltimosDias, useTildarTarea, hoyISO,
  type RutinaDelDia, type TareaDelDia,
} from '../../../../hooks/use-rutina';
import { useAuth } from '../../../../lib/auth';
import { TAREAS_RUTINA_RETIRADAS } from '../../../../../packages/shared/src';
import { useTheme } from '../../../../lib/theme';
import { haptic } from '../../../../lib/haptics';
import { usePieConBarra } from '../../../../lib/barra';
import { useToast } from '../../../../components/Toast';
import { ErrorState } from '../../../../components/ErrorState';
import { Skeleton } from '../../../../components/Skeleton';
import { EmptyState } from '../../../../components/EmptyState';
import { FichaCargando, FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';
import { CabeceraFicha } from '../../../../components/caballo/CabeceraFicha';
import { puedeTildarRutina, tareasQueTildaEn } from '../../../../components/caballo/permisos';
import { Card, ProgressBar, Row, Section, ios, ui } from '../../../../components/ui';
import { FilaTarea, SANGRIA_TAREA } from '../../../../components/campo/piezas';
import { AccionesPeon } from '../../../../components/campo/AccionesPeon';
import { capitalizar, hoyLargo } from '../../../../components/campo/campo-util';

/**
 * Roles que hacen la rutina: tildan directo. El propietario entra con "Editar",
 * y solo si el caballo no está en una caballeriza o haras (si está, mira lo que
 * se va haciendo). El veterinario no tilda. Si puede y qué tareas lo dice el
 * servidor por caballo (`puede_tildar_rutina`, `tareas_rutina`).
 */
const TILDAN_DIRECTO = ['peon', 'jinete', 'encargado', 'establecimiento', 'admin'];

/** Tareas retiradas: no se muestran aunque un servidor anterior todavía las mande. */
const TAREAS_OCULTAS: readonly string[] = TAREAS_RUTINA_RETIRADAS;

/** La rutina sin las tareas ocultas, con el avance recalculado (no depende de cuántas haya). */
function visible<T extends RutinaDelDia>(r: T): T {
  const tareas = r.tareas.filter((t) => !TAREAS_OCULTAS.includes(t.key));
  if (tareas.length === r.tareas.length) return r;
  return {
    ...r,
    tareas,
    hechas: tareas.filter((t) => t.hecha).length,
    total: tareas.length,
    siguiente: tareas.find((t) => !t.hecha),
  };
}

/**
 * Rutina del caballo (para todos los roles). Renders: nativo-caballo-rutina
 * (propietario/encargado) y nativo-peon-rutina (peón: la rutina del día, sus
 * notas y sus acciones de campo, nada más). Cada tilde se guarda sola (servicio `use-rutina`).
 */
export default function RutinaScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const pie = usePieConBarra();
  const hoy = hoyISO();
  const rol = user?.role ?? '';
  const esPeon = rol === 'peon';

  const { horse, isLoading, isError, refetch } = useCaballoFicha(id);

  const { data: rutinaCruda, isLoading: cargandoRutina } = useRutinaDelDia(id, hoy);
  const { data: ultimosCrudos } = useRutinaUltimosDias(id);
  const rutina = useMemo(() => (rutinaCruda ? visible(rutinaCruda) : rutinaCruda), [rutinaCruda]);
  const ultimos = useMemo(() => ultimosCrudos?.map((d) => visible(d)), [ultimosCrudos]);
  const tildar = useTildarTarea(id, hoy);

  const tilda = puedeTildarRutina(user, horse);
  const tareasPropias = tareasQueTildaEn(user, horse);
  const directo = tilda && TILDAN_DIRECTO.includes(rol);
  // El propietario con el caballo en un establecimiento: sin "Editar" ni tildes.
  const soloMira = rol === 'propietario' && !tilda;
  const puedeEditar = tilda && !directo;
  const [editando, setEditando] = useState(false);
  const puedeTildar = directo || (puedeEditar && editando);
  const tildable = (t: TareaDelDia) => puedeTildar && tareasPropias.includes(t.key);

  const onTildar = (t: TareaDelDia) => {
    if (!tildable(t) || !rutina) return;
    const hecha = !t.hecha;
    if (hecha && rutina.hechas + 1 === rutina.total) haptic.success(); else haptic.selection();
    tildar.mutate(
      { tarea: t.key, hecha },
      {
        onSuccess: (res) => { if (res.resultado === 'en_cola') toast.info('Sin señal: se manda sola cuando vuelva'); },
        onError: () => { haptic.error(); toast.error('No se pudo guardar. Probá de nuevo.'); },
      },
    );
  };

  if (isError && !horse) {
    return <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center' }}><ErrorState onRetry={refetch} /></View>;
  }

  if (isLoading) return <FichaCargando />;
  // No llegó (eliminado, sin acceso o sin conexión): no quedarse cargando para siempre.
  if (!horse) return <FichaNoEncontrada onRetry={refetch} />;

  // Sin tareas para hoy no hay "Todo hecho": es un estado vacío.
  const sinTareas = !!rutina && rutina.total === 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
    >
      {/* Misma cabecera que las otras secciones de la ficha (acciones, chip sanitario). */}
      <CabeceraFicha horse={horse} seccion="rutina" />

      {/* ─── Encabezado ─── */}
      <View style={st.encabezado}>
        <View style={{ flex: 1 }}>
          <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">Rutina de hoy</Text>
          <Text style={[ios.subhead, { color: c.textMuted }]}>{hoyLargo(hoy)}</Text>
        </View>
        {directo ? (
          tildar.isPending ? (
            <View style={[st.pill, { backgroundColor: c.surface }]}>
              <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Guardando…</Text>
            </View>
          ) : rutina?.pendiente ? (
            <View style={[st.pill, { backgroundColor: c.surface }]} accessibilityLabel="Sin señal, se manda después">
              <Text style={[ios.subhead, { color: c.warning, fontWeight: '600' }]}>Sin señal · se manda después</Text>
            </View>
          ) : tildar.isSuccess ? (
            <View style={[st.pill, { backgroundColor: c.surface }]} accessibilityLabel="Guardado">
              <View style={[st.tildeChica, { backgroundColor: c.sys.green }]}><Check size={11} color="#fff" strokeWidth={3.4} /></View>
              <Text style={[ios.subhead, { color: c.success, fontWeight: '600' }]}>Guardado</Text>
            </View>
          ) : null
        ) : puedeEditar ? (
          <Pressable
            onPress={() => { haptic.selection(); setEditando((e) => !e); }}
            accessibilityRole="button"
            accessibilityLabel={editando ? 'Terminar de editar' : 'Editar rutina'}
            hitSlop={8}
            style={[st.pill, { backgroundColor: c.brandSoft }]}
          >
            <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>{editando ? 'Listo' : 'Editar'}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* ─── Avance ─── */}
      {sinTareas ? null : (
      <Card style={st.avance}>
        <View style={st.avanceTop}>
          <Text accessibilityLabel={rutina ? `${rutina.hechas} de ${rutina.total} hechas` : undefined}>
            <Text style={[ios.bigNumber, { color: c.text }]}>{rutina?.hechas ?? 0}</Text>
            <Text style={[ios.title3, { color: c.textMuted }]}> de {rutina?.total ?? 0} hechas</Text>
          </Text>
          {rutina ? (
            <Text style={[ios.body, { color: rutina.hechas === rutina.total ? c.success : c.textMuted, fontWeight: rutina.hechas === rutina.total ? '600' : '400' }]}>
              {rutina.hechas === rutina.total ? 'Todo hecho' : `Faltan ${rutina.total - rutina.hechas}`}
            </Text>
          ) : null}
        </View>
        <ProgressBar value={rutina && rutina.total ? rutina.hechas / rutina.total : 0} height={10} style={{ marginTop: 12 }} />
      </Card>
      )}

      {/* ─── Tareas por grupo ─── */}
      {cargandoRutina || !rutina ? (
        <View style={{ paddingHorizontal: ui.inset, marginTop: 20 }}><Skeleton height={220} borderRadius={ui.groupRadius} /></View>
      ) : sinTareas ? (
        <View style={{ paddingHorizontal: ui.inset, marginTop: 20 }}>
          <EmptyState icon={ClipboardList} title="Sin tareas para hoy" message="Cuando haya tareas en la rutina de este caballo, aparecen acá." />
        </View>
      ) : (
        CATEGORIAS
          .map((cat) => ({ cat, tareas: rutina.tareas.filter((t) => t.categoria === cat.key) }))
          .filter((g) => g.tareas.length > 0)
          .map(({ cat, tareas }, i, grupos) => {
          const ultimo = i === grupos.length - 1;
          return (
            <Section
              key={cat.key}
              header={cat.label}
              separatorIndent={SANGRIA_TAREA}
              footer={ultimo
                ? (directo ? 'Tocá para tildar. Cada tilde se guarda sola, con quién la hizo y la hora.'
                  : soloMira ? 'La rutina la tilda la caballeriza. Acá ves lo que se va haciendo.'
                    : tilda ? 'Cada tilde se guarda sola, con quién la hizo y la hora.'
                      // Quien no tilda (el veterinario) solo mira: sin la ayuda de cómo tildar.
                      : 'Acá ves lo que se va haciendo, con quién lo hizo y la hora.')
                : undefined}
            >
              {tareas.map((t) => (
                <FilaTarea
                  key={t.key}
                  titulo={t.label}
                  hecha={t.hecha}
                  detalle={t.hecha ? [t.autor, t.hora].filter(Boolean).join(' · ') || undefined : undefined}
                  onPress={() => onTildar(t)}
                  bloqueada={!tildable(t)}
                />
              ))}
            </Section>
          );
        })
      )}

      {/* ─── Acciones del peón / nota del día ─── */}
      {esPeon ? (
        <AccionesPeon horseId={id} nota={rutina?.observaciones ?? null} />
      ) : rutina?.observaciones ? (
        <Section header="Nota del día">
          <Row title={rutina.observaciones} numberOfLines={6} />
        </Section>
      ) : null}

      {/* ─── Últimos días ─── */}
      {ultimos && ultimos.length > 0 ? (
        <Section header="Últimos días" separatorIndent={70}>
          {ultimos.map((d) => <FilaDia key={d.fecha} dia={d} />)}
        </Section>
      ) : null}

    </ScrollView>
  );
}

/** Un día anterior: tile de calendario, "Miércoles 2", "7 de 7 · Ramón". */
function FilaDia({ dia }: { dia: RutinaDelDia & { autor?: string } }) {
  const { c } = useTheme();
  const d = new Date(`${dia.fecha}T12:00:00`);
  const completo = dia.total > 0 && dia.hechas === dia.total;
  const faltan = dia.tareas.filter((t) => !t.hecha);
  const detalle = [
    dia.hechas === 0 ? 'Sin registros' : `${dia.hechas} de ${dia.total}`,
    dia.hechas > 0 && faltan.length === 1 ? `Faltó ${faltan[0].label}` : null,
    dia.autor ?? null,
  ].filter(Boolean).join(' · ');
  return (
    <Row
      title={capitalizar(format(d, 'EEEE d', { locale: es }))}
      subtitle={detalle}
      left={(
        <View style={[st.cal, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[st.calDia, { color: c.sys.red }]}>{format(d, 'EEE', { locale: es }).replace('.', '').toUpperCase()}</Text>
          <Text style={[st.calNum, { color: c.text }]}>{format(d, 'd')}</Text>
        </View>
      )}
      right={completo
        ? <View style={[st.tildeDia, { backgroundColor: c.sys.green }]}><Check size={13} color="#fff" strokeWidth={3.4} /></View>
        : <Text style={[ios.body, { color: c.textMuted }]}>{dia.hechas}/{dia.total}</Text>}
      accessibilityLabel={`${format(d, "EEEE d 'de' MMMM", { locale: es })}: ${detalle}`}
    />
  );
}

const st = StyleSheet.create({
  encabezado: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginTop: 24, gap: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 999 },
  tildeChica: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  avance: { marginHorizontal: ui.inset, marginTop: 14, padding: 20 },
  avanceTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  cal: { width: 42, height: 44, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  calDia: { fontSize: 10, lineHeight: 12, fontWeight: '700' },
  calNum: { fontSize: 19, lineHeight: 22, fontWeight: '600' },
  tildeDia: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
