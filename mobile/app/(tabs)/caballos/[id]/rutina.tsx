import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, FileText, Network } from 'lucide-react-native';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

import { useHorse, useHorseAssignees, useHorseDocuments } from '../../../../hooks/use-horses';
import { usePedigree } from '../../../../hooks/use-pedigree';
import {
  CATEGORIAS, useRutinaDelDia, useRutinaUltimosDias, useTildarTarea, hoyISO,
  type RutinaDelDia, type TareaDelDia,
} from '../../../../hooks/use-rutina';
import { useAuth } from '../../../../lib/auth';
import { ROLES_RUTINA } from '../../../../hooks/use-routines';
import { useTheme } from '../../../../lib/theme';
import { haptic } from '../../../../lib/haptics';
import { usePieConBarra } from '../../../../lib/barra';
import { useToast } from '../../../../components/Toast';
import { ErrorState } from '../../../../components/ErrorState';
import { Skeleton } from '../../../../components/Skeleton';
import { Avatar } from '../../../../components/Avatar';
import { HERO_ALTO } from '../../../../components/caballo/HorseHero';
import { CabeceraFicha } from '../../../../components/caballo/CabeceraFicha';
import { Card, IconTile, ProgressBar, Row, Section, ios, ui } from '../../../../components/ui';
import { FilaTarea, SANGRIA_TAREA } from '../../../../components/campo/piezas';
import { AccionesPeon } from '../../../../components/campo/AccionesPeon';
import { capitalizar, hoyLargo } from '../../../../components/campo/campo-util';

/** Roles que hacen la rutina: tildan directo. El propietario entra con "Editar"; el veterinario no tilda (ROLES_RUTINA). */
const TILDAN_DIRECTO = ['peon', 'jinete', 'encargado', 'establecimiento', 'admin'];

const ROL: Record<string, string> = {
  encargado: 'Encargado', jinete: 'Jinete', peon: 'Peón', veterinario: 'Veterinario',
  propietario: 'Propietario', establecimiento: 'Establecimiento',
};

function fechaCorta(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso);
  return isNaN(d.getTime()) ? '' : format(d, 'd MMM yyyy', { locale: es }).replace('.', '');
}

/**
 * Rutina del caballo (para todos los roles). Renders: nativo-caballo-rutina
 * (propietario/encargado) y nativo-peon-rutina (peón, con Ficha/Equipo/Archivo
 * y sus acciones de campo). Cada tilde se guarda sola (servicio `use-rutina`).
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

  const { data: horse, isLoading, isError, refetch } = useHorse(id);

  const { data: rutina, isLoading: cargandoRutina } = useRutinaDelDia(id, hoy);
  const { data: ultimos } = useRutinaUltimosDias(id);
  const tildar = useTildarTarea(id, hoy);

  const directo = TILDAN_DIRECTO.includes(rol);
  const puedeEditar = ROLES_RUTINA.includes(rol);
  const [editando, setEditando] = useState(false);
  const puedeTildar = directo || editando;

  const onTildar = (t: TareaDelDia) => {
    if (!puedeTildar || !rutina) return;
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

  if (isLoading || !horse) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Skeleton height={HERO_ALTO} borderRadius={0} />
        <View style={{ padding: ui.inset, gap: 12 }}>
          <Skeleton height={36} borderRadius={999} />
          <Skeleton height={96} borderRadius={ui.groupRadius} />
          <Skeleton height={220} borderRadius={ui.groupRadius} />
        </View>
      </View>
    );
  }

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
              <Text style={[ios.subhead, { color: c.warning, fontWeight: '600' }]}>Sin señal · en cola</Text>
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

      {/* ─── Tareas por grupo ─── */}
      {cargandoRutina || !rutina ? (
        <View style={{ paddingHorizontal: ui.inset, marginTop: 20 }}><Skeleton height={220} borderRadius={ui.groupRadius} /></View>
      ) : (
        CATEGORIAS.map((cat, i) => {
          const tareas = rutina.tareas.filter((t) => t.categoria === cat.key);
          if (!tareas.length) return null;
          const ultimo = i === CATEGORIAS.length - 1;
          return (
            <Section
              key={cat.key}
              header={cat.label}
              separatorIndent={SANGRIA_TAREA}
              footer={ultimo
                ? (directo ? 'Tocá para tildar. Cada tilde se guarda sola, con quién la hizo y la hora.' : 'Cada tilde se guarda sola, con quién la hizo y la hora.')
                : undefined}
            >
              {tareas.map((t) => (
                <FilaTarea
                  key={t.key}
                  titulo={t.label}
                  hecha={t.hecha}
                  detalle={t.hecha ? [t.autor, t.hora].filter(Boolean).join(' · ') || undefined : undefined}
                  onPress={() => onTildar(t)}
                  bloqueada={!puedeTildar}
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

      {esPeon ? <DatosPeon horseId={id} /> : null}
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

/** Ficha, Equipo y Archivo para el peón (render nativo-peon-rutina). */
function DatosPeon({ horseId }: { horseId: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const { data: horse } = useHorse(horseId);
  const { data: equipo } = useHorseAssignees(horseId);
  const { data: docs } = useHorseDocuments(horseId);
  const { data: pedigri } = usePedigree(horseId);
  if (!horse) return null;

  const pct = horse.co_owners?.find((o) => o.user_id === horse.owner_id)?.percentage;
  const tienePedigri = !!(pedigri && (pedigri.sire_name || pedigri.dam_name || pedigri.sire_id || pedigri.dam_id));
  const datos = [
    { t: 'Nacimiento', v: fechaCorta(horse.birth_date) },
    { t: 'Propietario', v: horse.owner?.name ? `${horse.owner.name}${pct != null ? ` · ${pct} %` : ''}` : '' },
    { t: 'Registrado', v: fechaCorta(horse.created_at) },
  ].filter((x) => x.v);

  return (
    <>
      {datos.length ? (
        <Section header="Ficha">
          {datos.map((x) => <Row key={x.t} title={x.t} value={x.v} />)}
        </Section>
      ) : null}

      {equipo && equipo.length ? (
        <Section header="Equipo" separatorIndent={64}>
          {equipo.map((a) => (
            <Row
              key={a.id}
              title={a.user.name}
              titleStyle={{ fontWeight: '500' }}
              subtitle={ROL[a.user.role] ?? capitalizar(a.user.role)}
              left={<Avatar name={a.user.name} size={36} />}
              right={a.user.id === user?.id ? <Text style={[ios.subhead, { color: c.textMuted }]}>vos</Text> : undefined}
            />
          ))}
        </Section>
      ) : null}

      <Section header="Archivo" separatorIndent={58}>
        <Row
          title="Documentos"
          value={docs ? (docs.length ? `${docs.length} ${docs.length === 1 ? 'archivo' : 'archivos'}` : 'Sin adjuntos') : undefined}
          left={<IconTile color={c.sys.gray}><FileText size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
          chevron
          onPress={() => router.push(`/(tabs)/caballos/${horseId}/documentos` as never)}
        />
        <Row
          title="Genealogía"
          value={pedigri !== undefined ? (tienePedigri ? 'Cargada' : 'Sin pedigrí') : undefined}
          left={<IconTile color={c.sys.indigo}><Network size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
          chevron
          onPress={() => router.push(`/(tabs)/caballos/${horseId}/pedigree` as never)}
        />
      </Section>
    </>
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
