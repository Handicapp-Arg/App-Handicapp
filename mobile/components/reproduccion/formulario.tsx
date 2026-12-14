import { useRef } from 'react';
import { Alert, Text, View } from 'react-native';
import { useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { Section } from '../ui';
import { ios } from '../ui/type';
import { useTheme } from '../../lib/theme';
import { diaISO } from '../../lib/fechas';

/** Hoy como 'YYYY-MM-DD' (local). */
export function hoyISO(): string {
  return diaISO(new Date());
}

/** Días entre dos fechas 'YYYY-MM-DD' (b - a). */
export function diasEntre(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** 'YYYY-MM-DD' → Date al mediodía (para los límites del DatePicker). */
export function aDate(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

/**
 * Guardia de "¿descartar?" de las hojas de alta: si el formulario está sucio
 * y se cierra (Cancelar, gesto), pregunta. Devuelve la marca para no
 * preguntar después de guardar.
 */
export function useGuardiaDescartar(sucio: boolean) {
  const navigation = useNavigation();
  const guardado = useRef(false);
  // `usePreventRemove` frena también el gesto nativo (deslizar la hoja).
  usePreventRemove(sucio, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar?', 'Vas a perder lo que cargaste.', [
      { text: 'Seguir', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  return guardado;
}

/** Línea de error de las hojas, debajo del formulario. */
export function ErrorForm({ texto }: { texto: string }) {
  const { c } = useTheme();
  if (!texto) return null;
  return <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, paddingTop: 10 }]}>{texto}</Text>;
}

/** Sección con un control (segmentado) que ocupa la fila con aire. */
export function SeccionControl({ header, footer, children }: { header?: string; footer?: string; children: React.ReactNode }) {
  return (
    <Section header={header} footer={footer}>
      <View style={{ padding: 12 }}>{children}</View>
    </Section>
  );
}

/** El motivo que manda el backend ("El control no puede ser en el futuro"), o uno genérico. */
export function mensajeError(err: unknown): string {
  const m = (err as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
  return (Array.isArray(m) ? m[0] : m) || 'No se pudo guardar. Probá de nuevo.';
}
