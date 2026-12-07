/**
 * Ícono de Caballos de HandicApp ("crin al viento"): diseño propio, viewBox 24×24.
 * La crin son tres pinceladas rellenas; la cabeza va en línea fina.
 * Móvil (react-native-svg) y web (svg) lo dibujan desde acá: una sola fuente.
 */
export const ICONO_CABALLO = {
  viewBox: '0 0 24 24',
  /** Crin: tres pinceladas rellenas. */
  crin: [
    'M15.3 3.9C9.4 4.6 5.2 10 5 16.6 4.9 18.4 5.2 20.1 5.8 21.6 6.6 19.4 7 17.4 7.3 15.6 8.2 10.6 11.2 6.2 15.3 3.9Z',
    'M11.6 7.2C7.6 9 4.4 12.4 2.6 16.6 4.9 13.9 7.8 11.6 10.3 10.2Z',
    'M9.6 12C6.9 13.6 4.6 16.2 3.4 19.4 5.4 17.4 7.4 15.8 9.1 14.8Z',
  ],
  /** Perfil de la cabeza y el cuello, en línea. */
  cabeza:
    'M15.2 4 17.7 1.7 17.1 4.7C18.8 7.4 20.6 10.3 21.7 13.1 22.1 14 21.6 14.9 20.6 15.1L19.6 15.2C19.1 15.2 18.8 14.9 18.6 14.5 17.4 13.6 16.1 12.9 14.9 12.4 13.4 11.8 12.7 13.2 12.8 14.6 12.9 17 13.5 19.3 14.9 21.3',
  grosorCabeza: 1.3,
  ojo: { cx: 17, cy: 8.1, rx: 0.75, ry: 0.5, rotacion: -20 },
  ollar: 'M20.4 13.4 20.9 13.2',
  grosorOllar: 1,
} as const;
