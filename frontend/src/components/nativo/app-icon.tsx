import { HorseshoeH } from '@/components/icons/equine';

/** Ícono de la app: squircle (radio 22,5 %) con degradé verde e isotipo blanco al 62 %. */
export function AppIcon({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.225,
        background: 'linear-gradient(160deg, #138A61, #07553B)',
        boxShadow: size >= 64 ? '0 10px 30px -8px rgb(7 85 59 / 0.45)' : undefined,
      }}
    >
      <HorseshoeH size={Math.round(size * 0.62)} className="text-white" />
    </span>
  );
}
