'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useInvitationByToken, ROLE_LABELS } from '@/hooks/use-organizations';
import { authTitleClass } from '@/lib/auth-ui';
import api from '@/lib/api';

// Mismos textos que el registro del móvil.
const roleInfo: Record<string, { titulo: string; desc: string }> = {
  propietario:     { titulo: 'Tengo caballos',        desc: 'Propietario' },
  establecimiento: { titulo: 'Tengo una caballeriza', desc: 'Haras, club o pensión' },
  veterinario:     { titulo: 'Trabajo con caballos',  desc: 'Veterinario, herrero, jinete' },
};

interface RoleOption {
  id: string;
  name: string;
}

function RegistroForm() {
  const { register } = useAuth();
  const searchParams = useSearchParams();
  const invitationToken = searchParams.get('invitation') || '';

  // Cuando hay token, mostramos la info de la invitación y ocultamos el selector de rol.
  const { data: invitation } = useInvitationByToken(invitationToken || null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('');
  // Establecimiento: caballeriza (pensión, club) o haras (cría). docs/HARAS.md
  const [orgType, setOrgType] = useState<'caballeriza' | 'haras'>('caballeriza');
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Con invitación no hace falta elegir rol (lo define la invitación).
    if (invitationToken) return;
    api.get('/roles').then(({ data }) => {
      // Solo los roles que se eligen al registrarse (jinete, peón y encargado entran por invitación).
      const filtered = (data as RoleOption[]).filter((r) => roleInfo[r.name]);
      setRoles(filtered);
      if (filtered.length > 0) setRole(filtered[0].name);
    });
  }, [invitationToken]);

  // Prefijar el email de la invitación (debe coincidir en el backend).
  useEffect(() => {
    if (invitation?.email) setEmail(invitation.email);
  }, [invitation?.email]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      // Con invitación el backend ignora el rol enviado y usa el de la invitación,
      // pero el DTO exige un rol no vacío.
      await register(email, password, name, invitationToken ? 'propietario' : role, invitationToken || undefined,
        !invitationToken && role === 'establecimiento' ? orgType : undefined);
    } catch {
      setError('Error al registrar. El email puede estar en uso o no coincidir con la invitación.');
    } finally {
      setLoading(false);
    }
  };

  const fila = 'flex min-h-[52px] items-center gap-3 pl-4';
  const etiqueta = 'w-[104px] shrink-0 text-[17px] text-label';
  const campo = 'h-[52px] w-full bg-transparent text-[17px] text-label placeholder:text-label-3 outline-none';

  return (
    <div className="space-y-6">
      <h1 className={authTitleClass}>Crear cuenta</h1>

      {invitation && (
        <p className="rounded-[18px] bg-surface px-4 py-3 text-[15px] text-label">
          Te unís a <span className="font-semibold">{invitation.organization.name}</span> como{' '}
          <span className="font-semibold">{ROLE_LABELS[invitation.role_in_org]}</span>.
        </p>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-[14px] bg-red-50 px-4 py-3 text-[15px] font-medium text-sys-red-text">
          <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Campos dentro de una lista agrupada (como Ajustes), igual que Ingresar */}
        <div className="overflow-hidden rounded-[26px] bg-surface">
          <div className={fila}>
            <label htmlFor="reg-nombre" className={etiqueta}>Nombre</label>
            <div className="flex flex-1 items-center self-stretch border-b border-separator pr-4">
              <input id="reg-nombre" type="text" required autoComplete="name" value={name}
                onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" className={campo} />
            </div>
          </div>
          <div className={fila}>
            <label htmlFor="reg-email" className={etiqueta}>Email</label>
            <div className="flex flex-1 items-center self-stretch border-b border-separator pr-4">
              <input id="reg-email" type="email" required autoComplete="email" inputMode="email" value={email}
                onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.com" readOnly={!!invitation}
                className={campo + (invitation ? ' text-label-2' : '')} />
            </div>
          </div>
          <div className={fila}>
            <label htmlFor="reg-pass" className={etiqueta}>Contraseña</label>
            <div className="flex flex-1 items-center pr-3">
              <input id="reg-pass" type={showPassword ? 'text' : 'password'} required minLength={6} autoComplete="new-password"
                value={password} onChange={(e) => setPassword(e.target.value)} placeholder="6 caracteres o más" className={campo} />
              <button type="button" onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-label-3 transition hover:text-label-2">
                {showPassword ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
              </button>
            </div>
          </div>
        </div>

        {!invitationToken && roles.length > 0 && (
          <fieldset>
            <legend className="mb-2 pl-5 text-[15px] font-semibold text-label">¿Qué hacés con caballos?</legend>
            <div className="overflow-hidden rounded-[26px] bg-surface">
              {roles.map((r) => {
                const info = roleInfo[r.name];
                const active = role === r.name;
                return (
                  <label key={r.id} className="group/row flex min-h-[52px] cursor-pointer items-center gap-3 pl-4 transition hover:bg-[rgba(118,118,128,0.06)]">
                    <input type="radio" name="rol" value={r.name} checked={active} onChange={() => setRole(r.name)} className="sr-only" />
                    <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] leading-[22px] text-label">{info?.titulo ?? r.name}</span>
                        {info?.desc && <span className="block text-[15px] leading-5 text-label-2">{info.desc}</span>}
                      </span>
                      {active && <Check className="h-5 w-5 shrink-0 text-tint" aria-hidden />}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {!invitationToken && role === 'establecimiento' && (
          <fieldset>
            <legend className="mb-2 pl-5 text-[15px] font-semibold text-label">Tu establecimiento</legend>
            <div className="overflow-hidden rounded-[26px] bg-surface">
              {([
                { value: 'caballeriza', titulo: 'Caballeriza', desc: 'Pensión, club o escuela' },
                { value: 'haras', titulo: 'Soy un haras', desc: 'Cría: servicios, preñeces y partos' },
              ] as const).map((o) => {
                const active = orgType === o.value;
                return (
                  <label key={o.value} className="group/row flex min-h-[52px] cursor-pointer items-center gap-3 pl-4 transition hover:bg-[rgba(118,118,128,0.06)]">
                    <input type="radio" name="org_type" value={o.value} checked={active} onChange={() => setOrgType(o.value)} className="sr-only" />
                    <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] leading-[22px] text-label">{o.titulo}</span>
                        <span className="block text-[15px] leading-5 text-label-2">{o.desc}</span>
                      </span>
                      {active && <Check className="h-5 w-5 shrink-0 text-tint" aria-hidden />}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        <button
          type="submit"
          disabled={loading || (!invitationToken && !role)}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-tint text-[17px] font-semibold text-white transition active:scale-[0.985] disabled:opacity-50"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
              Creando cuenta…
            </>
          ) : invitation ? 'Crear cuenta y unirme' : 'Crear cuenta'}
        </button>
      </form>

      <p className="text-center text-[15px] text-label-2">
        ¿Ya tenés cuenta?{' '}
        <Link
          href={invitationToken ? `/login?returnTo=${encodeURIComponent(`/invitacion/${invitationToken}`)}` : '/login'}
          className="font-semibold text-tint hover:underline"
        >
          Ingresar
        </Link>
      </p>
    </div>
  );
}

export default function RegistroPage() {
  return (
    <Suspense fallback={null}>
      <RegistroForm />
    </Suspense>
  );
}
