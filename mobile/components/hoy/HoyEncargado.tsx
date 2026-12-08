import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { CalendarDays, ClipboardCheck, CircleCheck } from 'lucide-react-native';

import { Section, Row, IconTile, HorseGlyph, ios } from '../ui';
import { AppImage } from '../AppImage';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { useHorses } from '../../hooks/use-horses';
import { filasAtencion, FilaAlDia, useResumenRutinas, TarjetaRutinas } from './piezas';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import type { Hoy } from '../../../packages/shared/src';

/** Tareas pendientes que se nombran en la bajada de cada caballo. */
const MAX_TAREAS_NOMBRADAS = 3;

/** Título 2 con una cifra a la derecha ("Falta hacer   11"). */
function TituloConCifra({ titulo, cifra, alerta }: { titulo: string; cifra?: number; alerta?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={st.titulo}>
      <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">{titulo}</Text>
      {cifra ? <Text style={[ios.body, { color: alerta ? c.danger : c.textMuted, fontWeight: alerta ? '600' : '400' }]}>{cifra}</Text> : null}
    </View>
  );
}

/**
 * Hoy del encargado (render `nativo-encargado-hoy`): arriba la rutina de hoy
 * con los anillos (abre la app para supervisar, ADR 0001), después qué falta
 * hacer por caballo, las alertas sanitarias y la caballeriza.
 */
export function HoyEncargado({ data }: { data: Hoy }) {
  const router = useRouter();
  const { c } = useTheme();
  const { user } = useAuth();
  const { data: horses } = useHorses();
  const resumen = useResumenRutinas(horses);
  const filas = filasAtencion({ atencion: data.atencion, router, c });
  // La fila "Vacunas sin cargar" también es algo para atender: si se lista, cuenta.
  const alertas = data.atencion.filas.length + data.atencion.mas + (data.atencion.sin_cargar_caballos > 0 ? 1 : 0);
  const faltan = resumen.total - resumen.hechas;
  const turnos = data.agenda_hoy;
  const sup = data.bloque?.tipo === 'supervision' ? data.bloque : null;

  return (
    <View>
      {(horses?.length ?? 0) > 0 ? (
        <View style={{ paddingHorizontal: 16 }}>
          <TarjetaRutinas
            resumen={resumen}
            onPress={puedeVer(user?.role, 'supervision') ? () => nav.push(router, Routes.supervision) : undefined}
          />
        </View>
      ) : null}

      {/* ─── Falta hacer ─── */}
      {resumen.porCaballo.length > 0 ? (
        <>
          <TituloConCifra titulo="Falta hacer" cifra={faltan} />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>
            {resumen.porCaballo.map(({ horse, rutina }) => {
              const pendientes = (rutina?.tareas ?? []).filter((t) => !t.hecha);
              const completo = !!rutina && pendientes.length === 0;
              const atrasado = !!rutina && rutina.hechas < rutina.total / 2;
              return (
                <Row
                  key={horse.id}
                  title={horse.name}
                  titleStyle={{ fontWeight: '600' }}
                  subtitle={rutina
                    ? (completo ? 'Todo hecho por hoy' : pendientes.slice(0, MAX_TAREAS_NOMBRADAS).map((t) => t.label).join(' · '))
                    : 'Cargando…'}
                  subtitleStyle={completo ? { color: c.success } : undefined}
                  value={rutina ? `${rutina.hechas} de ${rutina.total}` : undefined}
                  valueStyle={atrasado ? { color: c.warning } : undefined}
                  left={horse.image_url
                    ? <AppImage source={{ uri: horse.image_url }} style={st.foto} contentFit="cover" />
                    : <View style={[st.foto, { backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }]}><HorseGlyph size={22} color={c.textFaint} /></View>}
                  right={completo ? <CircleCheck size={20} color={c.success} strokeWidth={2.4} style={{ marginLeft: 8 }} /> : undefined}
                  chevron
                  onPress={() => nav.push(router, `/(tabs)/caballos/${horse.id}/rutina`)}
                />
              );
            })}
          </Section>
        </>
      ) : null}

      {/* ─── Alertas sanitarias ─── */}
      <TituloConCifra titulo="Alertas sanitarias" cifra={alertas} alerta />
      <Section separatorIndent={72} style={{ marginTop: 0 }}>
        {filas.length > 0 ? filas : <FilaAlDia texto="Sin vacunas vencidas." />}
      </Section>

      {turnos.length > 0 ? <TurnosHoy turnos={turnos} titulo="Turnos de hoy" /> : null}

      {/* ─── Haras (si el encargado administra un haras) ─── */}
      <BloqueReproduccion />

      {/* ─── Caballeriza ─── */}
      <Section header="Caballeriza" separatorIndent={58} style={{ marginTop: 28 }}>
        {puedeVer(user?.role, 'supervision') ? (
          <Row
            title="Supervisión"
            subtitle={sup ? `${sup.activity_today === 1 ? '1 actividad' : `${sup.activity_today} actividades`} hoy · por caballo y por persona` : 'Por caballo, por persona y actividad'}
            subtitleStyle={ios.footnote}
            left={<IconTile color={c.sys.indigo}><ClipboardCheck size={18} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
            chevron
            onPress={() => nav.push(router, Routes.supervision)}
          />
        ) : null}
        <Row
          title="Turnos de hoy"
          left={<IconTile color={c.sys.red}><CalendarDays size={18} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
          value={turnos.length === 0 ? 'Ninguno' : String(turnos.length)}
          chevron
          onPress={() => nav.push(router, Routes.inicioAgenda)}
        />
      </Section>
    </View>
  );
}

const st = StyleSheet.create({
  titulo: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    paddingHorizontal: 20, marginTop: 30, marginBottom: 12,
  },
  foto: { width: 44, height: 44, borderRadius: 22 },
});
