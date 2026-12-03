import { View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

/**
 * Anillos de avance concéntricos (como Actividad de Apple Watch): uno por
 * categoría de la rutina, de afuera hacia adentro. Cada anillo tiene su pista
 * en el mismo color, atenuada.
 */
export type ValorAnillo = { hecho: number; total: number; color: string };

export function Anillos({
  valores, size = 150, grosor, separacion,
}: {
  valores: ValorAnillo[];
  size?: number;
  /** Grosor del trazo. Por defecto ~11 % del tamaño. */
  grosor?: number;
  separacion?: number;
}) {
  const g = grosor ?? Math.max(3, Math.round(size * 0.11));
  const gap = separacion ?? Math.max(1, Math.round(g * 0.25));
  const centro = size / 2;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
        {valores.map((v, i) => {
          const r = centro - g / 2 - i * (g + gap);
          if (r <= 0) return null;
          const circ = 2 * Math.PI * r;
          const pct = v.total > 0 ? Math.max(0, Math.min(1, v.hecho / v.total)) : 0;
          return (
            <G key={i}>
              <Circle cx={centro} cy={centro} r={r} stroke={v.color} strokeOpacity={0.18} strokeWidth={g} fill="none" />
              {pct > 0 ? (
                <Circle
                  cx={centro} cy={centro} r={r}
                  stroke={v.color} strokeWidth={g} fill="none" strokeLinecap="round"
                  strokeDasharray={`${circ * pct} ${circ}`}
                  transform={`rotate(-90 ${centro} ${centro})`}
                />
              ) : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
