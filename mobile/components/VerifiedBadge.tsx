import { View, StyleSheet } from 'react-native';
import { BadgeCheck } from 'lucide-react-native';
import { useTheme } from '../lib/theme';

/**
 * Badges de verificación de HandicApp.
 *
 * - VetVerifiedBadge: check azul estilo redes sociales, va junto al nombre de
 *   un veterinario cuya matrícula fue aprobada. Usar SIEMPRE junto con el
 *   helper `isVetVerified(user)` para decidir si renderizarlo.
 *
 * Es theme-aware (light/dark).
 */

// Azul "verificado" estilo redes (blue-700). El check queda legible sobre
// fondos claros y oscuros, por eso no cambia con el tema.
const VET_BLUE = '#007AFF';
const VET_BLUE_DARK = '#0A84FF';

export type BadgeSize = 'sm' | 'md';

/** Veterinario con matrícula aprobada. */
export function isVetVerified(
  user?: { role?: string; vet_license_status?: string | null } | null,
): boolean {
  return user?.role === 'veterinario' && user?.vet_license_status === 'approved';
}

/**
 * Check azul de veterinario verificado. Pensado para ir inline junto al nombre.
 * No aplica lógica de rol: renderizá sólo si `isVetVerified(user)` es true.
 */
export function VetVerifiedBadge({ size = 'sm' }: { size?: BadgeSize }) {
  const { c } = useTheme();
  const iconSize = size === 'md' ? 18 : 14;
  const color = c.isDark ? VET_BLUE_DARK : VET_BLUE;
  return (
    <View style={styles.inlineIcon} accessibilityRole="image" accessibilityLabel="Veterinario verificado">
      <BadgeCheck size={iconSize} color={color} strokeWidth={2.2} />
    </View>
  );
}

const styles = StyleSheet.create({
  inlineIcon: { alignSelf: 'center' },
});
