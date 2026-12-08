import { View, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { Activity, CalendarDays, Users } from 'lucide-react-native';

import { Section, SectionTitle, Row, IconTile, HorseGlyph, ios } from '../ui';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { hora } from '../../lib/fechas';
import { useHorses } from '../../hooks/use-horses';
import { useDashboard } from '../../hooks/use-dashboard';
import {
  filasAtencion, Contador, CirculoOk, HojaCalendario, useResumenRutinas, TarjetaRutinas,
} from './piezas';
import { FilasFeed } from './FilasFeed';
import { EmptyState } from '../EmptyState';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import { mesLargoActual } from './formato';
import type { Hoy } from '../../../packages/shared/src';

const MAX_FEED = 5;

/**
 * Hoy del establecimiento (render `nativo-hoy-establecimiento`): contadores de
 * Alertas y Agenda, Supervisión con los anillos de la rutina de hoy, la
 * actividad de la caballeriza y el resumen del establecimiento.
 */
export function HoyEstablecimiento({ data }: { data: Hoy }) {
  const router = useRouter();
  const { c } = useTheme();
  const { user } = useAuth();
  const { data: horses } = useHorses();
  const { data: dash } = useDashboard();
  const resumen = useResumenRutinas(horses);

  const sup = data.bloque?.tipo === 'supervision' ? data.bloque : null;
  // La fila "Vacunas sin cargar" también es algo para atender: si se lista, cuenta.
  const alertas = data.atencion.filas.length + data.atencion.mas + (data.atencion.sin_cargar_caballos > 0 ? 1 : 0);
  const filas = filasAtencion({ atencion: data.atencion, router, c });
  const turnos = data.agenda_hoy;
  const proximo = turnos.find((t) => !t.completed);
  const mes = mesLargoActual();

  return (
    <View>
      {/* ─── Contadores ─── */}
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16 }}>
        <Contador
          rotulo="Alertas"
          icono={alertas === 0 ? <CirculoOk /> : <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.sys.red, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>!</Text></View>}
          numero={String(alertas)}
          bajada={(
            <Text style={[ios.footnote, { color: alertas === 0 ? c.success : c.danger, fontWeight: '600' }]} numberOfLines={2}>
              {alertas === 0 ? 'Está todo al día' : alertas === 1 ? 'Requiere atención' : 'Requieren atención'}
            </Text>
          )}
          onPress={() => nav.push(router, Routes.caballosAtencion)}
        />
        <Contador
          rotulo="Agenda"
          icono={<HojaCalendario size={40} />}
          numero={String(turnos.length)}
          sufijo={turnos.length === 1 ? 'turno' : 'turnos'}
          bajada={proximo ? `Próximo ${hora(proximo.scheduled_at)}` : turnos.length > 0 ? 'Todos completados' : 'Sin turnos hoy'}
          onPress={() => nav.push(router, Routes.inicioAgenda)}
        />
      </View>

      {/* ─── Requiere atención (solo si hay algo) ─── */}
      {filas.length > 0 ? (
        <Section header="Requiere atención" separatorIndent={72}>{filas}</Section>
      ) : null}

      {/* ─── Haras (solo si administra un haras) ─── */}
      <BloqueReproduccion />

      {/* ─── Supervisión ─── */}
      {puedeVer(user?.role, 'supervision') ? (
        <>
          <SectionTitle
            title="Supervisión"
            action="Ver todo"
            onAction={() => nav.push(router, Routes.supervision)}
            style={{ marginTop: 30, marginBottom: 12 }}
          />
          {(horses?.length ?? 0) > 0 ? (
            <View style={{ paddingHorizontal: 16 }}>
              <TarjetaRutinas resumen={resumen} onPress={() => nav.push(router, Routes.supervision)} />
            </View>
          ) : null}
        </>
      ) : null}

      {sup ? (
        <Section header="Actividad de la caballeriza" separatorIndent={64}>
          {sup.feed.length > 0
            ? FilasFeed({ feed: sup.feed.slice(0, MAX_FEED), router })
            : <EmptyState compact icon={Activity} title="Sin actividad todavía" message="Rutinas, fotos y entrenamientos del equipo aparecen acá." />}
        </Section>
      ) : null}

      {turnos.length > 0 ? <TurnosHoy turnos={turnos} titulo="Turnos de hoy" /> : null}

      {/* ─── Establecimiento ─── */}
      <SectionTitle title="Establecimiento" style={{ marginTop: 30, marginBottom: 12 }} />
      <Section separatorIndent={58} style={{ marginTop: 0 }}>
        <Row
          title="Caballos"
          left={<IconTile color={c.brand}><HorseGlyph size={18} color="#FFFFFF" /></IconTile>}
          value={String(sup?.horses_total ?? horses?.length ?? 0)}
          chevron
          onPress={() => nav.push(router, Routes.tabsCaballos)}
        />
        {sup ? (
          <Row
            title="Actividad de hoy"
            left={<IconTile color={c.sys.green}><Activity size={18} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
            value={String(sup.activity_today)}
            chevron
            onPress={() => nav.push(router, Routes.supervision)}
          />
        ) : null}
        {dash?.monthly_events_count != null ? (
          <Row
            title={`Eventos en ${mes}`}
            left={<IconTile color={c.sys.red}><CalendarDays size={18} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
            value={String(dash.monthly_events_count)}
            chevron
            onPress={() => nav.push(router, Routes.tabsEventos)}
          />
        ) : null}
        {puedeVer(user?.role, 'organizacion') ? (
          <Row
            title="Equipo"
            left={<IconTile color={c.sys.blue}><Users size={18} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
            chevron
            onPress={() => nav.push(router, Routes.organizacion)}
          />
        ) : null}
      </Section>
    </View>
  );
}
