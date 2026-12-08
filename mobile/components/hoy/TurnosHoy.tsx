import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';

import { Section, SectionTitle, Row, ios } from '../ui';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { hora } from '../../lib/fechas';
import { APPOINTMENT_TYPES, makeAppointmentTypeColors } from '../../hooks/use-agenda';
import type { HoyTurno } from '../../../packages/shared/src';

/**
 * Turnos de hoy como lista agrupada: hora en negrita, barrita del color del
 * tipo, título y "caballo · profesional" (con la caballeriza para el
 * veterinario, que atiende en varias). Cada fila abre su turno, también los
 * completados, igual que desde la pestaña Agenda.
 */
export function TurnosHoy({ turnos, titulo, accion = 'Ver agenda', esVeterinario = false }: {
  turnos: HoyTurno[];
  titulo: string;
  accion?: string;
  esVeterinario?: boolean;
}) {
  const router = useRouter();
  const { c } = useTheme();
  const colores = useMemo(() => makeAppointmentTypeColors(c), [c]);

  return (
    <>
      <SectionTitle
        title={titulo}
        action={accion}
        onAction={() => nav.push(router, Routes.inicioAgenda)}
        style={{ marginTop: 30, marginBottom: 12 }}
      />
      <Section separatorIndent={87} style={{ marginTop: 0 }}>
        {turnos.map((t) => {
          const tipo = (APPOINTMENT_TYPES[t.type] ?? APPOINTMENT_TYPES.otro).label;
          const nombre = t.title?.trim() || tipo;
          const quien = [t.horse_name, t.professional, esVeterinario ? t.caballeriza : null].filter(Boolean).join(' · ');
          const color = (colores[t.type] ?? colores.otro).text;
          return (
            <Row
              key={t.id}
              title={nombre}
              titleStyle={t.completed ? { textDecorationLine: 'line-through', color: c.textMuted } : undefined}
              subtitle={quien || undefined}
              subtitleStyle={ios.footnote}
              left={(
                <View style={st.izq}>
                  <Text style={[ios.headline, st.hora, { color: c.text }]} numberOfLines={1}>{hora(t.scheduled_at)}</Text>
                  <View style={[st.barra, { backgroundColor: color }]} />
                </View>
              )}
              right={t.completed ? <Check size={20} color={c.success} strokeWidth={2.6} /> : undefined}
              chevron={!t.completed}
              onPress={() => nav.push(router, Routes.agendaEditar(t.id))}
              accessibilityLabel={`${hora(t.scheduled_at)}, ${nombre}, ${quien}${t.completed ? ', completado' : ''}`}
            />
          );
        })}
      </Section>
    </>
  );
}

const st = StyleSheet.create({
  izq: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hora: { minWidth: 52, fontVariant: ['tabular-nums'] },
  barra: { width: 3, height: 34, borderRadius: 2 },
});
