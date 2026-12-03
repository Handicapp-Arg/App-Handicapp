'use client';

import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './skeleton';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
  fullWidth?: boolean;
}

// Botones del sistema: píldoras. Primario en tinte; secundario en fondo suave
// del tinte; "outline" = gris de relleno con texto negro (Cancelar).
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-tint text-white hover:bg-tint-hover active:scale-[0.98]',
  secondary: 'bg-tint-soft text-tint hover:brightness-[0.97] active:scale-[0.98]',
  ghost: 'bg-transparent text-tint hover:bg-fill active:scale-[0.98]',
  outline: 'bg-fill text-label hover:bg-fill-2 active:scale-[0.98]',
  danger: 'bg-[var(--sys-red)] text-white hover:brightness-95 active:scale-[0.98]',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-[34px] px-3.5 text-[15px] gap-1.5 rounded-full',
  md: 'h-11 px-5 text-[15px] gap-2 rounded-full',
  lg: 'h-[52px] px-6 text-[17px] gap-2 rounded-full',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading,
      iconLeft,
      iconRight,
      fullWidth,
      disabled,
      className,
      children,
      ...rest
    },
    ref,
  ) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap font-semibold transition-all',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-tint focus-visible:outline-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Spinner size="sm" color={variant === 'primary' || variant === 'danger' ? 'white' : 'primary'} />
      ) : (
        iconLeft && <span aria-hidden className="shrink-0">{iconLeft}</span>
      )}
      {children}
      {!loading && iconRight && <span aria-hidden className="shrink-0">{iconRight}</span>}
    </button>
  ),
);
Button.displayName = 'Button';
