import { Linking } from 'react-native';

/**
 * Base pública de la app web. La misma variable que usa el QR del caballo
 * (`EXPO_PUBLIC_APP_URL`), con el dominio de producción como respaldo.
 */
const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.handicapp.com.ar').replace(/\/$/, '');

export const LEGAL_URL = {
  terminos: `${APP_URL}/terminos`,
  privacidad: `${APP_URL}/privacidad`,
} as const;

/** Abre términos o privacidad en el navegador del sistema. */
export function abrirLegal(doc: keyof typeof LEGAL_URL) {
  Linking.openURL(LEGAL_URL[doc]).catch(() => {});
}
