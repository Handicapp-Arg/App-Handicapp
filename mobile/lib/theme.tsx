import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

/**
 * Sistema "Nativo" (iOS 26). Fuente única de color de la app.
 *
 * Las pantallas usan `const { c } = useTheme()` y aplican tokens SEMÁNTICOS
 * (`c.bg`, `c.surface`, `c.text`…). La paleta es la de iOS: fondo agrupado gris,
 * superficies blancas, texto negro con secundarios del sistema, y UN solo tinte
 * de la app, el azul marino. Los estados y las categorías usan los colores del
 * sistema (`c.sys.*`), como en Ajustes o Salud.
 *
 * La app sigue el modo del iPhone (`useColorScheme`). No hay selector en
 * pantalla: es un patrón web y en iOS lo decide el sistema.
 */
export type SystemColors = {
  red: string;
  orange: string;
  yellow: string;
  green: string;
  mint: string;
  teal: string;
  blue: string;
  indigo: string;
  purple: string;
  pink: string;
  gray: string;
};

export type ThemeColors = {
  bg: string;          // fondo agrupado de la pantalla (#F2F2F7)
  surface: string;     // celdas y tarjetas (#FFFFFF)
  elevated: string;    // superficie elevada (hojas en oscuro, menús)
  surfaceAlt: string;  // relleno secundario (campos, pistas de segmentado)
  text: string;        // etiqueta principal
  textMuted: string;   // etiqueta secundaria
  textFaint: string;   // etiqueta terciaria / placeholders (solo >= 15 px)
  chevron: string;     // chevron de fila
  border: string;      // separador de lista (1 px, con sangría)
  borderStrong: string;// borde marcado (círculos sin tildar, contornos)
  brand: string;       // tinte de la app: negro (blanco en oscuro)
  brandSoft: string;   // fondo suave del tinte (botón secundario)
  onBrand: string;     // texto/ícono sobre el tinte
  sel: string;         // relleno de lo SELECCIONADO (filtro, día, pestaña): marrón claro
  onSel: string;       // texto/ícono sobre ese relleno
  selText: string;     // texto, ícono o borde de lo seleccionado sin relleno
  selSoft: string;     // fondo suave de lo seleccionado
  goldSoft: string;    // planes pagos: fondo
  goldBorder: string;  // planes pagos: borde
  goldText: string;    // planes pagos: texto
  danger: string;      // texto rojo (vencido, destructivo)
  dangerSoft: string;
  success: string;     // texto/ícono "al día"
  successSoft: string;
  warning: string;     // texto naranja (atención)
  warningSoft: string;
  info: string;        // azul del sistema
  infoSoft: string;
  dam: string;         // línea materna del pedigrí
  overlay: string;     // atenuado detrás de hojas
  glass: string;       // vidrio de botones flotantes y barras
  sys: SystemColors;   // colores del sistema para tiles, badges y estados
  isDark: boolean;
};

const sysLight: SystemColors = {
  red: '#FF3B30', orange: '#FF9500', yellow: '#FFCC00', green: '#34C759', mint: '#00C7BE',
  teal: '#30B0C7', blue: '#007AFF', indigo: '#5856D6', purple: '#AF52DE', pink: '#FF2D55', gray: '#8E8E93',
};

const sysDark: SystemColors = {
  red: '#FF453A', orange: '#FF9F0A', yellow: '#FFD60A', green: '#30D158', mint: '#63E6E2',
  teal: '#40C8E0', blue: '#0A84FF', indigo: '#5E5CE6', purple: '#BF5AF2', pink: '#FF375F', gray: '#8E8E93',
};

const light: ThemeColors = {
  bg: '#F2F2F7',
  surface: '#FFFFFF',
  elevated: '#FFFFFF',
  surfaceAlt: 'rgba(118,118,128,0.12)',
  text: '#000000',
  textMuted: '#6C6C70',
  textFaint: '#8A8A8E',
  chevron: '#C4C4C7',
  border: '#E6E6EB',
  borderStrong: '#C4C4C7',
  brand: '#0B0B0C',
  brandSoft: 'rgba(118,118,128,0.12)',
  onBrand: '#FFFFFF',
  sel: '#B8906C',
  onSel: '#0B0B0C',
  selText: '#806040',
  selSoft: 'rgba(184,144,108,0.24)',
  goldSoft: 'rgba(255,149,0,0.12)',
  goldBorder: 'rgba(255,149,0,0.32)',
  goldText: '#C55A00',
  danger: '#D70015',   dangerSoft: 'rgba(255,59,48,0.12)',
  success: '#248A3D',  successSoft: 'rgba(52,199,89,0.14)',
  warning: '#C55A00',  warningSoft: 'rgba(255,149,0,0.14)',
  info: '#007AFF',     infoSoft: 'rgba(0,122,255,0.12)',
  dam: '#FF2D55',
  overlay: 'rgba(0,0,0,0.35)',
  glass: 'rgba(255,255,255,0.9)',
  sys: sysLight,
  isDark: false,
};

const dark: ThemeColors = {
  bg: '#000000',
  surface: '#1C1C1E',
  elevated: '#2C2C2E',
  surfaceAlt: 'rgba(118,118,128,0.24)',
  text: '#FFFFFF',
  textMuted: '#98989F',
  textFaint: '#8D8D93',
  chevron: '#5A5A5F',
  border: '#38383A',
  borderStrong: '#545458',
  brand: '#FFFFFF',
  brandSoft: 'rgba(255,255,255,0.14)',
  onBrand: '#000000',
  sel: '#B8906C',
  onSel: '#0B0B0C',
  selText: '#B8906C',
  selSoft: 'rgba(184,144,108,0.24)',
  goldSoft: 'rgba(255,159,10,0.16)',
  goldBorder: 'rgba(255,159,10,0.36)',
  goldText: '#FF9F0A',
  danger: '#FF6961',   dangerSoft: 'rgba(255,69,58,0.18)',
  success: '#30D158',  successSoft: 'rgba(48,209,88,0.18)',
  warning: '#FF9F0A',  warningSoft: 'rgba(255,159,10,0.18)',
  info: '#0A84FF',     infoSoft: 'rgba(10,132,255,0.18)',
  dam: '#FF375F',
  overlay: 'rgba(0,0,0,0.6)',
  glass: 'rgba(30,30,32,0.72)',
  sys: sysDark,
  isDark: true,
};

type ThemeContextValue = {
  c: ThemeColors;
  scheme: 'light' | 'dark';
};

const ThemeContext = createContext<ThemeContextValue>({ c: light, scheme: 'light' });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const scheme: 'light' | 'dark' = system === 'dark' ? 'dark' : 'light';
  const value = useMemo(() => ({ c: scheme === 'dark' ? dark : light, scheme }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/**
 * El ACCESO (bienvenida, ingresar, registro, recuperar) es siempre negro, sin
 * importar el modo del iPhone: es la cara de la marca. El tinte pasa a blanco,
 * así los botones y los enlaces de esas pantallas salen en blanco y negro.
 */
const acceso: ThemeColors = {
  ...dark,
  brand: '#FFFFFF',
  brandSoft: 'rgba(255,255,255,0.14)',
  onBrand: '#000000',
};
const VALOR_ACCESO: ThemeContextValue = { c: acceso, scheme: 'dark' };

export function AccesoThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={VALOR_ACCESO}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
