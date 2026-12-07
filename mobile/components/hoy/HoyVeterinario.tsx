import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { Section, SectionTitle, Row, Button, HorseGlyph } from '../ui';
import { AppImage } from '../AppImage';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { vence } from '../../lib/fechas';
import { useDashboard } from '../../hooks/use-dashboard';
import { filasAtencion, FilaAlDia, AgendaVacia, FilaEvento } from './piezas';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import type { Hoy } from '../../../packages/shared/src';

const MAX_ACTIVIDAD = 5;

/**
 * Hoy del veterinario (render `nativo-vet-hoy`): lo vencido o por vencer de los
 * caballos que atiende (con "Certificar" a mano), los turnos de hoy y la
 * actividad sanitaria reciente.
 */
export function HoyVeterinario({ data }: { data: Hoy }) {
  const router = useRouter();
  const { c } = useTheme();
  const { data: dash } = useDashboard();
  const venc = data.bloque?.tipo === 'vencimientos' ? data.bloque : null;
  const actividad = (dash?.recent_health_events ?? []).slice(0, MAX_ACTIVIDAD);

  const filas = filasAtencion({
    atencion: data.atencion,
    router,
    c,
    derecha: (fila) => (fila.kind === 'vacuna' && fila.horse_id ? (
      <Button
        small
        title="Certificar"
        onPress={() => router.push({ pathname: '/certificar', params: { horse_id: fila.horse_id! } } as never)}
        accessibilityLabel={`Certificar ${fila.horse_name ?? ''}`}
        style={{ marginLeft: 8 }}
      />
    ) : undefined),
  });

  const proximos = (venc?.items ?? []).map((item) => (
    <Row
      key={`${item.horse_id}-${item.name}-${item.next_due}`}
      title={item.horse_name}
      titleStyle={{ fontWeight: '600' }}
      subtitle={`${item.name} · ${vence(item.next_due).toLowerCase()}`}
      subtitleStyle={{ color: c.warning }}
      left={item.photo_url
        ? <AppImage source={{ uri: item.photo_url }} style={st.foto} contentFit="cover" />
        : <View style={[st.foto, { backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }]}><HorseGlyph size={22} color={c.textFaint} /></View>}
      chevron
      onPress={() => nav.push(router, Routes.caballoSanidad(item.horse_id))}
    />
  ));

  const todas = [...filas, ...proximos];

  return (
    <View>
      <Section
        header="Vencido o por vencer"
        separatorIndent={72}
        style={{ marginTop: 0 }}
        footer={venc && venc.items.length === 0 && todas.length > 0 ? 'Nada más vence en los próximos 15 días.' : undefined}
      >
        {todas.length > 0 ? todas : <FilaAlDia texto="Nada vence en los próximos 15 días." />}
      </Section>

      {/* ─── Reproducción: sus controles cerca (solo si atiende yeguas en servicio) ─── */}
      <BloqueReproduccion />

      {data.agenda_hoy.length > 0 ? (
        <TurnosHoy turnos={data.agenda_hoy} titulo="Turnos de hoy" accion="Agenda" esVeterinario />
      ) : (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}><AgendaVacia /></View>
      )}

      {actividad.length > 0 ? (
        <>
          <SectionTitle
            title="Actividad sanitaria"
            action="Ver todo"
            onAction={() => nav.push(router, Routes.tabsEventos)}
            style={{ marginTop: 30, marginBottom: 12 }}
          />
          <Section separatorIndent={64} style={{ marginTop: 0 }}>
            {actividad.map((e) => (
              <FilaEvento key={e.id} e={e} onPress={() => router.push(`/eventos/${e.id}` as never)} />
            ))}
          </Section>
        </>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  foto: { width: 44, height: 44, borderRadius: 22 },
});

