'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import api from '@/lib/api';
import { authTitleClass } from '@/lib/auth-ui';

export default function OlvideContrasenaPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch {
      setError('No se pudo procesar la solicitud. Intentá de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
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
          <h1 className="text-[20px] font-semibold text-label">Revisá tu email</h1>
          <p className="mt-2 text-[15px] text-label-2">
            Si <span className="font-semibold text-label">{email}</span> tiene cuenta, te llega un enlace en unos minutos.
          </p>
        </div>
        <Link href="/login" className="inline-flex items-center justify-center gap-1.5 text-[15px] font-semibold text-tint hover:underline">
          <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
          Volver a Ingresar
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className={authTitleClass}>Recuperar contraseña</h1>
        <p className="mt-1 text-[15px] text-label-2">Te mandamos un enlace para crear una nueva.</p>
      </div>

      {error && (
        <div role="alert" className="rounded-[14px] bg-red-50 px-4 py-3 text-[15px] font-medium text-sys-red-text">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="overflow-hidden rounded-[26px] bg-surface">
          <div className="flex min-h-[52px] items-center gap-3 pl-4">
            <label htmlFor="olvide-email" className="w-[104px] shrink-0 text-[17px] text-label">Email</label>
            <input
              id="olvide-email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              className="h-[52px] w-full bg-transparent pr-4 text-[17px] text-label placeholder:text-label-3 outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-[52px] w-full items-center justify-center rounded-full bg-tint text-[17px] font-semibold text-white transition active:scale-[0.985] disabled:opacity-50"
        >
          {loading ? 'Enviando…' : 'Enviar enlace'}
        </button>
      </form>

      <p className="text-center">
        <Link href="/login" className="inline-flex items-center justify-center gap-1.5 text-[15px] font-semibold text-tint hover:underline">
          <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden />
          Volver a Ingresar
        </Link>
      </p>
    </div>
  );
}
