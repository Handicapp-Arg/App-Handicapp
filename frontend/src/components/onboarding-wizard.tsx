'use client';

import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/nativo/sheet';
import {
  HorseIllustration, EventsIllustration, OrganizationIllustration, ContractIllustration,
  InboxIllustration, WelcomeIllustration,
} from '@/components/illustrations';
import { cn } from '@/lib/cn';

const STORAGE_KEY = 'handicapp_onboarding_done_v2';

interface OnboardingStep {
  illustration: ComponentType<{ className?: string }>;
  eyebrow: string;
  title: string;
  body: string;
}

const STEPS_BY_ROLE: Record<string, OnboardingStep[]> = {
  establecimiento: [
    {
      illustration: WelcomeIllustration,
      eyebrow: 'Bienvenido',
      title: 'Gestioná tu establecimiento sin papeles',
      body: 'En cuatro pasos te mostramos lo principal.',
    },
    {
      illustration: HorseIllustration,
      eyebrow: 'Paso 1',
      title: 'Cargá tus caballos',
      body: 'Cada caballo con foto, raza, actividad y propietario, a la vista de los dueños.',
    },
    {
      illustration: EventsIllustration,
      eyebrow: 'Paso 2',
      title: 'Registrá eventos del día a día',
      body: 'Salud, entrenamientos, gastos y notas quedan en el historial de cada caballo.',
    },
    {
      illustration: OrganizationIllustration,
      eyebrow: 'Paso 3',
      title: 'Invitá a tu equipo y a los propietarios',
      body: 'Sumá miembros con su rol desde Organización, bajo tu mismo plan.',
    },
    {
      illustration: ContractIllustration,
      eyebrow: 'Paso 4',
      title: 'Contratos y facturas digitales',
      body: 'Los propietarios firman y aprueban desde el celular.',
    },
  ],
  propietario: [
    {
      illustration: WelcomeIllustration,
      eyebrow: 'Bienvenido',
      title: 'Tu historial equino, siempre a mano',
      body: 'Estado, eventos y documentos de tus caballos, listos para compartir.',
    },
    {
      illustration: HorseIllustration,
      eyebrow: 'Paso 1',
      title: 'Revisá tus caballos',
      body: 'La ficha completa: peso, raza, fotos y eventos recientes.',
    },
    {
      illustration: EventsIllustration,
      eyebrow: 'Paso 2',
      title: 'Seguí el día a día',
      body: 'Lo que carga el establecimiento aparece acá. Vos también podés anotar.',
    },
    {
      illustration: InboxIllustration,
      eyebrow: 'Paso 3',
      title: 'Compartí el historial con tu vet',
      body: 'Un link temporal con el historial médico. Se abre sin cuenta.',
    },
    {
      illustration: ContractIllustration,
      eyebrow: 'Paso 4',
      title: 'Firmá contratos y aprobá facturas',
      body: 'Firmás digitalmente desde el celular.',
    },
  ],
  veterinario: [
    {
      illustration: WelcomeIllustration,
      eyebrow: 'Bienvenido',
      title: 'Atendé a tus pacientes con todo el contexto',
      body: 'Historial médico, peso y vencimientos de cada caballo, a un toque.',
    },
    {
      illustration: HorseIllustration,
      eyebrow: 'Paso 1',
      title: 'Acá están tus pacientes',
      body: 'Solo ves los caballos donde te asignaron como veterinario.',
    },
    {
      illustration: EventsIllustration,
      eyebrow: 'Paso 2',
      title: 'Registrá vacunas, tratamientos y análisis',
      body: 'Cada registro guarda la próxima dosis y te avisamos antes del vencimiento.',
    },
    {
      illustration: OrganizationIllustration,
      eyebrow: 'Paso 3',
      title: 'Coordiná turnos desde la Agenda',
      body: 'Tus visitas programadas, y marcás las que ya hiciste.',
    },
  ],
  default: [
    {
      illustration: WelcomeIllustration,
      eyebrow: 'Bienvenido',
      title: 'Empezá a usar HandicApp',
      body: 'La gestión de tus caballos, en un solo lugar.',
    },
  ],
};

export function OnboardingWizard() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const done = localStorage.getItem(STORAGE_KEY);
    if (!done) setVisible(true);
  }, []);

  const steps = useMemo(
    () => (user ? STEPS_BY_ROLE[user.role] ?? STEPS_BY_ROLE.default : []),
    [user],
  );

  const finish = () => {
    localStorage.setItem(STORAGE_KEY, '1');
    setVisible(false);
  };

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && step < steps.length - 1) setStep((p) => p + 1);
      if (e.key === 'ArrowLeft' && step > 0) setStep((p) => p - 1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [visible, step, steps.length]);

  if (!mounted || !visible || !user || steps.length === 0) return null;

  const current = steps[step];
  const isLast = step === steps.length - 1;
  const Illustration = current.illustration;

  // Hoja nativa (sube desde abajo en el celular, diálogo en compu). Sin degradés:
  // ilustración neutra, el verde queda solo en el botón principal.
  return (
    <Sheet open onClose={finish} title={current.eyebrow} size="sm" bodyClassName="px-4 pb-5 pt-1 sm:px-5">
      <div className="rounded-[26px] bg-surface px-6 pb-6 pt-7 text-center">
        <Illustration className="mx-auto h-28 w-28 text-label-3" />
        <h2 id="onboarding-title" className="mt-5 text-[22px] font-bold leading-7 tracking-[-0.02em] text-label">
          {current.title}
        </h2>
        <p className="mt-2 text-[15px] leading-5 text-label-2">{current.body}</p>

        <div className="mt-5 flex justify-center gap-1.5">
          {steps.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setStep(i)}
              aria-label={`Ir al paso ${i + 1}`}
              aria-current={i === step ? 'step' : undefined}
              className={cn('h-2 w-2 rounded-full transition-colors', i === step ? 'bg-label' : 'bg-fill-2 hover:bg-chevron')}
            />
          ))}
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        {step > 0 && (
          <Button variant="outline" size="lg" onClick={() => setStep((p) => p - 1)} className="flex-1">
            Anterior
          </Button>
        )}
        <Button size="lg" onClick={isLast ? finish : () => setStep((p) => p + 1)} className="flex-1">
          {isLast ? 'Empezar' : 'Siguiente'}
        </Button>
      </div>

      {!isLast && (
        <button
          type="button"
          onClick={finish}
          className="mt-3 w-full text-center text-[15px] text-label-2 transition hover:text-label"
        >
          Saltar tour
        </button>
      )}
    </Sheet>
  );
}
