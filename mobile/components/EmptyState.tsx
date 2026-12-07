import type { ComponentType, ReactNode } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTheme } from '../lib/theme';
import { Button, ios } from './ui';

/** Cualquier ícono de línea de la app (Lucide o los equinos de `icons/equine`). */
export type IconoEstado = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export interface EmptyStateProps {
  /** Ícono de línea (Lucide o `HorseIcon`). Una sola familia en toda la app. */
  icon: IconoEstado;
  /** Corto: "Sin facturas", "Estás al día". */
  title: string;
  /** Una línea de ayuda: qué va a aparecer acá o qué hacer. */
  message?: string;
  /** Acción opcional. Mostrarla solo si el rol tiene permiso para hacerla. */
  actionLabel?: string;
  onAction?: () => void;
  /** Ícono del botón (p. ej. un "+"). */
  actionIcon?: ReactNode;
  /** `secondary` (tinte suave) por defecto; `gray` para acciones neutras como Reintentar. */
  actionKind?: 'secondary' | 'gray' | 'primary';
  /**
   * `true` dentro de una lista o tarjeta (Agenda, Facturas, Supervisión):
   * menos aire y sin ocupar toda la altura.
   */
  compact?: boolean;
}

/**
 * Estado vacío único de la app (como `ContentUnavailableView` de iOS): ícono
 * de línea gris en un círculo de relleno del sistema, título corto, una línea
 * de ayuda y, si corresponde, un botón píldora. Lo usa también `ErrorState`,
 * así vacío y error se ven iguales.
 */
export function EmptyState({
  icon: Icono, title, message, actionLabel, onAction, actionIcon, actionKind = 'secondary', compact,
}: EmptyStateProps) {
  const { c } = useTheme();
  const lado = compact ? 56 : 72;
  return (
    <Animated.View entering={FadeIn.duration(250)} style={compact ? st.wrapCompact : st.wrap}>
      <View style={[st.circulo, { width: lado, height: lado, borderRadius: lado / 2, backgroundColor: c.surfaceAlt }]}>
        <Icono size={compact ? 26 : 32} color={c.textMuted} strokeWidth={1.8} />
      </View>
      <Text style={[ios.title3, st.titulo, { color: c.text }]} accessibilityRole="header">{title}</Text>
      {message ? <Text style={[ios.subhead, st.mensaje, { color: c.textMuted }]}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Button
          small
          kind={actionKind}
          title={actionLabel}
          icon={actionIcon}
          onPress={onAction}
          style={st.boton}
        />
      ) : null}
    </Animated.View>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 48 },
  wrapCompact: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24 },
  circulo: { alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  titulo: { textAlign: 'center' },
  mensaje: { textAlign: 'center', marginTop: 4, maxWidth: 300 },
  boton: { marginTop: 16, paddingHorizontal: 18 },
});
