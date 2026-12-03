import { Platform } from 'react-native';

/**
 * Tipografía. En iOS es la del sistema (SF Pro): es lo que hace que la app se
 * sienta nativa, con sus métricas y su ajuste óptico por tamaño. En iOS NO se
 * carga Inter. En Android y web sigue Inter (paridad con la web).
 */
const SISTEMA = Platform.OS === 'ios';

export const fontFamily = SISTEMA
  ? {
      regular: 'System',
      medium: 'System',
      semibold: 'System',
      bold: 'System',
      extrabold: 'System',
    } as const
  : {
      regular: 'Inter_400Regular',
      medium: 'Inter_500Medium',
      semibold: 'Inter_600SemiBold',
      bold: 'Inter_700Bold',
      extrabold: 'Inter_800ExtraBold',
    } as const;

/** true si la app usa la tipografía del sistema (iOS). */
export const usaFuenteSistema = SISTEMA;
