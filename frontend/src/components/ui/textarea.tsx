'use client';

import { forwardRef, useId } from 'react';
import { cn } from '@/lib/cn';

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    const generated = useId();
    const inputId = id ?? generated;
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block pl-1 text-[13px] font-semibold text-label-2">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={!!error || undefined}
          className={cn(
            'w-full rounded-xl border bg-fill px-4 py-3 text-base text-label placeholder:text-label-3 transition resize-none',
            'focus:bg-surface focus:outline-none focus:ring-2',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error
              ? 'border-danger-500/40 focus:border-danger-500 focus:ring-danger-500/10'
              : 'border-transparent focus:border-tint focus:ring-tint/15',
            className,
          )}
          {...props}
        />
        {hint && !error && <p className="text-[13px] text-label-2">{hint}</p>}
        {error && (
          <p className="text-[13px] text-danger-700" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';
