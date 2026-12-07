import { HorseshoeH } from '@/components/icons/equine';

/** Ícono de la app: squircle (radio 22,5 %) con degradé azul marino e isotipo blanco al 62 %. */
export function AppIcon({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.225,
        background: 'linear-gradient(160deg, #2A5A9E, #0F2A52)',
        boxShadow: size >= 64 ? '0 10px 30px -8px rgb(15 42 82 / 0.45)' : undefined,
      }}
    >
      <HorseshoeH size={Math.round(size * 0.62)} className="text-white" />
    </span>
  );
}
