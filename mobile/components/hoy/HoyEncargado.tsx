import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { CalendarDays, ClipboardCheck } from 'lucide-react-native';

import { Card, Section, SectionTitle, Row, ios } from '../ui';
import { Skeleton } from '../Skeleton';
import { EmptyState } from '../EmptyState';
import { HorseIcon } from '../icons/equine';
import { FotoCaballo } from '../campo/piezas';
import { EstadoRutina, textoFalta } from '../gestion/BarrasRutina';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { useHorses } from '../../hooks/use-horses';
import { filasAtencion, useResumenRutinas, TarjetaRutinas, TileMono, AgendaVacia } from './piezas';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import type { Hoy } from '../../../packages/shared/src';

/** Caballos que se listan en "Falta hacer" (el resto, en "Ver todo"). */
const MAX_CABALLOS = 5;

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
      ) : horses ? (
        // Sin caballos: el mismo vacío que el resto de los roles (el encargado no los da de alta).
        <Card style={{ marginHorizontal: 16 }}>
          <EmptyState
            compact
            icon={HorseIcon}
            title="Sin caballos"
            message="Cuando la caballeriza sume caballos, vas a ver su rutina acá."
          />
        </Card>
      ) : null}

      {/* ─── Falta hacer ─── */}
      {porFalta.length > 0 ? (
        <>
          <SectionTitle
            title={!resumen.cargando && faltan === 0 ? 'Rutina completa' : 'Falta hacer'}
            cifra={resumen.cargando ? undefined : faltan}
            action={verSupervision && porFalta.length > MAX_CABALLOS ? 'Ver todo' : undefined}
            onAction={irSupervision}
            style={TITULO}
          />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>
            {visibles.map(({ horse, rutina, pendientes }) => {
              const foto = <FotoCaballo uri={horse.image_url} nombre={horse.name} size={44} />;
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
          <SectionTitle title="Requiere atención" cifra={alertas} alerta style={TITULO} />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>{filas}</Section>
        </>
      ) : null}

      {turnos.length > 0 ? (
        <TurnosHoy turnos={turnos} titulo="Agenda de hoy" />
      ) : (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}><AgendaVacia /></View>
      )}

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

/** Mismo aire que los títulos de sección del resto de Hoy. */
const TITULO = { marginTop: 30, marginBottom: 12 };
