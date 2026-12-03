'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
    </svg>
  ) : (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    </svg>
  );
}

// Acceso rápido de pruebas: aparece en desarrollo, o si NEXT_PUBLIC_SHOW_DEV_LOGIN=true
// (para un server de pruebas). En producción real queda oculto (array vacío).
const showDevLogin =
  process.env.NEXT_PUBLIC_SHOW_DEV_LOGIN === 'true' ||
  process.env.NODE_ENV !== 'production';
const testUsers = !showDevLogin ? [] : [
  { email: 'admin@handicapp.com',          password: 'handicapp2026', label: 'Admin' },
  { email: 'establecimiento@handicapp.com', password: 'handicapp2026', label: 'Establecimiento' },
  { email: 'propietario@handicapp.com',    password: 'handicapp2026', label: 'Propietario' },
  { email: 'propietario2@handicapp.com',   password: 'handicapp2026', label: 'Propietario 2' },
  { email: 'veterinario@handicapp.com',    password: 'handicapp2026', label: 'Veterinario' },
  { email: 'encargado@handicapp.com',      password: 'handicapp2026', label: 'Encargado' },
  { email: 'jinete@handicapp.com',         password: 'handicapp2026', label: 'Jinete' },
  { email: 'peon@handicapp.com',           password: 'handicapp2026', label: 'Peón' },
];

function LoginForm() {
  const { login } = useAuth();
  const searchParams = useSearchParams();
  // Solo rutas internas: un `returnTo=https://otro-sitio` mandaba al usuario,
  // recién logueado, a una página ajena (redirección abierta para phishing).
  const pedido = searchParams.get('returnTo') ?? '';
  const esRutaInterna = pedido.startsWith('/') && !pedido.startsWith('//') && !pedido.startsWith('/\\');
  const returnTo = esRutaInterna ? pedido : '/caballos';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [devOpen, setDevOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password, returnTo);
    } catch {
      setError('Email o contraseña incorrectos');
    } finally {
      setLoading(false);
    }
  };

  const fillUser = (user: (typeof testUsers)[number]) => {
    setEmail(user.email);
    setPassword(user.password);
    setError('');
  };

  return (
    <div>
      <h1 className="sr-only">Ingresar a HandicApp</h1>

      {error && (
        <div role="alert" className="mb-3 flex items-center gap-2.5 rounded-[14px] bg-red-50 px-4 py-3 text-[15px] font-medium text-sys-red-text">
          <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Campos dentro de una lista agrupada (como Ajustes) */}
        <div className="overflow-hidden rounded-[26px] bg-surface shadow-[0_8px_30px_-12px_rgb(0_0_0/0.18)]">
          <div className="flex min-h-[52px] items-center gap-3 pl-4">
            <label htmlFor="email" className="w-[104px] shrink-0 text-[17px] text-label">Email</label>
            <div className="flex flex-1 items-center self-stretch border-b border-separator pr-4">
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                className="h-[52px] w-full bg-transparent text-[17px] text-label placeholder:text-label-3 outline-none"
              />
            </div>
          </div>
          <div className="flex min-h-[52px] items-center gap-3 pl-4">
            <label htmlFor="password" className="w-[104px] shrink-0 text-[17px] text-label">Contraseña</label>
            <div className="flex flex-1 items-center pr-3">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Requerida"
                className="h-[52px] w-full bg-transparent text-[17px] text-label placeholder:text-label-3 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-label-3 transition hover:text-label-2"
              >
                <EyeIcon open={showPassword} />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex justify-end pr-4">
          <Link href="/olvide-contrasena" className="text-[15px] text-tint hover:underline">
            Olvidé mi contraseña
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-6 flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-tint text-[17px] font-semibold text-white shadow-[0_8px_24px_-10px_rgb(11_115_80/0.6)] transition active:scale-[0.985] disabled:opacity-50"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
              Ingresando…
            </>
          ) : 'Ingresar'}
        </button>
        <Link
          href="/registro"
          className="mt-3 flex h-[52px] w-full items-center justify-center rounded-full bg-tint-soft text-[17px] font-semibold text-tint transition active:scale-[0.985]"
        >
          Crear cuenta
        </Link>
      </form>

      {testUsers.length > 0 && (
        <div className="mt-8">
          <button
            type="button"
            onClick={() => setDevOpen((v) => !v)}
            className="w-full text-center text-[13px] font-medium text-label-3 hover:text-label-2"
          >
            Acceso rápido de pruebas (solo desarrollo)
          </button>
          {devOpen && (
            <ul className="mt-2 overflow-hidden rounded-[18px] bg-surface">
              {testUsers.map((u) => (
                <li key={u.email} className="border-t border-separator first:border-t-0">
                  <button
                    type="button"
                    onClick={() => { fillUser(u); setDevOpen(false); }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-fill"
                  >
                    <span className="text-[15px] text-label">{u.label}</span>
                    <span className="text-[13px] text-label-2">{u.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
