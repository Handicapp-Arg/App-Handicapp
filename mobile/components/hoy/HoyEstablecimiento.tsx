import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Activity, CalendarDays, Check, TriangleAlert, Users } from 'lucide-react-native';

import { Section, SectionTitle, Row, HorseGlyph } from '../ui';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { hora } from '../../lib/fechas';
import { useHorses } from '../../hooks/use-horses';
import { useDashboard } from '../../hooks/use-dashboard';
import {
  filasAtencion, Contador, IconoMono, HojaCalendario, TileMono, TarjetaEstado,
  useResumenRutinas, TarjetaRutinas,
} from './piezas';
import { BloquesHoy } from './FilasFeed';
import { BloqueReproduccion } from './BloqueReproduccion';
import { mesLargoActual } from './formato';
import type { Hoy } from '../../../packages/shared/src';

/**
 * Hoy del establecimiento (render `nativo-hoy-establecimiento`): la tarjeta de
 * estado con la rutina de hoy (barras por categoría), los contadores de Alertas
 * y Agenda, lo que requiere atención, y la actividad de la caballeriza SOLO de
 * hoy en dos bloques cortos (Pendiente / Hecho). Cierra el resumen del
 * establecimiento.
 */
export function HoyEstablecimiento({ data }: { data: Hoy }) {
  const router = useRouter();
  const { c } = useTheme();
  const { user } = useAuth();
  const { data: horses } = useHorses();
  const { data: dash } = useDashboard();
  const resumen = useResumenRutinas(horses);

  const sup = data.bloque?.tipo === 'supervision' ? data.bloque : null;
  const verSupervision = puedeVer(user?.role, 'supervision');
  const irSupervision = () => nav.push(router, Routes.supervision);
  // La fila "Vacunas sin cargar" también es algo para atender: si se lista, cuenta.
  const alertas = data.atencion.filas.length + data.atencion.mas + (data.atencion.sin_cargar_caballos > 0 ? 1 : 0);
  const filas = filasAtencion({ atencion: data.atencion, router, c });
  const turnos = data.agenda_hoy;
  const proximo = turnos.find((t) => !t.completed);
  const hayCaballos = (horses?.length ?? sup?.horses_total ?? 0) > 0;

  return (
    <View>
      {/* ─── Estado del día: la rutina (o, sin caballos, las alertas) ─── */}
      <View style={{ paddingHorizontal: 16 }}>
        {hayCaballos ? (
          <TarjetaRutinas resumen={resumen} onPress={verSupervision ? irSupervision : undefined} />
        ) : (
          <TarjetaEstado
            rotulo="Hoy"
            titulo={horses ? 'Sin caballos' : undefined}
            numero={horses ? undefined : '—'}
            onPress={horses ? () => nav.push(router, Routes.tabsCaballos) : undefined}
          />
        )}
      </View>

      {/* ─── Contadores ─── */}
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12 }}>
        <Contador
          rotulo="Alertas"
          icono={(
            <IconoMono>
              {alertas === 0
                ? <Check size={18} color={c.text} strokeWidth={2.6} />
                : <TriangleAlert size={18} color={c.text} strokeWidth={2.2} />}
            </IconoMono>
          )}
          numero={String(alertas)}
          numeroColor={alertas > 0 ? c.danger : undefined}
          onPress={() => nav.push(router, Routes.caballosAtencion)}
          accessibilityLabel={alertas === 0 ? 'Sin alertas' : `${alertas} alertas`}
        />
        <Contador
          rotulo="Turnos"
          icono={<HojaCalendario size={36} />}
          numero={String(turnos.length)}
          bajada={proximo ? `Próximo ${hora(proximo.scheduled_at)}` : undefined}
          onPress={() => nav.push(router, Routes.inicioAgenda)}
        />
      </View>

      {/* ─── Requiere atención (solo si hay algo) ─── */}
      {filas.length > 0 ? (
        <>
          <SectionTitle title="Requiere atención" style={{ marginTop: 30, marginBottom: 12 }} />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>{filas}</Section>
        </>
      ) : null}

      {/* ─── Haras (solo si administra un haras) ─── */}
      <BloqueReproduccion />

      {/* ─── Actividad de hoy: Pendiente y Hecho ─── */}
      {sup ? (
        <BloquesHoy sup={sup} resumen={resumen} turnos={turnos} verTodo={verSupervision ? irSupervision : undefined} />
      ) : null}

      {/* ─── Establecimiento ─── */}
      <SectionTitle title="Establecimiento" style={{ marginTop: 30, marginBottom: 12 }} />
      <Section separatorIndent={58} style={{ marginTop: 0 }}>
        <Row
          title="Caballos"
          left={<TileMono size={30}><HorseGlyph size={18} color={c.text} /></TileMono>}
          value={String(sup?.horses_total ?? horses?.length ?? 0)}
          chevron
          onPress={() => nav.push(router, Routes.tabsCaballos)}
        />
        {verSupervision ? (
          <Row
            title="Supervisión"
            left={<TileMono size={30}><Activity size={18} color={c.text} strokeWidth={2.2} /></TileMono>}
            chevron
            onPress={irSupervision}
          />
        ) : null}
        {dash?.monthly_events_count != null ? (
          <Row
            title={`Eventos de ${mesLargoActual()}`}
            left={<TileMono size={30}><CalendarDays size={18} color={c.text} strokeWidth={2.2} /></TileMono>}
            value={String(dash.monthly_events_count)}
            chevron
            onPress={() => nav.push(router, Routes.tabsEventos)}
          />
        ) : null}
        {puedeVer(user?.role, 'organizacion') ? (
          <Row
            title="Equipo"
            left={<TileMono size={30}><Users size={18} color={c.text} strokeWidth={2.2} /></TileMono>}
            chevron
            onPress={() => nav.push(router, Routes.organizacion)}
          />
        ) : null}
      </Section>
    </View>
  );
}
