import { Image } from 'react-native';
import { HorseGlyph } from '../ui/HorseGlyph';

type Props = { size?: number; color?: string; strokeWidth?: number };

/** Caballo completo en línea (Phosphor) — reconocible y coherente con Lucide. */
export function HorseIcon({ size = 24, color = '#000' }: Props) {
  return <HorseGlyph size={size} color={color} />;
}

// Isotipo LOCAL (herradura + H). Antes se descargaba de Cloudinary en runtime:
// sin señal, la marca desaparecía del login y del nav.
const ISOTIPO_LOCAL = require('../../assets/isotipo.png');

/** Isotipo oficial de HandicApp (local), recoloreado con el color del contexto. */
export function HorseshoeH({ size = 24, color = '#000' }: Props) {
  return <Image source={ISOTIPO_LOCAL} style={{ width: size, height: size, tintColor: color }} resizeMode="contain" />;
}
