import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { ICONO_CABALLO as I } from '../../../packages/shared/src/icono-caballo';

/** Caballo de HandicApp ("crin al viento"). Ícono de la pestaña Caballos y de la marca. */
export function HorseGlyph({ size = 24, color = '#000' }: { size?: number; color?: string }) {
  const { cx, cy, rx, ry, rotacion } = I.ojo;
  return (
    <Svg width={size} height={size} viewBox={I.viewBox} accessibilityElementsHidden importantForAccessibility="no">
      <G fill={color}>
        {I.crin.map((d) => <Path key={d} d={d} />)}
        <Ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${rotacion} ${cx} ${cy})`} />
      </G>
      <Path d={I.cabeza} fill="none" stroke={color} strokeWidth={I.grosorCabeza} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={I.ollar} fill="none" stroke={color} strokeWidth={I.grosorOllar} strokeLinecap="round" />
    </Svg>
  );
}

/** PNG template para la barra nativa de pestañas (iOS lo tiñe solo). */
export const CABALLO_TAB_PNG = require('../../assets/tabs/caballo.png');
