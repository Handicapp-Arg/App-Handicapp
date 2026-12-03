'use client';

import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, options, placeholder, className, id, ...rest }, ref) => {
    const generated = useId();
    const selectId = id ?? generated;
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={selectId} className="block pl-1 text-[13px] font-semibold text-label-2">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            className={cn(
              'w-full appearance-none rounded-xl border bg-fill px-4 py-3 pr-9 text-base text-label transition',
              'focus:border-clay-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-clay-500/10',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error
                ? 'border-danger-500/40 focus:border-danger-500 focus:ring-danger-500/10'
                : 'border-transparent',
              className,
            )}
            aria-invalid={!!error}
            {...rest}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-label-3"
            aria-hidden
            strokeWidth={2}
          />
        </div>
        {error && (
          <p className="text-[13px] text-danger-700" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  },
);
Select.displayName = 'Select';
