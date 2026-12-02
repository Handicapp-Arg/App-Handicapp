'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePlanStatus } from '@/hooks/use-plan';
import { useAuth } from '@/lib/auth-context';

export function PlanBanner() {
  const { user } = useAuth();
  const { data: plan } = usePlanStatus();
  const [dismissed, setDismissed] = useState(false);

  if (!plan || dismissed) return null;
  if (user?.role !== 'propietario' && user?.role !== 'establecimiento') return null;
  if (plan.plan !== 'free') return null;
  if (!plan.horse_limit) return null;
  if (plan.horse_count < plan.horse_limit - 1) return null;

  const pct = Math.min((plan.horse_count / plan.horse_limit) * 100, 100);
  const atLimit = plan.is_limited;

  return (
    <div className={`rounded-2xl border p-4 mb-5 ${atLimit ? 'border-amber-200 bg-amber-50' : 'border-orange-100 bg-orange-50'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="text-xl shrink-0">{atLimit ? '🚫' : '⚠️'}</span>
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold ${atLimit ? 'text-amber-800' : 'text-orange-800'}`}>
              {atLimit
                ? 'Llegaste al límite de tu plan gratuito'
                : `Último cupo disponible — ${plan.horse_count}/${plan.horse_limit} caballos`}
            </p>
            <p className={`text-xs mt-0.5 ${atLimit ? 'text-amber-600' : 'text-orange-600'}`}>
              {atLimit
                ? 'Mejorá tu plan para seguir agregando caballos.'
                : 'Actualizá tu plan antes de quedarte sin cupo.'}
            </p>
            <div className="mt-2 h-1.5 w-full max-w-xs rounded-full bg-white/60 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${atLimit ? 'bg-amber-500' : 'bg-orange-400'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            {/* Sin WhatsApp de ventas real todavía: el CTA lleva a los planes. */}
            <Link
              href="/perfil?tab=plan"
              className="mt-3 inline-flex items-center rounded-lg border border-gray-200 bg-[var(--surface-card)] px-3 py-1.5 text-xs font-semibold text-gray-800 transition hover:bg-gray-50"
            >
              Ver planes
            </Link>
          </div>
        </div>
        <button onClick={() => setDismissed(true)}
          className="text-gray-400 hover:text-gray-600 transition cursor-pointer p-1 shrink-0"
          title="Cerrar"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
