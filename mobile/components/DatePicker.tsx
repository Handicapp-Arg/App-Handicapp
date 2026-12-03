import { useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import RNDateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { fechaHumana, diaISO } from '../lib/fechas';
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

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingVertical: 8, paddingHorizontal: 16, gap: 12 },
  pill: { borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6 },
  inline: { marginHorizontal: 8, marginBottom: 8 },
});
