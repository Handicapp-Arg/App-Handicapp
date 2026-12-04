'use client';

import { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { authTitleClass } from '@/lib/auth-ui';
import api from '@/lib/api';

function ResetForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError('Las contraseñas no coinciden'); return; }
    if (password.length < 6) { setError('La contraseña debe tener al menos 6 caracteres'); return; }
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
      setTimeout(() => router.push('/login'), 3000);
    } catch {
      setError('El enlace es inválido o expiró. Solicitá uno nuevo.');
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-[17px] text-label-2">El enlace no es válido.</p>
        <Link href="/olvide-contrasena" className="text-[15px] font-semibold text-tint hover:underline">
          Pedir otro enlace
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-6 text-center">
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--sys-green)]">
            <svg className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
        </div>
        <div>
          <h1 className="text-[20px] font-semibold text-label">Contraseña actualizada</h1>
          <p className="mt-2 text-[15px] text-label-2">Te llevamos a Ingresar…</p>
        </div>
      </div>
    );
  }

  const campos = [
    { id: 'reset-nueva', label: 'Nueva', value: password, setter: setPassword, placeholder: '6 caracteres o más' },
    { id: 'reset-repetir', label: 'Repetir', value: confirm, setter: setConfirm, placeholder: 'Repetila' },
  ];

  return (
    <div className="space-y-6">
      <h1 className={authTitleClass}>Nueva contraseña</h1>

      {error && (
        <div role="alert" className="rounded-[14px] bg-red-50 px-4 py-3 text-[15px] font-medium text-sys-red-text">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="overflow-hidden rounded-[26px] bg-surface">
          {campos.map((f, i) => (
            <div key={f.id} className="flex min-h-[52px] items-center gap-3 pl-4">
              <label htmlFor={f.id} className="w-[104px] shrink-0 text-[17px] text-label">{f.label}</label>
              <input
                id={f.id}
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={f.value}
                onChange={(e) => f.setter(e.target.value)}
                placeholder={f.placeholder}
                className={`h-[52px] w-full bg-transparent pr-4 text-[17px] text-label placeholder:text-label-3 outline-none ${i === 0 ? 'border-b border-separator' : ''}`}
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-[52px] w-full items-center justify-center rounded-full bg-tint text-[17px] font-semibold text-white transition active:scale-[0.985] disabled:opacity-50"
        >
          {loading ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
