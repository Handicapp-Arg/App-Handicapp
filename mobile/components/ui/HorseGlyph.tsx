import Svg, { Path } from 'react-native-svg';

/** Cabeza de caballo (relleno, 24×24). Ícono de la pestaña Caballos y de la marca. */
export const CABALLO_PATH =
  'M13.8 1.4 15.2 3.9 16.8 2.1 17.2 5C19.5 6.7 20.7 9.7 20.9 13.6L21 22H13.6C13.5 18.6 12.6 16.4 11.4 14.6 10.6 15.6 9.4 16.3 8 16.6L5.4 17.8C3.8 18.4 2.4 17.2 2.6 15.6 2.7 14.8 3.1 14.2 3.6 13.6L7.4 8.6C8.8 6.8 10.5 5.2 12.5 4.5Z M10.9 8.3a.95.95 0 1 0 0 .01Z M4.5 15.7a.6.6 0 1 0 0 .01Z';

export function HorseGlyph({ size = 24, color = '#000' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={CABALLO_PATH} fill={color} fillRule="evenodd" />
    </Svg>
  );
}

/** PNG template para la barra nativa de pestañas (iOS lo tiñe solo). */
export const CABALLO_TAB_PNG = require('../../assets/tabs/caballo.png');
