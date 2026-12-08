'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import type { User } from '@/types';
import { rutaDeInicio } from '@/lib/navegacion';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  can: (resource: string, action: string) => boolean;
  login: (email: string, password: string, redirectTo?: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    name: string,
    role: string,
    invitationToken?: string,
    orgType?: 'caballeriza' | 'haras',
  ) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<unknown>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const queryClient = useQueryClient();

  const fetchUser = useCallback(async (): Promise<User | null> => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      return null;
    }
    // Solo una sesión rechazada (401/403) cierra la sesión. Un 429, un 5xx o
    // un corte de red se reintentan: no tienen que mandar al usuario al login.
    for (let intento = 0; ; intento++) {
      try {
        const { data } = await api.get('/auth/me');
        setUser(data);
        setLoading(false);
        return data;
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403 || intento >= 3) {
          if (status === 401 || status === 403) localStorage.removeItem('token');
          setLoading(false);
          return null;
        }
        await new Promise((r) => setTimeout(r, 1000 * 2 ** intento));
      }
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = async (email: string, password: string, redirectTo?: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('token', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    const me = await fetchUser();
    // Sin destino pedido, a la pantalla inicial del rol: Hoy para la familia
    // de gestión, Caballos para el modo de campo (docs/adr/0001).
    router.push(redirectTo ?? rutaDeInicio(me?.role));
  };

  const register = async (
    email: string,
    password: string,
    name: string,
    role: string,
    invitationToken?: string,
    orgType?: 'caballeriza' | 'haras',
  ) => {
    const { data } = await api.post('/auth/register', {
      email,
      password,
      name,
      role,
      ...(invitationToken ? { invitation_token: invitationToken } : {}),
      // Solo el establecimiento crea organización: caballeriza (por defecto) o haras.
      ...(role === 'establecimiento' && orgType ? { org_type: orgType } : {}),
    });
    localStorage.setItem('token', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    await fetchUser();
    router.push(invitationToken ? '/organizacion' : '/caballos');
  };

  const can = useCallback(
    (resource: string, action: string): boolean => {
      if (!user?.permissions) return false;
      return user.permissions.includes(`${resource}:${action}`);
    },
    [user],
  );

  const logout = () => {
    const rt = localStorage.getItem('refreshToken');
    if (rt) api.post('/auth/logout', { refreshToken: rt }).catch(() => {});
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    setUser(null);
    queryClient.clear();
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, can, login, register, logout, refreshUser: fetchUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
