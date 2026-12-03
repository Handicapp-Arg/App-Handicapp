'use client';

import { getErrorMessage } from '@/lib/errors';
import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useInvitationByToken, useAcceptInvitation, ROLE_LABELS } from '@/hooks/use-organizations';
import { useAuth } from '@/lib/auth-context';
import { AppIcon } from '@/components/nativo/app-icon';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { PaginaPublica, EstadoPublico, CargandoPublico } from '@/components/pagina-publica';

export default function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  // El endpoint es público: mostramos la info aunque no haya sesión iniciada.
  const { data: invitation, isLoading, error } = useInvitationByToken(token);
  const accept = useAcceptInvitation();
  const [acceptError, setAcceptError] = useState<string | null>(null);

  if (authLoading || isLoading) return <CargandoPublico />;

  if (error || !invitation?.organization) {
    return (
      <EstadoPublico
        icon={<Aviso color="var(--sys-red)" />}
        title="Invitación inválida"
        message="El link no es válido, ya se usó o venció."
      >
        <button type="button" onClick={() => router.replace('/')} className="btn-primary mt-6 h-[52px] w-full max-w-xs text-[17px]">
          Ir al inicio
        </button>
      </EstadoPublico>
    );
  }

  const roleLabel = ROLE_LABELS[invitation.role_in_org];

  // Encabezado común: organización, quién invita y con qué rol.
  const cabecera = (
    <div className="flex flex-col items-center pt-8 text-center">
      <AppIcon size={72} />
      <p className="mt-5 text-[15px] text-label-2">Te invitan a unirte a</p>
      <h1 className="mt-0.5 text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label">{invitation.organization.name}</h1>
    </div>
  );
  const detalle = (
    <GroupedList>
      <ListRow title="Invita" value={invitation.inviter?.name} />
      <ListRow title="Rol" value={roleLabel} />
      <ListRow title="Correo" value={invitation.email} />
    </GroupedList>
  );

  // ─── Sin sesión: ofrecer crear cuenta (o iniciar sesión) para unirse ───
  if (!user) {
    return (
      <PaginaPublica ancho="max-w-md" sinMarca className="space-y-6">
        {cabecera}
        {detalle}
        <p className="px-5 text-center text-[13px] leading-[18px] text-label-2">
          Creá tu cuenta con ese correo y te sumás solo, con tu rol.
        </p>
        <div className="space-y-2.5">
          <Link href={`/registro?invitation=${encodeURIComponent(token)}`} className="btn-primary h-[52px] w-full text-[17px]">
            Crear cuenta y unirme
          </Link>
          <Link href={`/login?returnTo=${encodeURIComponent(`/invitacion/${token}`)}`} className="btn-secondary h-[52px] w-full text-[17px]">
            Ya tengo cuenta
          </Link>
        </div>
      </PaginaPublica>
    );
  }

  // Email no coincide
  const emailMatch = invitation.email.toLowerCase() === user.email.toLowerCase();

  if (!emailMatch) {
    return (
      <EstadoPublico
        icon={<Aviso color="var(--sys-orange)" />}
        title="El correo no coincide"
        message={`La invitación es para ${invitation.email} y entraste como ${user.email}. Cerrá sesión y entrá con la cuenta correcta.`}
      />
    );
  }

  const handleAccept = async () => {
    setAcceptError(null);
    try {
      await accept.mutateAsync(token);
      router.replace('/organizacion');
    } catch (err) {
      // Vencida, ya aceptada o de otro email: que se vea el motivo.
      setAcceptError(getErrorMessage(err, 'No pudimos aceptar la invitación'));
    }
  };

  return (
    <PaginaPublica ancho="max-w-md" sinMarca className="space-y-6">
      {cabecera}
      {detalle}
      <p className="px-5 text-center text-[13px] leading-[18px] text-label-2">
        Podés salir de la organización cuando quieras.
      </p>
      <div className="space-y-2.5">
        <button type="button" onClick={handleAccept} disabled={accept.isPending} className="btn-primary h-[52px] w-full text-[17px]">
          {accept.isPending ? 'Aceptando…' : 'Aceptar invitación'}
        </button>
        {acceptError && <p role="alert" className="px-5 text-center text-[15px] text-sys-red-text">{acceptError}</p>}
        <button type="button" onClick={() => router.replace('/')} className="btn-secondary h-[52px] w-full text-[17px]">
          No, gracias
        </button>
      </div>
    </PaginaPublica>
  );
}

function Aviso({ color }: { color: string }) {
  return (
    <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-full text-white" style={{ backgroundColor: color }}>
      <span className="text-[28px] font-extrabold leading-none">!</span>
    </span>
  );
}
