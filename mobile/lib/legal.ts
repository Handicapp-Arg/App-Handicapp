import { router } from 'expo-router';

/**
 * Base pública de la app web. La misma variable que usa el QR del caballo
 * (`EXPO_PUBLIC_APP_URL`), con el dominio de producción como respaldo.
 */
const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.handicapp.com.ar').replace(/\/$/, '');

export const LEGAL_URL = {
  terminos: `${APP_URL}/terminos`,
  privacidad: `${APP_URL}/privacidad`,
} as const;

/**
 * Abre términos o privacidad en la pantalla de la app (`/legal`), la misma que
 * se usa desde Perfil: un solo texto, con o sin sesión.
 */
export function abrirLegal(doc: keyof typeof LEGAL_URL) {
  router.push(`/legal?doc=${doc}` as never);
}
