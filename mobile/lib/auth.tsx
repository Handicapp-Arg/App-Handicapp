import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter, useSegments } from 'expo-router';
import * as SecureStore from './secure-storage';
import { actualizarEmailBiometrico, actualizarPasswordBiometrica, borrarCredencialesBiometricas } from './biometria';
import api, { saveToken, clearToken, getToken, setAuthFailureCallback } from './api';
import { registerForPushNotifications, savePushToken } from './push-notifications';
import { esRolDeCampo, pestanaInicial } from './pestanas';
import type { User } from '../../packages/shared/src';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  can: (resource: string, action: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, role: string, invitationToken?: string, orgType?: 'caballeriza' | 'haras') => Promise<void>;
  logout: () => Promise<void>;
  /** Cambiar el email pide `currentPassword` (el backend responde 403 sin ella). */
  updateProfile: (data: { name?: string; email?: string; currentPassword?: string; avatar_color?: string | null; phone?: string | null; cuit?: string | null }) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/**
 * Guardia de rutas: manda a cada uno adonde le corresponde (login, la barra de
 * su rol). Vive en un componente aparte que no dibuja nada, A PROPÓSITO:
 * `useSegments` re-renderiza a quien lo usa en CADA navegación. Cuando estaba
 * dentro de `AuthProvider`, cada push o "atrás" volvía a renderizar el
 * provider, cambiaba el valor del contexto y con eso TODAS las pantallas
 * montadas que usan `useAuth` (las pestañas y lo apilado encima) se
 * re-renderizaban antes de que arrancara la transición: los toques tardaban
 * en responder y "atrás" se sentía pesado (iPhone, dic-2026).
 */
function GuardiaDeRutas({ user, loading }: { user: User | null; loading: boolean }) {
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (loading) return;
    const inAuth = segments[0] === '(auth)';
    // La pantalla de invitación es accesible sin sesión (para poder registrarse desde el link).
    const inInvite = segments[0] === 'invitacion';
    if (!user && !inAuth && !inInvite) { router.replace('/(auth)/bienvenida'); return; }
    if (!user) return;
    // Cada rol arranca en su barra de pestañas (lib/pestanas). El superadmin
    // tiene la suya, app/(admin). Peón y jinete no tienen "Hoy": viven en Caballos.
    const grupo = segments[0] as string | undefined;
    const esAdmin = user.role === 'admin';
    const inicio = esAdmin ? '/(admin)/panel' : pestanaInicial(user.role);
    if (inAuth || !grupo) { router.replace(inicio as never); return; }
    if (esAdmin && grupo === '(tabs)') { router.replace(inicio as never); return; }
    if (!esAdmin && grupo === '(admin)') { router.replace(inicio as never); return; }
    if (esRolDeCampo(user.role) && grupo === '(tabs)' && (segments as string[])[1] === 'inicio') { router.replace(inicio as never); return; }
  }, [user, loading, segments]);

  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const forceLogout = useCallback(() => {
    setUser(null);
    router.replace('/(auth)/login');
  }, [router]);

  useEffect(() => {
    setAuthFailureCallback(forceLogout);
  }, [forceLogout]);

  const fetchUser = useCallback(async () => {
    const token = await getToken();
    if (!token) { setLoading(false); return; }
    // Solo una sesión rechazada (401/403) cierra la sesión. Un 429, un 5xx o
    // un corte de red (mala señal en el campo) se reintentan.
    for (let intento = 0; ; intento++) {
      try {
        const { data } = await api.get('/auth/me');
        setUser(data);
        // Registrar push token en background al cargar el usuario
        registerForPushNotifications()
          .then((pushToken) => { if (pushToken) savePushToken(pushToken); })
          .catch(() => {});
        break;
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403) { await clearToken(); break; }
        if (intento >= 3) break;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** intento));
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchUser(); }, [fetchUser]);

  const login = useCallback(async (email: string, password: string) => {
    // El overlay de ingreso (logo respirando) necesita su momento: si el
    // servidor contesta en 200ms el efecto ni se ve. Piso de 3.3s (tres vueltas del logo a 1.1s c/u) antes de
    // publicar el usuario (que es lo que dispara la entrada a la app).
    const t0 = Date.now();
    const { data } = await api.post('/auth/login', { email, password });
    await saveToken(data.accessToken, data.refreshToken);
    const restante = 3300 - (Date.now() - t0);
    if (restante > 0) await new Promise((r) => setTimeout(r, restante));
    await fetchUser();
  }, [fetchUser]);

  const register = useCallback(async (email: string, password: string, name: string, role: string, invitationToken?: string, orgType?: 'caballeriza' | 'haras') => {
    const { data } = await api.post('/auth/register', {
      email, password, name, role,
      ...(orgType ? { org_type: orgType } : {}),
      ...(invitationToken ? { invitation_token: invitationToken } : {}),
    });
    await saveToken(data.accessToken, data.refreshToken);
    await fetchUser();
  }, [fetchUser]);

  const can = useCallback((resource: string, action: string) => {
    if (!user?.permissions) return false;
    return user.permissions.includes(`${resource}:${action}`);
  }, [user]);

  const updateProfile = useCallback(async (data: { name?: string; email?: string; currentPassword?: string; avatar_color?: string | null; phone?: string | null; cuit?: string | null }) => {
    const { data: updated } = await api.patch('/auth/profile', data);
    setUser(updated);
    // Si cambió el email y había Face ID, se guarda el nuevo con la contraseña recién verificada.
    if (data.email && data.currentPassword && data.email !== user?.email) {
      await actualizarEmailBiometrico(data.email, data.currentPassword);
    }
  }, [user?.email]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    // El cambio cierra todas las sesiones: el backend devuelve un par nuevo
    // para que este teléfono siga adentro.
    const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
    if (data?.accessToken && data?.refreshToken) await saveToken(data.accessToken, data.refreshToken);
    // Si había Face ID configurado, la contraseña guardada quedó vieja.
    await actualizarPasswordBiometrica(newPassword);
  }, []);

  const refreshUser = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    setUser(data);
  }, []);

  const logout = useCallback(async () => {
    const rt = await SecureStore.getItemAsync('refreshToken');
    if (rt) api.post('/auth/logout', { refreshToken: rt }).catch(() => {});
    await clearToken();
    await borrarCredencialesBiometricas();
    setUser(null);
    router.replace('/(auth)/login');
  }, [router]);

  // Valor estable: solo cambia cuando cambia la sesión. Un objeto nuevo en cada
  // render re-renderiza a todos los que usan `useAuth`.
  const value = useMemo(
    () => ({ user, loading, can, login, register, logout, updateProfile, changePassword, refreshUser }),
    [user, loading, can, login, register, logout, updateProfile, changePassword, refreshUser],
  );

  return (
    <AuthContext.Provider value={value}>
      <GuardiaDeRutas user={user} loading={loading} />
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
