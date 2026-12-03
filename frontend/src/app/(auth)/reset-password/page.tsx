'use client';

import { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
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
      <div className="text-center space-y-4">
        <p className="text-sm text-gray-500">Enlace inválido.</p>
        <Link href="/olvide-contrasena" className="text-sm font-semibold text-tint hover:underline transition">
          Solicitar nuevo enlace
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-6 text-center">
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
            <svg className="h-8 w-8 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>
        </div>
        <div>
          <h2 className="text-xl font-bold text-gray-900">¡Contraseña actualizada!</h2>
          <p className="mt-2 text-sm text-gray-500">Te redirigimos al inicio de sesión...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label">Nueva contraseña</h1>
        <p className="mt-1 text-sm text-gray-400">Elegí una contraseña nueva para tu cuenta.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {[
          { label: 'Nueva contraseña', value: password, setter: setPassword, placeholder: 'Mínimo 6 caracteres' },
          { label: 'Confirmar contraseña', value: confirm, setter: setConfirm, placeholder: 'Repetí la contraseña' },
        ].map((field) => (
          <div key={field.label}>
            <label className="block pl-4 text-[13px] font-semibold text-label-2 mb-1.5">{field.label}</label>
            <input
              type="password"
              required
              minLength={6}
              value={field.value}
              onChange={(e) => field.setter(e.target.value)}
              placeholder={field.placeholder}
              className="w-full rounded-xl border border-transparent bg-surface px-4 py-3.5 text-[17px] text-label placeholder:text-label-3 outline-none transition focus:border-tint"
            />
          </div>
        ))}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-[52px] rounded-full text-[17px] font-semibold text-white bg-tint hover:bg-tint-hover transition-colors disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Guardando...' : 'Guardar contraseña'}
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
