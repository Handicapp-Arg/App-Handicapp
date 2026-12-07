import { TrazosCaballo } from './caballo';
/**
 * Íconos ecuestres de marca — portados del móvil (mobile/components/icons/equine)
 * para mantener el MISMO ecosistema visual en web y móvil.
 * Estilo línea con `currentColor`, combinan con lucide-react.
 */

type Props = { size?: number; className?: string; strokeWidth?: number };

/** Isotipo OFICIAL de la marca (cabeza + herradura + H), recortado del logo. */
const ISOTIPO_URL =
  'https://res.cloudinary.com/dh2m9ychv/image/upload/c_crop,g_north,w_0.80,h_0.62,y_0.06/v1762370534/logo-full-white_suu2qt.png';

/** Isotipo oficial de HandicApp. Se colorea con `currentColor` (cuero del tema). */
export function HorseshoeH({ size = 24, className }: Props) {
  return (
    <span
      role="img"
      aria-label="HandicApp"
      className={className}
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        backgroundColor: 'currentColor',
        WebkitMaskImage: `url("${ISOTIPO_URL}")`,
        maskImage: `url("${ISOTIPO_URL}")`,
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
      }}
    />
  );
}

/** Caballo de HandicApp ("crin al viento"): el mismo ícono que la pestaña del móvil. */
export function HorseHead({ size = 24, className }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <TrazosCaballo />
    </svg>
  );
}
