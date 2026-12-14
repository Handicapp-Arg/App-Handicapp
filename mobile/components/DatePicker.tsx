import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import RNDateTimePicker from '@react-native-community/datetimepicker';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTheme } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { fechaHumana, diaISO, hora } from '../lib/fechas';
import { ios, ui } from './ui/type';

interface Props {
  label: string;
  value: string;          // YYYY-MM-DD or ''
  onChange: (date: string) => void;
  placeholder?: string;
  maxDate?: Date;
  minDate?: Date;
}

function toDate(s: string): Date {
  return s ? new Date(s + 'T12:00:00') : new Date();
}

/**
 * Fila de fecha como en Calendario de iOS: etiqueta a la izquierda y el valor
 * en una píldora gris a la derecha. Al tocarla:
 * - iOS: se despliega debajo el calendario nativo (inline), dentro de la misma
 *   celda de la lista agrupada. Se vuelve a tocar la píldora para plegarlo.
 * - Android: el diálogo nativo del sistema.
 *
 * Pensada para vivir dentro de un `Section` del kit (no dibuja fondo propio).
 */
export function DatePicker({ label, value, onChange, placeholder = 'Elegir', maxDate, minDate }: Props) {
  const { c } = useTheme();
  const [show, setShow] = useState(false);
  const texto = value ? fechaHumana(value) : placeholder;

  const alternar = () => { haptic.selection(); setShow((v) => !v); };

  return (
    <View>
      <View style={s.row}>
        <Text style={[ios.body, { color: c.text, flex: 1 }]} numberOfLines={1}>{label}</Text>
        <Pressable
          onPress={alternar}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? texto : 'sin elegir'}`}
          accessibilityState={{ expanded: show }}
          style={[s.pill, { backgroundColor: c.surfaceAlt }]}
        >
          <Text style={[ios.body, { color: show ? c.brand : value ? c.text : c.textFaint }]} numberOfLines={1}>
            {texto}
          </Text>
        </Pressable>
      </View>

      {show && Platform.OS === 'ios' ? (
        <Animated.View entering={FadeIn.duration(180)}>
        <RNDateTimePicker
          value={toDate(value)}
          mode="date"
          display="inline"
          locale="es-AR"
          accentColor={c.brand}
          themeVariant={c.isDark ? 'dark' : 'light'}
          maximumDate={maxDate}
          minimumDate={minDate}
          onChange={(_, selected) => { if (selected) { haptic.selection(); onChange(diaISO(selected)); } }}
          style={s.inline}
        />
        </Animated.View>
      ) : null}

      {show && Platform.OS !== 'ios' ? (
        <RNDateTimePicker
          value={toDate(value)}
          mode="date"
          display="default"
          maximumDate={maxDate}
          minimumDate={minDate}
          onChange={(e, selected) => {
            setShow(false);
            if (e.type === 'set' && selected) onChange(diaISO(selected));
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Fila de hora con la misma pieza que `DatePicker`: etiqueta a la izquierda y
 * la hora en una píldora gris. iOS despliega la rueda debajo, en la misma
 * celda; Android abre el reloj del sistema. Solo importan hora y minutos.
 */
export function TimePicker({ label, value, onChange }: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
}) {
  const { c } = useTheme();
  const [show, setShow] = useState(false);
  const texto = hora(value.toISOString());

  return (
    <View>
      <View style={s.row}>
        <Text style={[ios.body, { color: c.text, flex: 1 }]} numberOfLines={1}>{label}</Text>
        <Pressable
          onPress={() => { haptic.selection(); setShow((v) => !v); }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${texto}`}
          accessibilityState={{ expanded: show }}
          style={[s.pill, { backgroundColor: c.surfaceAlt }]}
        >
          <Text style={[ios.body, { color: show ? c.brand : c.text, fontVariant: ['tabular-nums'] }]}>{texto}</Text>
        </Pressable>
      </View>

      {show ? (
        <Animated.View entering={Platform.OS === 'ios' ? FadeIn.duration(180) : undefined}>
        <RNDateTimePicker
          value={value}
          mode="time"
          is24Hour
          locale="es-AR"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          textColor={c.text}
          themeVariant={c.isDark ? 'dark' : 'light'}
          onChange={(e, selected) => {
            // Android: el diálogo se cierra solo. iOS: la rueda queda abierta
            // hasta que se vuelve a tocar la píldora.
            if (Platform.OS !== 'ios') setShow(false);
            if (selected && (Platform.OS === 'ios' || e.type === 'set')) onChange(selected);
          }}
        />
        </Animated.View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingVertical: 8, paddingHorizontal: 16, gap: 12 },
  pill: { borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6 },
  inline: { marginHorizontal: 8, marginBottom: 8 },
});
