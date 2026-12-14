import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { CalendarDays, ClipboardCheck } from 'lucide-react-native';

import { Section, Row, HorseGlyph, ios } from '../ui';
import { AppImage } from '../AppImage';
import { Skeleton } from '../Skeleton';
import { EstadoRutina, textoFalta } from '../gestion/BarrasRutina';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { useHorses } from '../../hooks/use-horses';
import { filasAtencion, useResumenRutinas, TarjetaRutinas, TileMono } from './piezas';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import type { Hoy } from '../../../packages/shared/src';

/** Caballos que se listan en "Falta hacer" (el resto, en "Ver todo"). */
const MAX_CABALLOS = 5;

/** Título 2 con una cifra al lado ("Falta hacer  11") y, si hace falta, "Ver todo". */
function TituloConCifra({ titulo, cifra, alerta, onVerTodo }: {
  titulo: string; cifra?: number; alerta?: boolean; onVerTodo?: () => void;
}) {
  const { c } = useTheme();
  return (
    <View style={st.titulo}>
      <View style={st.tituloIzq}>
        <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">{titulo}</Text>
        {cifra ? <Text style={[ios.title3, st.cifra, { color: alerta ? c.danger : c.textFaint }]}>{cifra}</Text> : null}
      </View>
      {onVerTodo ? (
        <Pressable onPress={() => { haptic.selection(); onVerTodo(); }} hitSlop={10} accessibilityRole="button">
          <Text style={[ios.body, { color: c.brand }]}>Ver todo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Hoy del encargado (render `nativo-encargado-hoy`): arriba la rutina de hoy en
 * la tarjeta de estado con sus barras (abre la app para supervisar, ADR 0001),
 * después qué le falta a cada caballo en palabras (los que más deben primero,
 * hasta cinco), las alertas sanitarias y la caballeriza.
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
  const verSupervision = puedeVer(user?.role, 'supervision');
  const irSupervision = () => nav.push(router, Routes.supervision);

  // Primero a los que más les falta; los completos, al final.
  const porFalta = resumen.porCaballo
    .map(({ horse, rutina }) => ({ horse, rutina, pendientes: (rutina?.tareas ?? []).filter((t) => !t.hecha) }))
    .sort((a, b) => b.pendientes.length - a.pendientes.length);
  const visibles = porFalta.slice(0, MAX_CABALLOS);

  return (
    <View>
      {(horses?.length ?? 0) > 0 ? (
        <View style={{ paddingHorizontal: 16 }}>
          <TarjetaRutinas resumen={resumen} onPress={verSupervision ? irSupervision : undefined} />
        </View>
      ) : null}

      {/* ─── Falta hacer ─── */}
      {porFalta.length > 0 ? (
        <>
          <TituloConCifra
            titulo={!resumen.cargando && faltan === 0 ? 'Rutina completa' : 'Falta hacer'}
            cifra={resumen.cargando ? undefined : faltan}
            onVerTodo={verSupervision && porFalta.length > MAX_CABALLOS ? irSupervision : undefined}
          />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>
            {visibles.map(({ horse, rutina, pendientes }) => {
              const foto = horse.image_url
                ? <AppImage source={{ uri: horse.image_url }} style={st.foto} contentFit="cover" />
                : <View style={[st.foto, { backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }]}><HorseGlyph size={22} color={c.textFaint} /></View>;
              if (!rutina) {
                // Misma silueta que la fila cargada: no salta al llegar la rutina.
                return (
                  <Row
                    key={horse.id}
                    title={horse.name}
                    titleStyle={{ fontWeight: '600' }}
                    left={foto}
                    minHeight={66}
                    right={<Skeleton width={64} height={20} borderRadius={10} />}
                  />
                );
              }
              const sub = textoFalta(pendientes.map((t) => t.label));
              return (
                <Row
                  key={horse.id}
                  title={horse.name}
                  titleStyle={{ fontWeight: '600' }}
                  subtitle={sub || undefined}
                  subtitleStyle={ios.footnote}
                  minHeight={66}
                  left={foto}
                  right={<EstadoRutina faltan={pendientes.length} style={{ marginLeft: 8 }} />}
                  onPress={() => nav.push(router, `/(tabs)/caballos/${horse.id}/rutina`)}
                  accessibilityLabel={`${horse.name}. ${pendientes.length === 0 ? 'Completo' : sub}`}
                />
              );
            })}
          </Section>
        </>
      ) : null}

      {/* ─── Requiere atención: alertas sanitarias (solo si hay) ─── */}
      {filas.length > 0 ? (
        <>
          <TituloConCifra titulo="Requiere atención" cifra={alertas} alerta />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>{filas}</Section>
        </>
      ) : null}

      {turnos.length > 0 ? <TurnosHoy turnos={turnos} titulo="Agenda de hoy" /> : null}

      {/* ─── Haras (si el encargado administra un haras) ─── */}
      <BloqueReproduccion />

      {/* ─── Caballeriza ─── */}
      <Section header="Caballeriza" separatorIndent={58} style={{ marginTop: 28 }}>
        {verSupervision ? (
          <Row
            title="Supervisión"
            left={<TileMono size={30}><ClipboardCheck size={18} color={c.text} strokeWidth={2.2} /></TileMono>}
            chevron
            onPress={irSupervision}
          />
        ) : null}
        <Row
          title="Agenda"
          left={<TileMono size={30}><CalendarDays size={18} color={c.text} strokeWidth={2.2} /></TileMono>}
          value={turnos.length === 0 ? undefined : String(turnos.length)}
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
  tituloIzq: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  cifra: { fontVariant: ['tabular-nums'] },
  foto: { width: 44, height: 44, borderRadius: 12 },
});
