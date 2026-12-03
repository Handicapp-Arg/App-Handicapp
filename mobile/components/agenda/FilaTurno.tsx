import { memo, useCallback, useRef } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Check, Trash2 } from 'lucide-react-native';
import { AppImage } from '../AppImage';
import { HorseGlyph, ios } from '../ui';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { hora } from '../../lib/fechas';
import { APPOINTMENT_TYPES, type ServiceAppointment } from '../../hooks/use-agenda';
import { colorTileTurno } from '../FormularioTurno';

const ANCHO_ACCION = 84;

/** Color de la barrita por tipo: el mismo del tile del formulario de turno. */
export const colorDeTurno = colorTileTurno;

/**
 * Fila de turno (lista agrupada): hora, barrita de color por tipo, título y
 * debajo la foto mini del caballo + "Caballo · Profesional". Deslizar a la
 * derecha marca "Hecho"; a la izquierda, "Eliminar". Tocar abre el menú.
 */
export const FilaTurno = memo(function FilaTurno({
  appt, foto, onPress, onComplete, onDelete,
}: {
  appt: ServiceAppointment;
  foto?: string | null;
  onPress: (appt: ServiceAppointment) => void;
  onComplete?: (id: string) => void;
  onDelete?: (id: string) => void;
}) {
  const { c } = useTheme();
  const ref = useRef<SwipeableMethods>(null);
  const detalle = [appt.horse?.name, appt.professional?.trim() || APPOINTMENT_TYPES[appt.type]?.label]
    .filter(Boolean)
    .join(' · ');

  const puedeCompletar = !appt.completed && !!onComplete;

  const izquierda = useCallback(() => (
    <Pressable
      style={[st.accion, { backgroundColor: c.sys.green }]}
      onPress={() => { haptic.success(); ref.current?.close(); onComplete?.(appt.id); }}
      accessibilityRole="button"
      accessibilityLabel="Marcar como hecho"
    >
      <Check size={20} color="#FFFFFF" strokeWidth={2.6} />
      <Text style={st.accionTexto}>Hecho</Text>
    </Pressable>
  ), [c.sys.green, onComplete, appt.id]);

  const derecha = useCallback(() => (
    <Pressable
      style={[st.accion, { backgroundColor: c.sys.red }]}
      onPress={() => { ref.current?.close(); onDelete?.(appt.id); }}
      accessibilityRole="button"
      accessibilityLabel="Eliminar turno"
    >
      <Trash2 size={20} color="#FFFFFF" strokeWidth={2.4} />
      <Text style={st.accionTexto}>Eliminar</Text>
    </Pressable>
  ), [c.sys.red, onDelete, appt.id]);

  const fila = (
    <Pressable
      onPress={() => { haptic.selection(); onPress(appt); }}
      style={({ pressed }) => [
        st.fila,
        { backgroundColor: pressed ? (c.isDark ? c.elevated : '#E5E5EA') : c.surface },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${hora(appt.scheduled_at)}, ${appt.title}${detalle ? `, ${detalle}` : ''}${appt.completed ? ', hecho' : ''}`}
    >
      <Text style={[st.hora, { color: appt.completed ? c.textMuted : c.text }]}>{hora(appt.scheduled_at)}</Text>
      <View style={[st.barra, { backgroundColor: colorDeTurno(appt.type, c), opacity: appt.completed ? 0.4 : 1 }]} />
      <View style={st.cuerpo}>
        <Text
          style={[ios.body, { color: appt.completed ? c.textMuted : c.text }, appt.completed && st.tachado]}
          numberOfLines={1}
        >
          {appt.title}
        </Text>
        {detalle ? (
          <View style={st.detalle}>
            {appt.horse ? (
              foto
                ? <AppImage source={{ uri: foto }} style={st.mini} contentFit="cover" />
                : <View style={[st.mini, st.miniVacia, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={11} color={c.textMuted} /></View>
            ) : null}
            <Text style={[ios.footnote, { color: c.textMuted, flexShrink: 1 }]} numberOfLines={1}>{detalle}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );

  if (!puedeCompletar && !onDelete) return fila;
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={2}
      overshootLeft={false}
      overshootRight={false}
      leftThreshold={40}
      rightThreshold={40}
      renderLeftActions={puedeCompletar ? izquierda : undefined}
      renderRightActions={onDelete ? derecha : undefined}
      onSwipeableWillOpen={() => haptic.selection()}
    >
      {fila}
    </ReanimatedSwipeable>
  );
});

const st = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', minHeight: 66, paddingVertical: 11, paddingHorizontal: 16, gap: 12 },
  hora: { width: 48, fontSize: 17, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  barra: { width: 4, alignSelf: 'stretch', borderRadius: 2, minHeight: 38 },
  cuerpo: { flex: 1, minWidth: 0 },
  tachado: { textDecorationLine: 'line-through' },
  detalle: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  mini: { width: 18, height: 18, borderRadius: 9 },
  miniVacia: { alignItems: 'center', justifyContent: 'center' },
  accion: { width: ANCHO_ACCION, alignItems: 'center', justifyContent: 'center', gap: 4 },
  accionTexto: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
