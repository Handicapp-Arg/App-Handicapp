import { useAuth } from '../../lib/auth';
import { CaballosPeon } from './CaballosPeon';
import { CaballosJinete } from './CaballosJinete';

/**
 * Pestaña Caballos de los roles de campo. El peón ve la rutina del día
 * (nativo-peon-caballos); el jinete, sus caballos con el entrenamiento de hoy
 * (nativo-jinete-caballos).
 */
export function CaballosCampo() {
  const { user } = useAuth();
  return user?.role === 'jinete' ? <CaballosJinete /> : <CaballosPeon />;
}
