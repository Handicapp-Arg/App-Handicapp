'use client';

import { forwardRef, useId } from 'react';
import { cn } from '@/lib/cn';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  iconLeft?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, iconLeft, className, id, ...props }, ref) => {
    const generated = useId();
    const inputId = id ?? generated;
    const errorId = error ? `${inputId}-error` : undefined;
    const hintId = hint ? `${inputId}-hint` : undefined;
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block pl-1 text-[13px] font-semibold text-label-2">
            {label}
          </label>
        )}
        <div className="relative">
          {iconLeft && (
            <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-label-3">
              {iconLeft}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={!!error || undefined}
            aria-describedby={[errorId, hintId].filter(Boolean).join(' ') || undefined}
            className={cn(
              'w-full rounded-xl border bg-fill px-4 py-3 text-base text-label placeholder:text-label-3 transition',
              'focus:bg-surface focus:outline-none focus:ring-2',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error
                ? 'border-danger-500/40 focus:border-danger-500 focus:ring-danger-500/10'
                : 'border-transparent focus:border-tint focus:ring-tint/15',
              iconLeft && 'pl-10',
              className,
            )}
            {...props}
          />
        </div>
        {hint && !error && (
          <p id={hintId} className="text-[13px] text-label-2">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} className="text-[13px] text-danger-700" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';
